import hashlib
import io
import os
import openpyxl
import pytest
from fastapi.testclient import TestClient
from reportlab.pdfgen import canvas
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

# Point default settings to an isolated temp SQLite path during tests
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./test_dhanreka.db"
os.environ["FALLBACK_DATABASE_URL"] = "sqlite+aiosqlite:///./test_dhanreka.db"

from app.db import database as db_module  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    db_file = tmp_path_factory.mktemp("dhanreka_test") / "test_dhanreka.db"
    db_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"

    test_engine = create_async_engine(
        db_url,
        connect_args={"check_same_thread": False},
    )
    TestSessionLocal = async_sessionmaker(test_engine, expire_on_commit=False, class_=AsyncSession)

    async def override_get_db():
        async with TestSessionLocal() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db

    import asyncio

    async def init_tables():
        async with test_engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

    asyncio.run(init_tables())

    with TestClient(app) as tc:
        yield tc

    app.dependency_overrides.clear()
    asyncio.run(test_engine.dispose())
    asyncio.run(db_module.engine.dispose())
    if os.path.exists("test_dhanreka.db"):
        try:
            os.remove("test_dhanreka.db")
        except OSError:
            pass


def _build_merchant_pdf_bytes() -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(40, 800, "State Bank of India - Account Statement")
    c.setFont("Helvetica", 9)
    c.drawString(40, 782, "Account Holder Name: Bharat Kirana Mart")
    c.drawString(40, 768, "Account Number: ACC_MERCHANT_001")
    c.drawString(40, 754, "Business Category: Retail Merchant Store")
    c.drawString(40, 730, "Date       Narration                                       Credit     Balance")
    rows = [
        ("01/11/2026", "UPI/CR/900000000001/CUSTOMER1/SBIN", "500.00", "1950500.00"),
        ("01/11/2026", "UPI/CR/900000000002/CUSTOMER2/HDFC", "1200.00", "1951700.00"),
        ("02/11/2026", "UPI/CR/900000000003/CUSTOMER3/ICIC", "800.00", "1952500.00"),
        ("02/11/2026", "UPI/CR/900000000004/CUSTOMER4/UTIB", "950.00", "1953450.00"),
        ("03/11/2026 10:06:00", "UPI/CR/UTR200000000002/MULE/ICIC", "48000.00", "2001450.00"),
    ]
    y = 712
    for dt, narr, cr, bal in rows:
        c.drawString(40, y, f"{dt} {narr} {cr} {bal}")
        y -= 16
    c.save()
    return buf.getvalue()


def test_full_dhanreka_forensic_pipeline(client: TestClient):
    # 1. Health, Root & Screen 1 Research metadata
    for path in ("/", "/health", "/api/health"):
        h = client.get(path)
        assert h.status_code == 200
        body = h.json()
        assert body["service"] == "DHANREKHA Financial Forensics API"
        assert body["status"] == "ok"
        assert body["docsUrl"] == "/docs"
        assert body["healthUrl"] == "/health"
    meta = client.get("/api/research/metadata").json()
    assert meta["platform"] == "DHANREKHA"
    assert len(meta["legalBenchmarks"]) >= 2

    # 2. Screen 2 Officer Auth
    assert client.get("/api/auth/me").status_code == 401
    login_res = client.post(
        "/api/auth/login",
        json={"name": "Insp. Ananya Rao", "badgeId": "CYB-4092", "station": "Bengaluru Cyber Crime PS"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["accessToken"]
    headers = {"Authorization": f"Bearer {token}"}
    me_res = client.get("/api/auth/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["badgeId"] == "CYB-4092"

    # 3. Create Case & Verify Empty-State Guards
    case_res = client.post(
        "/api/cases",
        json={
            "caseId": "CASE-2026-001",
            "complainantName": "Ramesh Kumar",
            "victimAccountId": "ACC_VICTIM_001",
            "reportedLoss": 50000,
        },
    )
    assert case_res.status_code == 201
    assert client.post("/api/cases", json={"caseId": "CASE-2026-001"}).status_code == 409

    overview_empty = client.get("/api/cases/CASE-2026-001/overview").json()
    assert overview_empty["hasData"] is False
    assert overview_empty["totalDisputedAmount"] is None
    assert client.get("/api/cases/CASE-2026-001/analytics").json()["hasData"] is False
    assert client.get("/api/cases/CASE-2026-001/network").json()["hasData"] is False
    assert client.get("/api/cases/CASE-2026-001/verdict").json()["hasData"] is False
    assert client.get("/api/cases/CASE-2026-001/report").status_code == 400

    # 4. Prepare Multi-Format Statements (CSV, XLSX, PDF)
    victim_csv = (
        "Account Number: ACC_VICTIM_001\n"
        "Account Holder Name: Ramesh Kumar\n"
        "Bank Name: HDFC Bank\n"
        "Txn Date,Time,Ref_ID,Narration,Debit,Credit,Balance,Sender_Account,Receiver_Account\n"
        "03/11/2026,10:00:00,UTR100000000001,IMPS/UTR100000000001/SURESH MULE/ICIC,50000,0,150000,ACC_VICTIM_001,ACC_MULE_001\n"
    ).encode("utf-8")

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append([
        "Date", "Time", "UTR", "Particulars", "Withdrawal", "Deposit",
        "Closing Balance", "Account_No", "Holder_Name", "Bank_Name",
        "Sender_Account", "Receiver_Account",
    ])
    ws.append([
        "03/11/2026", "10:00:00", "UTR100000000001", "IMPS/UTR100000000001/RAMESH KUMAR/HDFC",
        0, 50000, 50500, "ACC_MULE_001", "Suresh Mule", "ICICI Bank",
        "ACC_VICTIM_001", "ACC_MULE_001",
    ])
    ws.append([
        "03/11/2026", "10:06:00", "UTR200000000002", "UPI/DR/UTR200000000002/BHARAT KIRANA/SBIN",
        48000, 0, 2500, "ACC_MULE_001", "Suresh Mule", "ICICI Bank",
        "ACC_MULE_001", "ACC_MERCHANT_001",
    ])
    xlsx_buf = io.BytesIO()
    wb.save(xlsx_buf)
    mule_xlsx = xlsx_buf.getvalue()

    merchant_pdf = _build_merchant_pdf_bytes()

    # Upload sequentially (first CSV+XLSX, then PDF) to verify multi-batch cross-bank re-analysis
    up1 = client.post(
        "/api/cases/CASE-2026-001/upload",
        files=[
            ("files", ("victim_hdfc.csv", victim_csv, "text/csv")),
            ("files", ("mule_icici.xlsx", mule_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")),
        ],
    )
    assert up1.status_code == 201, up1.text
    up2 = client.post(
        "/api/cases/CASE-2026-001/upload",
        files=[("file", ("merchant_sbi.pdf", merchant_pdf, "application/pdf"))],
    )
    assert up2.status_code == 201, up2.text

    up_data = up2.json()
    assert len(up_data["fileHashes"]) == 3
    hashes_by_name = {f["fileName"]: f["sha256"] for f in up_data["fileHashes"]}
    assert hashes_by_name["victim_hdfc.csv"] == hashlib.sha256(victim_csv).hexdigest()
    assert hashes_by_name["mule_icici.xlsx"] == hashlib.sha256(mule_xlsx).hexdigest()
    assert hashes_by_name["merchant_sbi.pdf"] == hashlib.sha256(merchant_pdf).hexdigest()

    # 5. Verify Screen 4 Overview
    ov = client.get("/api/cases/CASE-2026-001/overview").json()
    assert ov["hasData"] is True
    assert ov["totalDisputedAmount"] == 50000.0
    assert ov["maxLayeringDepth"] == 2
    assert ov["linkedAccountsCount"] == 3

    # 6. Verify Screen 5 Transactions, Filters & Anatomy
    txs = client.get("/api/cases/CASE-2026-001/transactions").json()
    assert len(txs) == 8
    tainted_txs = client.get("/api/cases/CASE-2026-001/transactions?taintedOnly=true").json()
    assert len(tainted_txs) == 4
    searched = client.get("/api/cases/CASE-2026-001/transactions?search=UTR200000000002").json()
    assert len(searched) == 2

    anatomy = client.get(f"/api/cases/CASE-2026-001/transactions/{tainted_txs[0]['id']}").json()
    assert "rawNarration" in anatomy and "refId" in anatomy

    # 7. Verify Screen 6 Analytics & Screen 7 Network
    analytics = client.get("/api/cases/CASE-2026-001/analytics").json()
    assert analytics["hasData"] is True
    assert len(analytics["fundSplitStats"]) == 2
    assert len(analytics["hopVelocityStats"]) >= 1
    assert len(analytics["taintedVsCleanStats"]) >= 2

    net = client.get("/api/cases/CASE-2026-001/network?taintedOnly=true").json()
    assert net["hasData"] is True
    assert len(net["nodes"]) == 3
    assert len(net["edges"]) == 2

    acct_detail = client.get("/api/cases/CASE-2026-001/accounts/ACC_MULE_001").json()
    assert acct_detail["holderName"] == "Suresh Mule"

    # 8. Verify Screen 8 Verdict, Risk Scoring & Proportionality Safeguard
    verdict = client.get("/api/cases/CASE-2026-001/verdict").json()
    assert verdict["hasData"] is True
    accounts_by_id = {a["accountId"]: a for a in verdict["accounts"]}

    mule = accounts_by_id["ACC_MULE_001"]
    assert mule["layer"] == 1
    assert mule["riskScore"] == 95
    assert mule["riskLevel"] == "HIGH"
    assert mule["role"] == "SUSPECT_MULE"
    assert mule["recommendedAction"] == "FULL_ACCOUNT_RESTRICTION"

    merchant = accounts_by_id["ACC_MERCHANT_001"]
    assert merchant["layer"] == 2
    assert merchant["role"] == "INNOCENT_MERCHANT"
    assert merchant["riskLevel"] == "LOW"
    assert merchant["recommendedAction"] == "MICRO_LIEN_ONLY"
    assert any("Proportionality safeguard" in r for r in merchant["explainableReasons"])

    ev = client.get("/api/cases/CASE-2026-001/accounts/ACC_MULE_001/evidence").json()
    assert "UTR100000000001" in ev["linkedUtrs"]
    assert "UTR200000000002" in ev["linkedUtrs"]
    assert len(ev["sourceFileHashes"]) >= 1

    ov_res = client.post(
        "/api/cases/CASE-2026-001/accounts/ACC_MERCHANT_001/override",
        headers=headers,
        json={"newAction": "NO_ACTION", "reason": "Verified merchant GST invoices offline"},
    )
    assert ov_res.status_code == 200
    assert ov_res.json()["officerBadge"] == "CYB-4092"

    # Official Case Filing PDF Report
    pdf_res = client.get("/api/cases/CASE-2026-001/report", headers=headers)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content[:4] == b"%PDF"
