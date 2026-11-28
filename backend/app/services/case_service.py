from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Optional
import uuid
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import (
    AccountDB,
    AuditLogDB,
    CaseRecordDB,
    FileHashRecordDB,
    FlowEdgeDB,
    TransactionDB,
)
from app.schemas.forensics import (
    AccountNodeData,
    AccountRole,
    AuditLogEntry,
    CaseAnalyticsResponse,
    CaseCreate,
    CaseOverviewResponse,
    CaseRecord,
    CaseSummary,
    ChannelDistributionItem,
    EvidenceBasisResponse,
    FileHashRecord,
    FlowEdgeData,
    FundSplitStat,
    HopVelocityStat,
    NetworkGraphResponse,
    PaymentChannel,
    ReactFlowEdge,
    ReactFlowNode,
    RecommendedAction,
    RiskLevel,
    TaintedVsCleanStat,
    Transaction,
    TransactionAnatomyResponse,
    VerdictResponse,
)
from app.services.document_parser import ParsedStatementResult, parse_statement_file
from app.services.forensics_engine import run_forensic_analysis


async def create_case(db: AsyncSession, payload: CaseCreate) -> CaseRecordDB:
    existing = await db.get(CaseRecordDB, payload.caseId)
    if existing:
        raise ValueError("caseId already exists")
    case = CaseRecordDB(
        caseId=payload.caseId.strip(),
        complainantName=payload.complainantName.strip(),
        victimAccountId=payload.victimAccountId.strip(),
        reportedLoss=float(payload.reportedLoss or 0.0),
    )
    db.add(case)
    await db.commit()
    await db.refresh(case)
    return case


async def list_cases(db: AsyncSession) -> list[CaseSummary]:
    result = await db.execute(
        select(CaseRecordDB)
        .options(selectinload(CaseRecordDB.files), selectinload(CaseRecordDB.transactions))
        .order_by(CaseRecordDB.createdAt.desc())
    )
    cases = result.scalars().all()
    return [
        CaseSummary(
            caseId=c.caseId,
            complainantName=c.complainantName,
            victimAccountId=c.victimAccountId,
            reportedLoss=c.reportedLoss,
            createdAt=c.createdAt,
            fileCount=len(c.files),
            transactionCount=len(c.transactions),
        )
        for c in cases
    ]


async def get_case_db(db: AsyncSession, case_id: str) -> Optional[CaseRecordDB]:
    result = await db.execute(
        select(CaseRecordDB)
        .where(CaseRecordDB.caseId == case_id)
        .options(
            selectinload(CaseRecordDB.files),
            selectinload(CaseRecordDB.transactions),
            selectinload(CaseRecordDB.accounts),
            selectinload(CaseRecordDB.edges),
            selectinload(CaseRecordDB.auditLogs),
        )
    )
    return result.scalar_one_or_none()


async def delete_case(db: AsyncSession, case_id: str) -> bool:
    case = await db.get(CaseRecordDB, case_id)
    if not case:
        return False
    await db.delete(case)
    await db.commit()
    return True


def _db_to_case_record(case_db: CaseRecordDB) -> CaseRecord:
    file_hashes = [
        FileHashRecord(
            fileName=f.fileName,
            fileType=f.fileType if f.fileType in {"PDF", "CSV", "XLSX"} else "CSV",
            bankDetected=f.bankDetected,
            transactionCount=f.transactionCount,
            sha256=f.sha256,
            uploadedAt=f.uploadedAt,
        )
        for f in case_db.files
    ]
    txs = sorted(
        [
            Transaction(
                id=t.id,
                date=t.date,
                time=t.time,
                timestampMs=t.timestampMs,
                refId=t.refId,
                channel=PaymentChannel(t.channel) if t.channel in PaymentChannel._value2member_map_ else PaymentChannel.OTHER,
                rawNarration=t.rawNarration,
                debit=t.debit,
                credit=t.credit,
                balance=t.balance,
                senderAccount=t.senderAccount,
                senderName=t.senderName,
                receiverAccount=t.receiverAccount,
                receiverName=t.receiverName,
                isTainted=t.isTainted,
                taintedAmount=t.taintedAmount,
                hopDeltaMinutes=t.hopDeltaMinutes,
                sourceFile=t.sourceFile,
            )
            for t in case_db.transactions
        ],
        key=lambda x: (x.timestampMs, x.id),
    )
    accounts = [
        AccountNodeData(
            accountId=a.accountId,
            holderName=a.holderName,
            businessCategory=a.businessCategory,
            bankName=a.bankName,
            role=AccountRole(a.role) if a.role in AccountRole._value2member_map_ else AccountRole.EXIT_NODE,
            layer=a.layer,
            totalInflow=a.totalInflow,
            totalOutflow=a.totalOutflow,
            currentBalance=a.currentBalance,
            taintedAmountReceived=a.taintedAmountReceived,
            riskScore=a.riskScore,
            riskLevel=RiskLevel(a.riskLevel) if a.riskLevel in RiskLevel._value2member_map_ else RiskLevel.LOW,
            explainableReasons=list(a.explainableReasons or []),
            recommendedAction=RecommendedAction(a.recommendedAction)
            if a.recommendedAction in RecommendedAction._value2member_map_
            else RecommendedAction.NO_ACTION,
            linkedUtrs=list(a.linkedUtrs or []),
        )
        for a in case_db.accounts
    ]
    edges = [
        FlowEdgeData(
            id=e.id,
            source=e.source,
            target=e.target,
            amount=e.amount,
            refId=e.refId,
            channel=PaymentChannel(e.channel) if e.channel in PaymentChannel._value2member_map_ else PaymentChannel.OTHER,
            timeDeltaMinutes=e.timeDeltaMinutes,
            isTainted=e.isTainted,
        )
        for e in case_db.edges
    ]
    audit_logs = [
        AuditLogEntry(
            id=l.id,
            timestamp=l.timestamp,
            officerBadge=l.officerBadge,
            accountId=l.accountId,
            previousAction=RecommendedAction(l.previousAction),
            newAction=RecommendedAction(l.newAction),
            reason=l.reason,
        )
        for l in case_db.auditLogs
    ]
    return CaseRecord(
        caseId=case_db.caseId,
        complainantName=case_db.complainantName,
        victimAccountId=case_db.victimAccountId,
        reportedLoss=case_db.reportedLoss,
        createdAt=case_db.createdAt,
        fileHashes=file_hashes,
        transactions=txs,
        accounts=accounts,
        edges=edges,
        auditLogs=audit_logs,
    )


async def get_case_record(db: AsyncSession, case_id: str) -> Optional[CaseRecord]:
    case_db = await get_case_db(db, case_id)
    if not case_db:
        return None
    return _db_to_case_record(case_db)


async def ingest_statement_files(
    db: AsyncSession,
    case_id: str,
    files: list[tuple[str, bytes]],
) -> CaseRecord:
    case_db = await get_case_db(db, case_id)
    if not case_db:
        raise KeyError("Case not found")

    existing_record = _db_to_case_record(case_db)
    existing_hashes = {f.sha256 for f in existing_record.fileHashes}
    existing_tx_ids = {t.id for t in existing_record.transactions}

    account_meta_by_id: dict[str, dict[str, Any]] = {}
    for f_db in case_db.files:
        if f_db.detectedAccountId:
            account_meta_by_id[f_db.detectedAccountId] = {
                "holderName": f_db.detectedHolderName,
                "bankName": f_db.bankDetected,
            }

    all_file_hashes = list(existing_record.fileHashes)
    all_raw_txs = list(existing_record.transactions)
    newly_added_files: list[tuple[ParsedStatementResult, str]] = []

    for filename, content in files:
        parsed = parse_statement_file(filename, content)
        if parsed.file_hash.sha256 in existing_hashes:
            continue
        existing_hashes.add(parsed.file_hash.sha256)
        all_file_hashes.append(parsed.file_hash)

        acct_id = parsed.account_meta.get("accountId", "")
        if acct_id:
            account_meta_by_id[acct_id] = {
                "holderName": parsed.account_meta.get("holderName", ""),
                "bankName": parsed.account_meta.get("bankName", "Unknown"),
                "businessCategory": parsed.account_meta.get("businessCategory", ""),
            }

        for tx in parsed.raw_transactions:
            if tx.id not in existing_tx_ids:
                existing_tx_ids.add(tx.id)
                all_raw_txs.append(tx)

        newly_added_files.append((parsed, acct_id))

    analyzed = run_forensic_analysis(
        file_hashes=all_file_hashes,
        raw_transactions=all_raw_txs,
        case_meta={
            "caseId": case_db.caseId,
            "complainantName": case_db.complainantName,
            "victimAccountId": case_db.victimAccountId,
            "reportedLoss": case_db.reportedLoss,
            "createdAt": case_db.createdAt,
        },
        account_meta_by_id=account_meta_by_id,
        existing_audit_logs=existing_record.auditLogs,
    )

    # Persist newly uploaded file hashes
    for parsed, acct_id in newly_added_files:
        fh = parsed.file_hash
        db.add(
            FileHashRecordDB(
                caseId=case_id,
                fileName=fh.fileName,
                fileType=fh.fileType,
                bankDetected=fh.bankDetected,
                transactionCount=fh.transactionCount,
                sha256=fh.sha256,
                uploadedAt=fh.uploadedAt,
                detectedAccountId=acct_id,
                detectedHolderName=parsed.account_meta.get("holderName", ""),
            )
        )

    # Replace derived transactions, accounts, and edges cleanly inside transaction
    await db.execute(delete(TransactionDB).where(TransactionDB.caseId == case_id))
    await db.execute(delete(AccountDB).where(AccountDB.caseId == case_id))
    await db.execute(delete(FlowEdgeDB).where(FlowEdgeDB.caseId == case_id))

    for tx in analyzed.transactions:
        db.add(
            TransactionDB(
                id=tx.id,
                caseId=case_id,
                date=tx.date,
                time=tx.time,
                timestampMs=tx.timestampMs,
                refId=tx.refId,
                channel=tx.channel.value,
                rawNarration=tx.rawNarration,
                debit=tx.debit,
                credit=tx.credit,
                balance=tx.balance,
                senderAccount=tx.senderAccount,
                senderName=tx.senderName,
                receiverAccount=tx.receiverAccount,
                receiverName=tx.receiverName,
                isTainted=tx.isTainted,
                taintedAmount=tx.taintedAmount,
                hopDeltaMinutes=tx.hopDeltaMinutes,
                sourceFile=tx.sourceFile,
            )
        )

    for acc in analyzed.accounts:
        db.add(
            AccountDB(
                caseId=case_id,
                accountId=acc.accountId,
                holderName=acc.holderName,
                businessCategory=acc.businessCategory,
                bankName=acc.bankName,
                role=acc.role.value,
                layer=acc.layer,
                totalInflow=acc.totalInflow,
                totalOutflow=acc.totalOutflow,
                currentBalance=acc.currentBalance,
                taintedAmountReceived=acc.taintedAmountReceived,
                riskScore=acc.riskScore,
                riskLevel=acc.riskLevel.value,
                explainableReasons=acc.explainableReasons,
                recommendedAction=acc.recommendedAction.value,
                linkedUtrs=acc.linkedUtrs,
            )
        )

    for edge in analyzed.edges:
        db.add(
            FlowEdgeDB(
                id=edge.id,
                caseId=case_id,
                source=edge.source,
                target=edge.target,
                amount=edge.amount,
                refId=edge.refId,
                channel=edge.channel.value,
                timeDeltaMinutes=edge.timeDeltaMinutes,
                isTainted=edge.isTainted,
            )
        )

    await db.commit()
    return analyzed


async def override_account_action(
    db: AsyncSession,
    case_id: str,
    account_id: str,
    new_action: RecommendedAction,
    reason: str,
    officer_badge: str,
) -> AuditLogEntry:
    result = await db.execute(
        select(AccountDB).where(AccountDB.caseId == case_id, AccountDB.accountId == account_id)
    )
    account_db = result.scalar_one_or_none()
    if not account_db:
        raise KeyError("Account not found in case")

    prev_action = (
        RecommendedAction(account_db.recommendedAction)
        if account_db.recommendedAction in RecommendedAction._value2member_map_
        else RecommendedAction.NO_ACTION
    )
    account_db.recommendedAction = new_action.value

    entry = AuditLogEntry(
        id=f"audit_{uuid.uuid4().hex[:12]}",
        timestamp=datetime.now(timezone.utc).isoformat(),
        officerBadge=officer_badge,
        accountId=account_id,
        previousAction=prev_action,
        newAction=new_action,
        reason=reason,
    )
    db.add(
        AuditLogDB(
            id=entry.id,
            caseId=case_id,
            timestamp=entry.timestamp,
            officerBadge=entry.officerBadge,
            accountId=entry.accountId,
            previousAction=entry.previousAction.value,
            newAction=entry.newAction.value,
            reason=entry.reason,
        )
    )
    await db.commit()
    return entry


# --- Screen-Specific Selectors (with Strict Empty-State Guards) ---

def build_case_overview(case: CaseRecord) -> CaseOverviewResponse:
    if not case.fileHashes and not case.transactions:
        return CaseOverviewResponse(caseId=case.caseId, hasData=False)

    tainted_debits = [tx for tx in case.transactions if tx.isTainted and tx.debit > 0]
    total_disputed = (
        case.reportedLoss
        if case.reportedLoss > 0
        else round(sum(tx.taintedAmount for tx in tainted_debits), 2)
    )
    linked_accounts = [
        a for a in case.accounts if a.taintedAmountReceived > 0 or a.accountId == case.victimAccountId
    ]
    max_layer = max((a.layer for a in case.accounts), default=0)

    tainted_ts = [tx.timestampMs for tx in case.transactions if tx.isTainted and tx.timestampMs > 0]
    velocity_mins: Optional[int] = None
    if len(tainted_ts) >= 2:
        velocity_mins = max(0, round((max(tainted_ts) - min(tainted_ts)) / 60000))
    elif tainted_ts:
        velocity_mins = 0

    channel_totals: dict[PaymentChannel, dict[str, Any]] = {}
    for ch in PaymentChannel:
        channel_totals[ch] = {"count": 0, "amount": 0.0}
    for tx in case.transactions:
        channel_totals[tx.channel]["count"] += 1
        channel_totals[tx.channel]["amount"] += tx.debit if tx.debit > 0 else tx.credit

    channel_dist = [
        ChannelDistributionItem(
            channel=ch,
            count=data["count"],
            amount=round(data["amount"], 2),
        )
        for ch, data in channel_totals.items()
        if data["count"] > 0
    ]

    return CaseOverviewResponse(
        caseId=case.caseId,
        hasData=True,
        totalDisputedAmount=round(total_disputed, 2),
        linkedAccountsCount=len(linked_accounts),
        maxLayeringDepth=max_layer,
        overallTrailVelocityMinutes=velocity_mins,
        channelDistribution=channel_dist,
        fileHashes=case.fileHashes,
    )


def build_transaction_anatomy(case: CaseRecord, tx_id: str) -> Optional[TransactionAnatomyResponse]:
    for tx in case.transactions:
        if tx.id == tx_id:
            return TransactionAnatomyResponse(
                transaction=tx,
                rawNarration=tx.rawNarration,
                senderAccount=tx.senderAccount,
                senderName=tx.senderName,
                receiverAccount=tx.receiverAccount,
                receiverName=tx.receiverName,
                channel=tx.channel,
                refId=tx.refId,
                hopDeltaMinutes=tx.hopDeltaMinutes,
                taintedAmount=tx.taintedAmount,
            )
    return None


def build_case_analytics(case: CaseRecord) -> CaseAnalyticsResponse:
    if not case.fileHashes and not case.transactions:
        return CaseAnalyticsResponse(caseId=case.caseId, hasData=False)

    receivers = [a for a in case.accounts if a.taintedAmountReceived > 0 and a.role != AccountRole.VICTIM]
    total_tainted_received = sum(a.taintedAmountReceived for a in receivers)

    fund_split = [
        FundSplitStat(
            accountId=a.accountId,
            holderName=a.holderName,
            bankName=a.bankName,
            layer=a.layer,
            taintedAmountReceived=a.taintedAmountReceived,
            sharePercent=round((a.taintedAmountReceived / total_tainted_received) * 100, 2)
            if total_tainted_received > 0
            else 0.0,
        )
        for a in sorted(receivers, key=lambda x: x.taintedAmountReceived, reverse=True)
    ]

    acct_layer_map = {a.accountId: a.layer for a in case.accounts}
    layer_deltas: dict[int, list[int]] = defaultdict(list)
    for edge in case.edges:
        if edge.isTainted:
            target_layer = acct_layer_map.get(edge.target, 1)
            layer_deltas[target_layer].append(edge.timeDeltaMinutes)

    hop_velocity = [
        HopVelocityStat(
            layer=layer,
            avgDeltaMinutes=round(sum(vals) / len(vals), 2),
            minDeltaMinutes=min(vals),
            maxDeltaMinutes=max(vals),
            hopCount=len(vals),
        )
        for layer, vals in sorted(layer_deltas.items())
    ]

    tainted_vs_clean = [
        TaintedVsCleanStat(
            accountId=a.accountId,
            holderName=a.holderName,
            taintedAmount=a.taintedAmountReceived,
            cleanBalance=round(max(0.0, a.currentBalance - a.taintedAmountReceived), 2),
            currentBalance=a.currentBalance,
        )
        for a in case.accounts
        if a.taintedAmountReceived > 0 or a.currentBalance > 0
    ]

    return CaseAnalyticsResponse(
        caseId=case.caseId,
        hasData=True,
        fundSplitStats=fund_split,
        hopVelocityStats=hop_velocity,
        taintedVsCleanStats=tainted_vs_clean,
    )


def build_case_network(case: CaseRecord, tainted_only: bool = False) -> NetworkGraphResponse:
    if not case.fileHashes and not case.transactions:
        return NetworkGraphResponse(caseId=case.caseId, hasData=False, taintedOnly=tainted_only)

    filtered_edges = [e for e in case.edges if (not tainted_only or e.isTainted)]
    connected_ids = {e.source for e in filtered_edges} | {e.target for e in filtered_edges}
    filtered_accounts = [
        a for a in case.accounts
        if (not tainted_only or a.taintedAmountReceived > 0 or a.accountId == case.victimAccountId or a.accountId in connected_ids)
    ]

    layer_counts: dict[int, int] = defaultdict(int)
    rf_nodes: list[ReactFlowNode] = []
    for acc in filtered_accounts:
        idx_in_layer = layer_counts[acc.layer]
        layer_counts[acc.layer] += 1
        rf_nodes.append(
            ReactFlowNode(
                id=acc.accountId,
                type="accountNode",
                position={"x": float(acc.layer * 320), "y": float(idx_in_layer * 170)},
                data=acc,
            )
        )

    rf_edges = [
        ReactFlowEdge(
            id=e.id,
            source=e.source,
            target=e.target,
            type="smoothstep",
            animated=e.isTainted,
            label=f"INR {e.amount:,.0f} ({e.channel.value})",
            data=e,
        )
        for e in filtered_edges
    ]

    return NetworkGraphResponse(
        caseId=case.caseId,
        hasData=True,
        taintedOnly=tainted_only,
        nodes=rf_nodes,
        edges=rf_edges,
        accounts=filtered_accounts,
        rawEdges=filtered_edges,
    )


def build_evidence_basis(case: CaseRecord, account_id: str) -> Optional[EvidenceBasisResponse]:
    acc = next((a for a in case.accounts if a.accountId == account_id), None)
    if not acc:
        return None

    utr_set = set(acc.linkedUtrs)
    matching_txs = [
        tx for tx in case.transactions
        if tx.senderAccount == account_id
        or tx.receiverAccount == account_id
        or (tx.refId and tx.refId in utr_set)
    ]
    source_files = {tx.sourceFile for tx in matching_txs if tx.sourceFile}
    source_hashes = [fh for fh in case.fileHashes if fh.fileName in source_files]

    return EvidenceBasisResponse(
        caseId=case.caseId,
        accountId=acc.accountId,
        holderName=acc.holderName,
        role=acc.role,
        riskScore=acc.riskScore,
        riskLevel=acc.riskLevel,
        recommendedAction=acc.recommendedAction,
        linkedUtrs=acc.linkedUtrs,
        explainableReasons=acc.explainableReasons,
        matchingTransactions=matching_txs,
        sourceFileHashes=source_hashes,
    )


def build_verdict(case: CaseRecord) -> VerdictResponse:
    if not case.fileHashes and not case.transactions:
        return VerdictResponse(caseId=case.caseId, hasData=False)

    sorted_accounts = sorted(case.accounts, key=lambda a: a.riskScore, reverse=True)
    return VerdictResponse(
        caseId=case.caseId,
        hasData=True,
        accounts=sorted_accounts,
        auditLogs=case.auditLogs,
    )
