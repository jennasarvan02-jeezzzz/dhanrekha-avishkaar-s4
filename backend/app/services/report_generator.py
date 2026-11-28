from datetime import datetime, timezone
import io
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.schemas.forensics import (
    CaseRecord,
    OfficerProfile,
    RecommendedAction,
)


def _fmt_inr(val: float) -> str:
    return f"INR {val:,.2f}"


def _action_label(action: RecommendedAction) -> str:
    if action == RecommendedAction.FULL_ACCOUNT_RESTRICTION:
        return "Full Account Restriction"
    if action == RecommendedAction.MICRO_LIEN_ONLY:
        return "Micro-Lien on Disputed Amount Only"
    return "No Action"


def generate_official_case_report_pdf(
    case_data: CaseRecord,
    officer: OfficerProfile,
) -> bytes:
    """
    Generate the 3-section Official Case Filing & Micro-Lien PDF Report:
    Page 1: Official Filing Cover & Summary
    Page 2: Account Risk & Proportionate Action Schedule
    Page 3: Chronological UTR Money Trail, Chain of Custody & Officer Override Audit Log
    """
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        leftMargin=14 * mm,
        rightMargin=14 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
        title=f"DHANREKHA_Case_Report_{case_data.caseId}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "DhanrekhaTitle",
        parent=styles["Heading1"],
        fontSize=18,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=6,
    )
    subtitle_style = ParagraphStyle(
        "DhanrekhaSubtitle",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#475569"),
        spaceAfter=12,
    )
    section_style = ParagraphStyle(
        "DhanrekhaSection",
        parent=styles["Heading2"],
        fontSize=13,
        textColor=colors.HexColor("#1E293B"),
        spaceBefore=6,
        spaceAfter=8,
    )
    cell_style = ParagraphStyle(
        "DhanrekhaCell",
        parent=styles["Normal"],
        fontSize=8,
        leading=10,
        textColor=colors.HexColor("#0F172A"),
    )
    mono_style = ParagraphStyle(
        "DhanrekhaMono",
        parent=styles["Normal"],
        fontName="Courier",
        fontSize=7,
        leading=9,
        textColor=colors.HexColor("#0F172A"),
    )

    tainted_txs = [tx for tx in case_data.transactions if tx.isTainted]
    total_disputed = (
        case_data.reportedLoss
        if case_data.reportedLoss > 0
        else sum(tx.taintedAmount for tx in tainted_txs if tx.debit > 0)
    )
    linked_accounts = [a for a in case_data.accounts if a.taintedAmountReceived > 0 or a.accountId == case_data.victimAccountId]
    max_layer = max((a.layer for a in case_data.accounts), default=0)
    deltas = [tx.hopDeltaMinutes for tx in tainted_txs if tx.hopDeltaMinutes is not None and tx.hopDeltaMinutes > 0]
    trail_velocity = f"{sum(deltas)} mins total ({round(sum(deltas)/len(deltas), 1)} mins avg/hop)" if deltas else "N/A (Single-hop / Anchor only)"
    generated_ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    story = []

    # ---------------- PAGE 1: OFFICIAL FILING COVER & SUMMARY ----------------
    story.append(Paragraph("DHANREKHA — OFFICIAL FINANCIAL FORENSICS CASE FILING", title_style))
    story.append(
        Paragraph(
            "Offline Local Forensic Engine | Proportionate Micro-Lien & Tainted-Fund Intelligence Report",
            subtitle_style,
        )
    )

    cover_rows = [
        ["Case ID", case_data.caseId, "Generated At (Offline)", generated_ts],
        ["Complainant Name", case_data.complainantName or "N/A", "Investigating Officer", f"{officer.name} (Badge: {officer.badgeId})"],
        ["Victim Account ID", case_data.victimAccountId or "N/A", "Police Station / Unit", officer.station],
        ["Total Disputed Amount", _fmt_inr(total_disputed), "Linked Accounts Count", str(len(linked_accounts))],
        ["Layers Traced", str(max_layer), "Overall Trail Velocity", trail_velocity],
    ]
    cover_table = Table(cover_rows, colWidths=[48 * mm, 84 * mm, 52 * mm, 84 * mm])
    cover_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#F1F5F9")),
                ("BACKGROUND", (2, 0), (2, -1), colors.HexColor("#F1F5F9")),
                ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#0F172A")),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("PADDING", (0, 0), (-1, -1), 7),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ]
        )
    )
    story.append(cover_table)
    story.append(Spacer(1, 12))
    story.append(
        Paragraph(
            "Legal & Proportionality Basis: Recommendations distinguish between high-velocity pass-through suspect mule accounts "
            "(warranting full restriction) and innocent commercial / mixed-fund counterparties (warranting a strict micro-lien limited "
            "to the traceable disputed sum only).",
            cell_style,
        )
    )
    story.append(PageBreak())

    # ---------------- PAGE 2: ACCOUNT RISK & PROPORTIONATE ACTION SCHEDULE ----------------
    story.append(Paragraph("SECTION 2 — ACCOUNT RISK & PROPORTIONATE ACTION SCHEDULE", section_style))
    sorted_accounts = sorted(case_data.accounts, key=lambda a: a.riskScore, reverse=True)

    acct_rows = [[
        Paragraph("<b>Account ID & Holder</b>", cell_style),
        Paragraph("<b>Bank</b>", cell_style),
        Paragraph("<b>Current Balance</b>", cell_style),
        Paragraph("<b>Traceable Disputed</b>", cell_style),
        Paragraph("<b>Risk Score</b>", cell_style),
        Paragraph("<b>Explainable Indicators</b>", cell_style),
        Paragraph("<b>Recommended Action</b>", cell_style),
    ]]
    for acc in sorted_accounts:
        indicators = "<br/>".join(f"• {r}" for r in acc.explainableReasons) or "None"
        acct_rows.append([
            Paragraph(f"<b>{acc.accountId}</b><br/>{acc.holderName or 'Unknown'} (L{acc.layer})", cell_style),
            Paragraph(acc.bankName or "Unknown", cell_style),
            Paragraph(_fmt_inr(acc.currentBalance), cell_style),
            Paragraph(_fmt_inr(acc.taintedAmountReceived), cell_style),
            Paragraph(f"<b>{acc.riskScore}/100</b><br/>({acc.riskLevel.value})", cell_style),
            Paragraph(indicators, cell_style),
            Paragraph(f"<b>{_action_label(acc.recommendedAction)}</b>", cell_style),
        ])

    acct_table = Table(
        acct_rows,
        colWidths=[44 * mm, 28 * mm, 32 * mm, 32 * mm, 22 * mm, 70 * mm, 40 * mm],
        repeatRows=1,
    )
    acct_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("PADDING", (0, 0), (-1, -1), 5),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(acct_table)
    story.append(PageBreak())

    # ---------------- PAGE 3: CHRONOLOGICAL UTR TRAIL, CHAIN OF CUSTODY & AUDIT LOG ----------------
    story.append(Paragraph("SECTION 3A — CHRONOLOGICAL UTR MONEY TRAIL", section_style))
    trail_rows = [[
        Paragraph("<b>Timestamp</b>", cell_style),
        Paragraph("<b>UTR / Ref ID</b>", cell_style),
        Paragraph("<b>Channel</b>", cell_style),
        Paragraph("<b>Sender -> Receiver</b>", cell_style),
        Paragraph("<b>Amount (INR)</b>", cell_style),
        Paragraph("<b>Hop Delta</b>", cell_style),
    ]]
    trail_source = tainted_txs if tainted_txs else case_data.transactions
    for tx in trail_source[:100]:
        amt = tx.taintedAmount if tx.taintedAmount > 0 else (tx.debit or tx.credit)
        delta_txt = f"{tx.hopDeltaMinutes} mins" if tx.hopDeltaMinutes is not None else "—"
        trail_rows.append([
            Paragraph(f"{tx.date} {tx.time}".strip() or "—", cell_style),
            Paragraph(tx.refId or "—", mono_style),
            Paragraph(tx.channel.value, cell_style),
            Paragraph(f"{tx.senderAccount or tx.senderName or 'Unknown'} -> {tx.receiverAccount or tx.receiverName or 'Unknown'}", cell_style),
            Paragraph(_fmt_inr(amt), cell_style),
            Paragraph(delta_txt, cell_style),
        ])

    trail_table = Table(
        trail_rows,
        colWidths=[36 * mm, 42 * mm, 22 * mm, 106 * mm, 36 * mm, 26 * mm],
        repeatRows=1,
    )
    trail_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("PADDING", (0, 0), (-1, -1), 4),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(trail_table)
    story.append(Spacer(1, 10))

    story.append(Paragraph("SECTION 3B — CRYPTOGRAPHIC CHAIN OF CUSTODY (SHA-256)", section_style))
    custody_rows = [[
        Paragraph("<b>Source File</b>", cell_style),
        Paragraph("<b>Bank</b>", cell_style),
        Paragraph("<b>Tx Count</b>", cell_style),
        Paragraph("<b>Full SHA-256 Hash</b>", cell_style),
    ]]
    for fh in case_data.fileHashes:
        custody_rows.append([
            Paragraph(fh.fileName, cell_style),
            Paragraph(fh.bankDetected, cell_style),
            Paragraph(str(fh.transactionCount), cell_style),
            Paragraph(fh.sha256, mono_style),
        ])
    custody_table = Table(
        custody_rows,
        colWidths=[65 * mm, 42 * mm, 25 * mm, 136 * mm],
        repeatRows=1,
    )
    custody_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(custody_table)
    story.append(Spacer(1, 10))

    story.append(Paragraph("SECTION 3C — OFFICER OVERRIDE AUDIT LOG & CERTIFICATION", section_style))
    audit_rows = [[
        Paragraph("<b>Timestamp</b>", cell_style),
        Paragraph("<b>Officer Badge</b>", cell_style),
        Paragraph("<b>Account ID</b>", cell_style),
        Paragraph("<b>Action Change</b>", cell_style),
        Paragraph("<b>Reason</b>", cell_style),
    ]]
    if case_data.auditLogs:
        for log in case_data.auditLogs:
            audit_rows.append([
                Paragraph(log.timestamp, cell_style),
                Paragraph(log.officerBadge, cell_style),
                Paragraph(log.accountId, cell_style),
                Paragraph(f"{log.previousAction.value} -> {log.newAction.value}", cell_style),
                Paragraph(log.reason, cell_style),
            ])
    else:
        audit_rows.append([
            Paragraph("—", cell_style),
            Paragraph("—", cell_style),
            Paragraph("—", cell_style),
            Paragraph("No manual overrides recorded", cell_style),
            Paragraph("Deterministic engine recommendations unchanged.", cell_style),
        ])
    audit_table = Table(
        audit_rows,
        colWidths=[42 * mm, 32 * mm, 42 * mm, 64 * mm, 88 * mm],
        repeatRows=1,
    )
    audit_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(audit_table)
    story.append(Spacer(1, 16))

    sig_table = Table(
        [
            [
                Paragraph(f"<b>Investigating Officer Signature</b><br/><br/>{officer.name} ({officer.badgeId})", cell_style),
                Paragraph(f"<b>Station Seal & Verification</b><br/><br/>{officer.station}", cell_style),
            ]
        ],
        colWidths=[134 * mm, 134 * mm],
    )
    sig_table.setStyle(
        TableStyle(
            [
                ("BOX", (0, 0), (-1, -1), 0.75, colors.HexColor("#475569")),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("PADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    story.append(sig_table)

    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
