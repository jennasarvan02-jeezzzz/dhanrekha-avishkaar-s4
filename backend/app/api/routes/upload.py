from typing import Optional
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.services.case_service import get_case_record, ingest_statement_files

router = APIRouter(prefix="/api/cases", tags=["Statement Upload"])

ALLOWED_EXTENSIONS = {".csv", ".xls", ".xlsx", ".pdf"}


@router.post("/{case_id}/upload", status_code=201)
async def upload_statements(
    case_id: str,
    files: Optional[list[UploadFile]] = File(default=None),
    file: Optional[UploadFile] = File(default=None),
    db: AsyncSession = Depends(get_db),
):
    """
    Screen 3: Statement Ingestion.
    Accepts one or multiple bank statements (.pdf, .csv, .xlsx, .xls) under `files` or `file`.
    Computes SHA-256 before parsing, merges all case files, runs cross-bank UTR linking & risk scoring.
    """
    incoming: list[UploadFile] = []
    if files:
        incoming.extend(files)
    if file:
        incoming.append(file)
    if not incoming:
        raise HTTPException(status_code=400, detail="No statement files provided")

    payloads: list[tuple[str, bytes]] = []
    for up in incoming:
        name = up.filename or "uploaded_file"
        ext = "." + name.lower().rsplit(".", 1)[-1] if "." in name else ""
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(status_code=400, detail=f"Unsupported file type: {name}")
        content = await up.read()
        if not content:
            raise HTTPException(status_code=400, detail=f"Uploaded file is empty: {name}")
        payloads.append((name, content))

    try:
        updated_case = await ingest_statement_files(db, case_id, payloads)
    except KeyError:
        raise HTTPException(status_code=404, detail="Case not found")
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Could not parse statement file: {exc}")

    return {
        "caseId": updated_case.caseId,
        "fileHashes": [fh.model_dump() for fh in updated_case.fileHashes],
        "transactionCount": len(updated_case.transactions),
        "accountCount": len(updated_case.accounts),
        "edgeCount": len(updated_case.edges),
    }


@router.get("/{case_id}/files")
async def list_case_files(case_id: str, db: AsyncSession = Depends(get_db)):
    case = await get_case_record(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return {"caseId": case.caseId, "fileHashes": [fh.model_dump() for fh in case.fileHashes]}
