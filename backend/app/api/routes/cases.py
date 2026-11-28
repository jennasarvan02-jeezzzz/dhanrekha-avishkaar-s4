from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_optional_officer
from app.db.database import get_db
from app.schemas.forensics import (
    AccountNodeData,
    AuditLogEntry,
    CaseAnalyticsResponse,
    CaseCreate,
    CaseOverviewResponse,
    CaseRecord,
    CaseSummary,
    EvidenceBasisResponse,
    NetworkGraphResponse,
    OfficerProfile,
    OverrideActionRequest,
    PaymentChannel,
    Transaction,
    TransactionAnatomyResponse,
    VerdictResponse,
)
from app.services.case_service import (
    build_case_analytics,
    build_case_network,
    build_case_overview,
    build_evidence_basis,
    build_transaction_anatomy,
    build_verdict,
    create_case,
    delete_case,
    get_case_record,
    list_cases,
    override_account_action,
)
from app.services.report_generator import generate_official_case_report_pdf

router = APIRouter(prefix="/api/cases", tags=["Cases & Forensic Intelligence"])


@router.post("", response_model=CaseSummary, status_code=201)
async def create_case_endpoint(payload: CaseCreate, db: AsyncSession = Depends(get_db)):
    try:
        case = await create_case(db, payload)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    return CaseSummary(
        caseId=case.caseId,
        complainantName=case.complainantName,
        victimAccountId=case.victimAccountId,
        reportedLoss=case.reportedLoss,
        createdAt=case.createdAt,
        fileCount=0,
        transactionCount=0,
    )


@router.get("", response_model=list[CaseSummary])
async def list_cases_endpoint(db: AsyncSession = Depends(get_db)):
    return await list_cases(db)


@router.get("/{case_id}", response_model=CaseRecord)
async def get_case_endpoint(case_id: str, db: AsyncSession = Depends(get_db)):
    case = await get_case_record(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return case


@router.delete("/{case_id}")
async def delete_case_endpoint(case_id: str, db: AsyncSession = Depends(get_db)):
    deleted = await delete_case(db, case_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Case not found")
    return {"deleted": True, "caseId": case_id}


# --- Screen 4: Immediate Case Overview ---
@router.get("/{case_id}/overview", response_model=CaseOverviewResponse)
async def get_case_overview_endpoint(case_id: str, db: AsyncSession = Depends(get_db)):
    case = await get_case_record(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return build_case_overview(case)


# --- Screen 5: Unified Ledger & Transaction Anatomy ---
@router.get("/{case_id}/transactions", response_model=list[Transaction])
async def list_case_transactions_endpoint(
    case_id: str,
    channel: Optional[PaymentChannel] = Query(default=None),
    taintedOnly: bool = Query(default=False),
    accountId: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    case = await get_case_record(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    txs = case.transactions
    if channel:
        txs = [t for t in txs if t.channel == channel]
    if taintedOnly:
        txs = [t for t in txs if t.isTainted]
    if accountId:
        txs = [t for t in txs if t.senderAccount == accountId or t.receiverAccount == accountId]
    if search:
        q = search.strip().lower()
        txs = [
            t for t in txs
            if q in t.refId.lower()
            or q in t.rawNarration.lower()
            or q in t.senderAccount.lower()
            or q in t.senderName.lower()
            or q in t.receiverAccount.lower()
            or q in t.receiverName.lower()
        ]
    return txs


@router.get("/{case_id}/transactions/{tx_id}", response_model=TransactionAnatomyResponse)
async def get_transaction_anatomy_endpoint(
    case_id: str,
    tx_id: str,
    db: AsyncSession = Depends(get_db),
):
    case = await get_case_record(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    anatomy = build_transaction_anatomy(case, tx_id)
    if not anatomy:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return anatomy


# --- Screen 6: Forensic Statistics & Flow Analytics ---
@router.get("/{case_id}/analytics", response_model=CaseAnalyticsResponse)
async def get_case_analytics_endpoint(case_id: str, db: AsyncSession = Depends(get_db)):
    case = await get_case_record(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return build_case_analytics(case)


# --- Screen 7: Interactive Networked Account Map ---
@router.get("/{case_id}/network", response_model=NetworkGraphResponse)
async def get_case_network_endpoint(
    case_id: str,
    taintedOnly: bool = Query(default=False),
    db: AsyncSession = Depends(get_db),
):
    case = await get_case_record(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return build_case_network(case, tainted_only=taintedOnly)


@router.get("/{case_id}/accounts/{account_id}", response_model=AccountNodeData)
async def get_account_holder_details_endpoint(
    case_id: str,
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    case = await get_case_record(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    acc = next((a for a in case.accounts if a.accountId == account_id), None)
    if not acc:
        raise HTTPException(status_code=404, detail="Account not found in case")
    return acc


# --- Screen 8: Final Verdict, Evidence Basis, Overrides & PDF Report ---
@router.get("/{case_id}/verdict", response_model=VerdictResponse)
async def get_case_verdict_endpoint(case_id: str, db: AsyncSession = Depends(get_db)):
    case = await get_case_record(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return build_verdict(case)


@router.get("/{case_id}/accounts/{account_id}/evidence", response_model=EvidenceBasisResponse)
async def get_account_evidence_endpoint(
    case_id: str,
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    case = await get_case_record(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    evidence = build_evidence_basis(case, account_id)
    if not evidence:
        raise HTTPException(status_code=404, detail="Account not found in case")
    return evidence


@router.post("/{case_id}/accounts/{account_id}/override", response_model=AuditLogEntry)
async def override_account_action_endpoint(
    case_id: str,
    account_id: str,
    payload: OverrideActionRequest,
    officer: Optional[OfficerProfile] = Depends(get_optional_officer),
    db: AsyncSession = Depends(get_db),
):
    badge = officer.badgeId if officer else (payload.officerBadge or "").strip()
    if not badge:
        raise HTTPException(
            status_code=401,
            detail="Officer authentication or officerBadge is required to log an override",
        )
    try:
        return await override_account_action(
            db=db,
            case_id=case_id,
            account_id=account_id,
            new_action=payload.newAction,
            reason=payload.reason.strip(),
            officer_badge=badge,
        )
    except KeyError:
        raise HTTPException(status_code=404, detail="Account not found in case")


@router.get("/{case_id}/report")
async def download_official_case_report_endpoint(
    case_id: str,
    officerName: str = Query(default="Investigating Officer"),
    officerBadge: str = Query(default="UNSPECIFIED"),
    station: str = Query(default="Cyber Crime Police Station"),
    officer: Optional[OfficerProfile] = Depends(get_optional_officer),
    db: AsyncSession = Depends(get_db),
):
    case = await get_case_record(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if not case.fileHashes and not case.transactions:
        raise HTTPException(
            status_code=400,
            detail="No statements uploaded for this case yet. Upload bank statements first.",
        )

    effective_officer = officer or OfficerProfile(
        name=officerName,
        badgeId=officerBadge,
        station=station,
        loggedInAt="",
    )
    pdf_bytes = generate_official_case_report_pdf(case, effective_officer)
    filename = f"DHANREKHA_Case_Report_{case.caseId}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
