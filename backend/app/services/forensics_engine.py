from collections import defaultdict, deque
from datetime import datetime, timezone
import hashlib
from typing import Any, Optional
from app.schemas.forensics import (
    AccountNodeData,
    AccountRole,
    AuditLogEntry,
    CaseRecord,
    FileHashRecord,
    FlowEdgeData,
    PaymentChannel,
    RecommendedAction,
    RiskLevel,
    Transaction,
)


def _normalize_acct(acct: str) -> str:
    return (acct or "").strip()


def run_forensic_analysis(
    file_hashes: list[FileHashRecord],
    raw_transactions: list[Transaction],
    case_meta: dict[str, Any],
    account_meta_by_id: Optional[dict[str, dict[str, Any]]] = None,
    existing_audit_logs: Optional[list[AuditLogEntry]] = None,
) -> CaseRecord:
    """
    Deterministic, zero-black-box-AI forensic engine:
    1. Cross-bank UTR deduplication & hop linking
    2. Directed timestamped multigraph & tainted-amount propagation from victimAccountId
    3. Explainable risk scoring (0-100) + Proportionality Safeguard rules
    """
    account_meta_by_id = account_meta_by_id or {}
    existing_audit_logs = existing_audit_logs or []
    victim_id = _normalize_acct(case_meta.get("victimAccountId", ""))
    reported_loss = float(case_meta.get("reportedLoss") or 0.0)

    # Reset derived taint fields and sort chronologically
    txs = [tx.model_copy(update={"isTainted": False, "taintedAmount": 0.0, "hopDeltaMinutes": None}) for tx in raw_transactions]
    txs.sort(key=lambda t: (t.timestampMs, t.id))

    # 1. Cross-bank UTR deduplication & hop linking
    utr_groups: dict[str, list[Transaction]] = defaultdict(list)
    for tx in txs:
        if tx.refId:
            utr_groups[tx.refId.strip().upper()].append(tx)

    edges: list[FlowEdgeData] = []
    tx_to_edge_id: dict[str, str] = {}
    paired_tx_ids: set[str] = set()
    edge_pair_by_ref: dict[str, tuple[Transaction, Transaction]] = {}

    for ref_id, group in utr_groups.items():
        debits = [t for t in group if t.debit > 0]
        credits = [t for t in group if t.credit > 0]
        if debits and credits:
            d_tx = debits[0]
            c_tx = credits[0]
            src = _normalize_acct(d_tx.senderAccount)
            tgt = _normalize_acct(c_tx.receiverAccount)
            if src and tgt and src != tgt:
                # Enrich both entries with verified counterparty info
                if not d_tx.receiverAccount or d_tx.receiverAccount.startswith("CP:"):
                    d_tx.receiverAccount = tgt
                if not d_tx.receiverName and c_tx.receiverName:
                    d_tx.receiverName = c_tx.receiverName
                if not c_tx.senderAccount or c_tx.senderAccount.startswith("CP:"):
                    c_tx.senderAccount = src
                if not c_tx.senderName and d_tx.senderName:
                    c_tx.senderName = d_tx.senderName

                amt = d_tx.debit or c_tx.credit
                edge_id = f"edge_{hashlib.sha256(f'{ref_id}:{src}:{tgt}:{amt}'.encode()).hexdigest()[:16]}"
                edges.append(
                    FlowEdgeData(
                        id=edge_id,
                        source=src,
                        target=tgt,
                        amount=round(amt, 2),
                        refId=ref_id,
                        channel=d_tx.channel if d_tx.channel != PaymentChannel.OTHER else c_tx.channel,
                        timeDeltaMinutes=0,
                        isTainted=False,
                    )
                )
                tx_to_edge_id[d_tx.id] = edge_id
                tx_to_edge_id[c_tx.id] = edge_id
                paired_tx_ids.add(d_tx.id)
                paired_tx_ids.add(c_tx.id)
                edge_pair_by_ref[ref_id] = (d_tx, c_tx)

    # Create directed edges for single-sided transactions where counterparty is known
    for tx in txs:
        if tx.id in paired_tx_ids:
            continue
        src = _normalize_acct(tx.senderAccount)
        tgt = _normalize_acct(tx.receiverAccount)
        amt = tx.debit if tx.debit > 0 else tx.credit
        if src and tgt and src != tgt and amt > 0:
            edge_id = f"edge_{hashlib.sha256(f'{tx.id}:{src}:{tgt}:{amt}'.encode()).hexdigest()[:16]}"
            edges.append(
                FlowEdgeData(
                    id=edge_id,
                    source=src,
                    target=tgt,
                    amount=round(amt, 2),
                    refId=tx.refId,
                    channel=tx.channel,
                    timeDeltaMinutes=0,
                    isTainted=False,
                )
            )
            tx_to_edge_id[tx.id] = edge_id

    edges_by_id = {e.id: e for e in edges}

    # Build adjacency / outgoing transaction index per account
    outgoing_by_account: dict[str, list[Transaction]] = defaultdict(list)
    incoming_by_account: dict[str, list[Transaction]] = defaultdict(list)
    all_accounts: set[str] = set()

    for tx in txs:
        src = _normalize_acct(tx.senderAccount)
        tgt = _normalize_acct(tx.receiverAccount)
        if src:
            all_accounts.add(src)
        if tgt:
            all_accounts.add(tgt)
        if tx.debit > 0 and src:
            outgoing_by_account[src].append(tx)
        if tx.credit > 0 and tgt:
            incoming_by_account[tgt].append(tx)

    # Also include counterparties implied by debit-only or credit-only transactions
    for edge in edges:
        all_accounts.add(edge.source)
        all_accounts.add(edge.target)
    if victim_id:
        all_accounts.add(victim_id)

    # If victimAccountId wasn't explicitly set or didn't match, anchor on primary debit account if available
    anchor_id = victim_id
    if not anchor_id or (anchor_id not in outgoing_by_account and txs):
        for tx in txs:
            if tx.debit > 0 and tx.senderAccount:
                anchor_id = _normalize_acct(tx.senderAccount)
                break

    # 2. Directed Timestamped Multigraph & Tainted-Amount Trace
    account_layer: dict[str, int] = {}
    tainted_received: dict[str, float] = defaultdict(float)
    tainted_pool: dict[str, float] = defaultdict(float)
    tainted_arrivals: dict[str, list[int]] = defaultdict(list)
    account_min_hop_delta: dict[str, int] = {}

    if anchor_id and txs:
        account_layer[anchor_id] = 0
        # Seed taint at Layer 0 victim outflows
        remaining_loss = reported_loss if reported_loss > 0 else float("inf")
        queue: deque[tuple[str, int]] = deque()

        for tx in outgoing_by_account.get(anchor_id, []):
            if remaining_loss <= 0:
                break
            taint_amt = min(tx.debit, remaining_loss) if remaining_loss != float("inf") else tx.debit
            if taint_amt <= 0:
                continue
            if remaining_loss != float("inf"):
                remaining_loss -= taint_amt

            tx.isTainted = True
            tx.taintedAmount = round(taint_amt, 2)
            tx.hopDeltaMinutes = 0

            tgt = _normalize_acct(tx.receiverAccount)
            if tx.id in tx_to_edge_id:
                e = edges_by_id[tx_to_edge_id[tx.id]]
                e.isTainted = True
                e.timeDeltaMinutes = 0

            # If cross-bank credit pair exists, taint it too
            arrival_ts = tx.timestampMs
            if tx.refId and tx.refId.upper() in edge_pair_by_ref:
                _, c_tx = edge_pair_by_ref[tx.refId.upper()]
                c_tx.isTainted = True
                c_tx.taintedAmount = round(taint_amt, 2)
                c_tx.hopDeltaMinutes = 0
                if c_tx.timestampMs > 0:
                    arrival_ts = c_tx.timestampMs

            if tgt and tgt != anchor_id:
                if tgt not in account_layer or account_layer[tgt] > 1:
                    account_layer[tgt] = 1
                tainted_received[tgt] += taint_amt
                tainted_pool[tgt] += taint_amt
                tainted_arrivals[tgt].append(arrival_ts)
                queue.append((tgt, 1))

        # BFS propagation along timestamp-ordered outgoing edges
        visited_tx_ids: set[str] = {tx.id for tx in outgoing_by_account.get(anchor_id, []) if tx.isTainted}
        while queue:
            curr_acct, curr_layer = queue.popleft()
            if tainted_pool[curr_acct] <= 0 or not tainted_arrivals[curr_acct]:
                continue
            arrivals = sorted(tainted_arrivals[curr_acct])
            earliest_arrival = arrivals[0]

            for out_tx in outgoing_by_account.get(curr_acct, []):
                if out_tx.id in visited_tx_ids:
                    continue
                if tainted_pool[curr_acct] <= 0:
                    break
                if out_tx.timestampMs < earliest_arrival:
                    continue

                # Find most recent tainted credit before this outgoing transfer
                prior_arrivals = [ts for ts in arrivals if ts <= out_tx.timestampMs]
                ref_arrival = max(prior_arrivals) if prior_arrivals else earliest_arrival
                delta_mins = max(0, round((out_tx.timestampMs - ref_arrival) / 60000))

                taint_amt = min(out_tx.debit, tainted_pool[curr_acct])
                if taint_amt <= 0:
                    continue

                visited_tx_ids.add(out_tx.id)
                tainted_pool[curr_acct] -= taint_amt
                out_tx.isTainted = True
                out_tx.taintedAmount = round(taint_amt, 2)
                out_tx.hopDeltaMinutes = delta_mins

                if curr_acct not in account_min_hop_delta or delta_mins < account_min_hop_delta[curr_acct]:
                    account_min_hop_delta[curr_acct] = delta_mins

                if out_tx.id in tx_to_edge_id:
                    e = edges_by_id[tx_to_edge_id[out_tx.id]]
                    e.isTainted = True
                    e.timeDeltaMinutes = delta_mins

                next_arrival = out_tx.timestampMs
                if out_tx.refId and out_tx.refId.upper() in edge_pair_by_ref:
                    _, c_tx = edge_pair_by_ref[out_tx.refId.upper()]
                    c_tx.isTainted = True
                    c_tx.taintedAmount = round(taint_amt, 2)
                    c_tx.hopDeltaMinutes = delta_mins
                    if c_tx.timestampMs > 0:
                        next_arrival = c_tx.timestampMs

                tgt = _normalize_acct(out_tx.receiverAccount)
                if tgt and tgt != curr_acct and tgt != anchor_id:
                    next_layer = curr_layer + 1
                    if tgt not in account_layer or account_layer[tgt] > next_layer:
                        account_layer[tgt] = next_layer
                    tainted_received[tgt] += taint_amt
                    tainted_pool[tgt] += taint_amt
                    tainted_arrivals[tgt].append(next_arrival)
                    queue.append((tgt, next_layer))

    # For counterparty accounts that weren't directly uploaded, infer incoming credit totals from edges
    inflow_by_acct: dict[str, float] = defaultdict(float)
    outflow_by_acct: dict[str, float] = defaultdict(float)
    latest_balance_by_acct: dict[str, float] = {}
    holder_by_acct: dict[str, str] = {}
    bank_by_acct: dict[str, str] = {}
    category_by_acct: dict[str, str] = {}
    utrs_by_acct: dict[str, set[str]] = defaultdict(set)

    # Seed from file-level account metadata
    for acct_id, meta in account_meta_by_id.items():
        if meta.get("holderName"):
            holder_by_acct[acct_id] = meta["holderName"]
        if meta.get("bankName") and meta["bankName"] != "Unknown":
            bank_by_acct[acct_id] = meta["bankName"]
        if meta.get("businessCategory"):
            category_by_acct[acct_id] = meta["businessCategory"]

    for tx in txs:
        src = _normalize_acct(tx.senderAccount)
        tgt = _normalize_acct(tx.receiverAccount)
        if tx.debit > 0 and src:
            outflow_by_acct[src] += tx.debit
            if tx.balance > 0 or src not in latest_balance_by_acct:
                latest_balance_by_acct[src] = tx.balance
            if tx.senderName and src not in holder_by_acct:
                holder_by_acct[src] = tx.senderName
            if tx.receiverName and tgt and tgt not in holder_by_acct:
                holder_by_acct[tgt] = tx.receiverName
            if tx.refId:
                utrs_by_acct[src].add(tx.refId)
                if tgt:
                    utrs_by_acct[tgt].add(tx.refId)
        if tx.credit > 0 and tgt:
            inflow_by_acct[tgt] += tx.credit
            if tx.balance > 0 or tgt not in latest_balance_by_acct:
                latest_balance_by_acct[tgt] = tx.balance
            if tx.receiverName and tgt not in holder_by_acct:
                holder_by_acct[tgt] = tx.receiverName
            if tx.senderName and src and src not in holder_by_acct:
                holder_by_acct[src] = tx.senderName
            if tx.refId:
                utrs_by_acct[tgt].add(tx.refId)
                if src:
                    utrs_by_acct[src].add(tx.refId)

    # For counterparty nodes lacking their own uploaded statement, derive inflow from incoming edges
    for edge in edges:
        if edge.target not in incoming_by_account and edge.target != anchor_id:
            inflow_by_acct[edge.target] += edge.amount
        if edge.source not in outgoing_by_account and edge.source != anchor_id:
            outflow_by_acct[edge.source] += edge.amount

    # Override lookup from existing audit logs (preserve officer decisions if re-analyzing)
    latest_override_by_acct: dict[str, RecommendedAction] = {}
    for entry in existing_audit_logs:
        latest_override_by_acct[entry.accountId] = entry.newAction

    # 3. Explainable Risk Scoring & Proportionality Rules
    accounts: list[AccountNodeData] = []
    for acct_id in sorted(all_accounts):
        if not acct_id:
            continue
        total_in = round(inflow_by_acct.get(acct_id, 0.0), 2)
        total_out = round(outflow_by_acct.get(acct_id, 0.0), 2)
        curr_bal = round(
            latest_balance_by_acct[acct_id]
            if acct_id in latest_balance_by_acct
            else max(0.0, total_in - total_out),
            2,
        )
        tainted_amt = round(tainted_received.get(acct_id, 0.0), 2)
        layer = account_layer.get(acct_id, 0 if acct_id == anchor_id else 1)
        holder = holder_by_acct.get(acct_id) or (
            case_meta.get("complainantName", "") if acct_id == anchor_id else acct_id
        )
        bank_name = bank_by_acct.get(acct_id, "Unknown")
        category = category_by_acct.get(acct_id, "")
        linked_utrs = sorted(utrs_by_acct.get(acct_id, set()))

        reasons: list[str] = []
        if acct_id == anchor_id:
            role = AccountRole.VICTIM
            layer = 0
            risk_score = 0
            risk_level = RiskLevel.LOW
            rec_action = RecommendedAction.NO_ACTION
            reasons.append("Originating victim account anchored at Layer 0")
        else:
            score = 0
            min_delta = account_min_hop_delta.get(acct_id)
            if min_delta is not None and min_delta < 15:
                score += 45
                reasons.append(
                    f"Rapid layering detected: funds moved within {min_delta} mins of credit"
                )

            if tainted_amt > 0 and (total_out / tainted_amt) > 0.85:
                drain_pct = round((total_out / tainted_amt) * 100, 1)
                score += 35
                reasons.append(
                    f"Pass-through mule behavior: {drain_pct}% of tainted inflow drained"
                )

            if layer >= 1 and tainted_amt > 0 and total_out > 0:
                score += 15
                reasons.append(f"Multi-layer intermediary hop (Layer {layer})")

            has_own_statement = (acct_id in outgoing_by_account) or (acct_id in incoming_by_account)
            if tainted_amt > 0 and not has_own_statement:
                score += 20
                reasons.append("Counterparty bank statement not yet ingested — outbound trail unverified")

            if tainted_amt > 0 and layer >= 2 and total_out == 0:
                score += 25
                reasons.append(f"Downstream Layer {layer} tainted fund recipient requiring verification")

            if tainted_amt > 0 and total_out == 0 and (curr_bal == 0 or (tainted_amt / curr_bal) >= 0.5):
                tainted_ratio_pct = round((tainted_amt / curr_bal) * 100, 1) if curr_bal > 0 else 100.0
                score += 20
                reasons.append(
                    f"High tainted balance concentration ({tainted_ratio_pct}%) without verified retail history"
                )

            score = min(100, max(0, score))

            if score >= 80:
                risk_level = RiskLevel.HIGH
                role = AccountRole.SUSPECT_MULE
                rec_action = RecommendedAction.FULL_ACCOUNT_RESTRICTION
            elif score >= 40:
                risk_level = RiskLevel.MEDIUM
                role = AccountRole.SUSPECT_MULE if total_out > 0 else AccountRole.EXIT_NODE
                rec_action = RecommendedAction.MICRO_LIEN_ONLY
            else:
                risk_level = RiskLevel.LOW
                role = AccountRole.EXIT_NODE
                rec_action = (
                    RecommendedAction.MICRO_LIEN_ONLY
                    if tainted_amt > 0
                    else RecommendedAction.NO_ACTION
                )

            # Proportionality Safeguard Rule
            acct_credits = incoming_by_account.get(acct_id, [])
            clean_credits = [c for c in acct_credits if not c.isTainted and c.credit > 0]
            small_retail_credits = [
                c for c in clean_credits if c.credit <= max(50000.0, curr_bal * 0.1)
            ]
            has_regular_retail = len(small_retail_credits) >= 3 or (
                bool(category)
                and any(k in category.lower() for k in ("retail", "merchant", "kirana", "store", "shop", "pos", "commerce"))
                and len(clean_credits) >= 2
            )

            if tainted_amt > 0 and curr_bal > 0 and (tainted_amt / curr_bal) < 0.05 and has_regular_retail:
                tainted_pct = round((tainted_amt / curr_bal) * 100, 2)
                role = AccountRole.INNOCENT_MERCHANT
                risk_level = RiskLevel.LOW
                rec_action = RecommendedAction.MICRO_LIEN_ONLY
                score = min(score, 35)
                reasons.append(
                    f"Proportionality safeguard: Disputed amount is {tainted_pct}% of legitimate balance; recommend micro-lien on disputed sum only"
                )

            if tainted_amt > 0 and not reasons:
                reasons.append(
                    f"Received INR {tainted_amt:,.2f} in traceable disputed funds at Layer {layer}"
                )

            risk_score = score

        if acct_id in latest_override_by_acct:
            rec_action = latest_override_by_acct[acct_id]

        accounts.append(
            AccountNodeData(
                accountId=acct_id,
                holderName=holder,
                businessCategory=category,
                bankName=bank_name,
                role=role,
                layer=layer,
                totalInflow=total_in,
                totalOutflow=total_out,
                currentBalance=curr_bal,
                taintedAmountReceived=tainted_amt,
                riskScore=risk_score,
                riskLevel=risk_level,
                explainableReasons=reasons,
                recommendedAction=rec_action,
                linkedUtrs=linked_utrs,
            )
        )

    created_at = case_meta.get("createdAt")
    if not isinstance(created_at, datetime):
        created_at = datetime.now(timezone.utc)

    return CaseRecord(
        caseId=case_meta["caseId"],
        complainantName=case_meta.get("complainantName", ""),
        victimAccountId=victim_id,
        reportedLoss=reported_loss,
        createdAt=created_at,
        fileHashes=file_hashes,
        transactions=txs,
        accounts=accounts,
        edges=edges,
        auditLogs=existing_audit_logs,
    )
