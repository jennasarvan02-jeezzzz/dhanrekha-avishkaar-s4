import csv
from dataclasses import dataclass
from datetime import datetime, timezone, timedelta
import hashlib
import io
import re
from typing import Any, Optional
import openpyxl
import pdfplumber
import xlrd

from app.schemas.forensics import (
    FileHashRecord,
    PaymentChannel,
    Transaction,
)

IST = timezone(timedelta(hours=5, minutes=30))

BANK_PATTERNS: list[tuple[str, str]] = [
    (r"\bHDFC\b|HDFC0", "HDFC Bank"),
    (r"\bICICI\b|ICIC0", "ICICI Bank"),
    (r"\bSBI\b|STATE BANK OF INDIA|SBIN0", "State Bank of India"),
    (r"\bAXIS\b|UTIB0", "Axis Bank"),
    (r"\bKOTAK\b|KKBK0", "Kotak Mahindra Bank"),
    (r"\bPNB\b|PUNJAB NATIONAL|PUNB0", "Punjab National Bank"),
    (r"\bBOB\b|BANK OF BARODA|BARB0", "Bank of Baroda"),
    (r"\bCANARA\b|CNRB0", "Canara Bank"),
    (r"\bUNION BANK\b|UBIN0", "Union Bank of India"),
    (r"\bYES\s*BANK\b|YESB0", "Yes Bank"),
    (r"\bINDUSIND\b|INDB0", "IndusInd Bank"),
    (r"\bIDFC\b|IDFB0", "IDFC First Bank"),
    (r"\bFEDERAL\b|FDRL0", "Federal Bank"),
    (r"\bPAYTM\b|PYTM0", "Paytm Payments Bank"),
    (r"\bAIRTEL\b|AIRP0", "Airtel Payments Bank"),
]

COLUMN_ALIASES: dict[str, set[str]] = {
    "date": {
        "date", "txndate", "transactiondate", "valuedate", "postingdate",
        "transdate", "txndt", "valuedt", "datetime", "txndatetime",
    },
    "time": {"time", "txntime", "transactiontime"},
    "refId": {
        "refid", "utr", "rrn", "refno", "referenceno", "chqrefno",
        "chequerefno", "utrrrn", "transactionid", "txnid", "utrno",
        "rrnno", "ref", "referencenumber", "utrnumber",
    },
    "narration": {
        "narration", "description", "particulars", "details", "remarks",
        "transactionremarks", "memo", "rawnarration", "txndetails",
    },
    "debit": {
        "debit", "withdrawal", "withdrawalamt", "dr", "debitamount",
        "debitinr", "withdrawalamount", "paidout",
    },
    "credit": {
        "credit", "deposit", "depositamt", "cr", "creditamount",
        "creditinr", "depositamount", "paidin",
    },
    "balance": {
        "balance", "closingbalance", "runningbalance", "availablebalance", "bal",
    },
    "amount": {"amount", "txnamount", "transactionamount", "amt"},
    "drcr": {"drcr", "type", "txntype", "indicator", "crdr", "debitcredit"},
    "senderAccount": {
        "senderaccount", "fromaccount", "sourceaccount", "debitaccount",
        "remitteraccount", "senderacc", "senderacct",
    },
    "senderName": {"sendername", "fromname", "remittername", "sender"},
    "receiverAccount": {
        "receiveraccount", "toaccount", "beneficiaryaccount", "creditaccount",
        "targetaccount", "receiveracc", "receiveracct",
    },
    "receiverName": {"receivername", "toname", "beneficiaryname", "receiver", "payee"},
    "channel": {"channel", "mode", "paymentmode", "paymentchannel"},
    "accountId": {"accountid", "accountno", "accountnumber", "acctno", "acno"},
    "holderName": {"holdername", "accountholder", "customername", "accountholdername"},
    "bankName": {"bankname", "bank"},
    "businessCategory": {"businesscategory", "category", "merchantcategory"},
}


@dataclass
class ParsedStatementResult:
    file_hash: FileHashRecord
    raw_transactions: list[Transaction]
    account_meta: dict[str, Any]


def _norm_key(col: Any) -> str:
    return re.sub(r"[^a-z0-9]", "", str(col).strip().lower())


def _clean_str(val: Any) -> str:
    if val is None:
        return ""
    s = str(val).strip()
    return "" if s.lower() in {"nan", "none", "nat", "null"} else s


def _clean_float(val: Any) -> float:
    if val is None:
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    text = str(val).strip()
    if not text or text.lower() in {"nan", "none", "null", "-", "--"}:
        return 0.0
    negative = text.startswith("(") and text.endswith(")")
    text = re.sub(r"(?i)(inr|rs\.?|₹|\bdr\b|\bcr\b|,|\s|\(|\))", "", text)
    if not text:
        return 0.0
    try:
        num = float(text)
        return -abs(num) if negative else num
    except ValueError:
        return 0.0


def _detect_bank_name(text: str) -> str:
    upper = text.upper()
    for pattern, label in BANK_PATTERNS:
        if re.search(pattern, upper):
            return label
    return "Unknown"


def _parse_datetime_parts(date_val: Any, time_val: Any = "") -> tuple[str, str, int]:
    if date_val is None or date_val == "":
        return "", "", 0

    if isinstance(date_val, datetime):
        dt = date_val
    else:
        raw_date = _clean_str(date_val)
        raw_time = _clean_str(time_val)
        if not raw_date:
            return "", "", 0
        combined = f"{raw_date} {raw_time}".strip() if raw_time and raw_time not in raw_date else raw_date
        dt = None
        formats = [
            "%Y-%m-%d %H:%M:%S",
            "%Y-%m-%d %H:%M",
            "%d/%m/%Y %H:%M:%S",
            "%d/%m/%Y %H:%M",
            "%d-%m-%Y %H:%M:%S",
            "%d-%m-%Y %H:%M",
            "%d %b %Y %H:%M:%S",
            "%d %b %Y %H:%M",
            "%d-%b-%Y %H:%M:%S",
            "%d-%b-%Y %H:%M",
            "%Y-%m-%dT%H:%M:%S",
            "%Y-%m-%d",
            "%d/%m/%Y",
            "%d-%m-%Y",
            "%d/%m/%y",
            "%d-%m-%y",
            "%d %b %Y",
            "%d-%b-%Y",
            "%m/%d/%Y",
        ]
        for fmt in formats:
            try:
                dt = datetime.strptime(combined, fmt)
                break
            except ValueError:
                continue
        if dt is None:
            return raw_date, raw_time, 0

    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=IST)
    return dt.strftime("%Y-%m-%d"), dt.strftime("%H:%M:%S"), int(dt.timestamp() * 1000)


def decode_narration(narration: str, explicit_channel: str = "", explicit_ref: str = "") -> dict[str, Any]:
    text = (narration or "").strip()
    upper = text.upper()

    channel = PaymentChannel.OTHER
    if explicit_channel:
        cand = explicit_channel.strip().upper()
        if cand in PaymentChannel._value2member_map_:
            channel = PaymentChannel(cand)
    if channel == PaymentChannel.OTHER:
        if "UPI" in upper or "@" in text:
            channel = PaymentChannel.UPI
        elif "IMPS" in upper:
            channel = PaymentChannel.IMPS
        elif "NEFT" in upper:
            channel = PaymentChannel.NEFT
        elif "RTGS" in upper:
            channel = PaymentChannel.RTGS
        elif "ATM" in upper or "CASH WDL" in upper:
            channel = PaymentChannel.ATM

    ref_id = _clean_str(explicit_ref)
    if ref_id in {"-", "--"}:
        ref_id = ""
    if not ref_id:
        ref_patterns = [
            r"(?i)\bUPI/(?:DR|CR)?/?([A-Z0-9]{12,22})",
            r"(?i)\b(?:RRN|UTR)[:\s/-]*([A-Z0-9]{12,22})",
            r"(?i)\bIMPS[-/:]([A-Z0-9]{12,22})",
            r"(?i)\b(?:NEFT|RTGS)[-/*:]([A-Z0-9]{11,22})",
            r"\b(\d{12})\b",
        ]
        for pat in ref_patterns:
            m = re.search(pat, text)
            if m:
                ref_id = m.group(1).upper()
                break

    counterparty_name = ""
    counterparty_account = ""
    counterparty_bank = _detect_bank_name(text)

    parts = [p.strip() for p in re.split(r"[/|]", text) if p.strip()]
    if len(parts) >= 3 and parts[0].upper() in {"UPI", "IMPS", "NEFT", "RTGS"}:
        filtered = [
            p for p in parts[1:]
            if p.upper() not in {"DR", "CR", "P2P", "P2M", "TRANSFER", "TO", "BY"}
            and p.upper() != ref_id.upper()
        ]
        for part in filtered:
            if re.match(r"^[A-Z0-9._%+-]+@[A-Z0-9.-]+$", part, re.I):
                if not counterparty_account:
                    counterparty_account = part.lower()
                if not counterparty_name:
                    counterparty_name = part.split("@")[0].replace(".", " ").title()
            elif re.match(r"^(?:ACC[-_]?|X+)?\d{6,18}$", part, re.I):
                if not counterparty_account:
                    counterparty_account = part
            elif _detect_bank_name(part) != "Unknown":
                counterparty_bank = _detect_bank_name(part)
            elif not counterparty_name and not re.match(r"^\d+$", part):
                counterparty_name = part

    if not counterparty_account:
        acct_m = re.search(r"(?i)\b(?:ACC[-_]?|A/C\s*(?:NO)?[:\s-]*)([A-Z0-9*X]{6,18})\b", text)
        if acct_m:
            counterparty_account = acct_m.group(1)

    if not counterparty_account:
        vpa_m = re.search(r"\b([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+)\b", text)
        if vpa_m:
            counterparty_account = vpa_m.group(1).lower()
            if not counterparty_name:
                counterparty_name = vpa_m.group(1).split("@")[0].replace(".", " ").title()

    if not counterparty_name and "-" in text:
        dash_parts = [p.strip() for p in text.split("-") if p.strip()]
        for part in dash_parts[1:]:
            if part.upper() != ref_id.upper() and not re.match(r"^\d+$", part):
                if _detect_bank_name(part) == "Unknown":
                    counterparty_name = part
                    break

    return {
        "channel": channel,
        "refId": ref_id,
        "counterpartyName": counterparty_name,
        "counterpartyAccount": counterparty_account,
        "counterpartyBank": counterparty_bank,
    }


def _extract_metadata_from_lines(lines: list[str], filename: str) -> dict[str, Any]:
    joined = "\n".join(lines)
    bank_name = "Unknown"
    for line in lines[:12]:
        detected = _detect_bank_name(line)
        if detected != "Unknown":
            bank_name = detected
            break
    if bank_name == "Unknown":
        bank_name = _detect_bank_name(filename + "\n" + joined)
    meta: dict[str, Any] = {
        "accountId": "",
        "holderName": "",
        "bankName": bank_name,
        "businessCategory": "",
    }
    m_acct = re.search(
        r"(?i)(?:Account\s*(?:Number|No\.?|ID)|A/c\s*No\.?|Acct\s*No\.?)\s*[:\-]?\s*([A-Z0-9X*_-]{6,25})",
        joined,
    )
    if m_acct:
        meta["accountId"] = m_acct.group(1).strip()

    m_holder = re.search(
        r"(?i)(?:Account\s*Holder(?:\s*Name)?|Customer\s*Name|Account\s*Name)\s*[:\-]\s*([A-Za-z0-9 .&'-]{2,80})",
        joined,
    )
    if m_holder:
        candidate = m_holder.group(1).strip().split("\n")[0].strip()
        meta["holderName"] = re.split(r"\s{2,}|\t", candidate)[0].strip()

    m_cat = re.search(
        r"(?i)(?:Business\s*Category|Merchant\s*Category|Category)\s*[:\-]\s*([A-Za-z0-9 &/'-]{2,60})",
        joined,
    )
    if m_cat:
        meta["businessCategory"] = m_cat.group(1).strip().split("\n")[0].strip()

    return meta


def _map_columns(columns: list[Any]) -> dict[str, int]:
    mapped: dict[str, int] = {}
    for idx, col in enumerate(columns):
        norm = _norm_key(col)
        for canonical, aliases in COLUMN_ALIASES.items():
            if norm in aliases and canonical not in mapped:
                mapped[canonical] = idx
                break
    return mapped


def _find_header_row_index(rows: list[list[Any]]) -> tuple[int, list[str]]:
    pre_header_lines: list[str] = []
    for idx in range(min(25, len(rows))):
        row_vals = [_clean_str(v) for v in rows[idx] if _clean_str(v)]
        if not row_vals:
            continue
        col_map = _map_columns(rows[idx])
        if "date" in col_map and (
            "narration" in col_map or "debit" in col_map or "credit" in col_map or "amount" in col_map
        ):
            return idx, pre_header_lines
        pre_header_lines.append(" | ".join(row_vals))
    return 0, pre_header_lines


def _rows_to_transactions(
    headers: list[Any],
    data_rows: list[list[Any]],
    filename: str,
    account_meta: dict[str, Any],
) -> list[Transaction]:
    col_map = _map_columns(headers)
    if not col_map:
        return []

    transactions: list[Transaction] = []
    stmt_acct = account_meta.get("accountId", "")
    stmt_holder = account_meta.get("holderName", "")

    for idx, row in enumerate(data_rows):
        def _get(key: str) -> Any:
            col_idx = col_map.get(key)
            if col_idx is None or col_idx >= len(row):
                return ""
            return row[col_idx]

        date_str, time_str, ts_ms = _parse_datetime_parts(_get("date"), _get("time"))
        narration = _clean_str(_get("narration"))

        debit = abs(_clean_float(_get("debit")))
        credit = abs(_clean_float(_get("credit")))
        balance = _clean_float(_get("balance"))

        if debit == 0.0 and credit == 0.0 and "amount" in col_map:
            amt = _clean_float(_get("amount"))
            drcr = _clean_str(_get("drcr")).upper()
            if amt < 0 or drcr in {"DR", "DEBIT", "D", "WITHDRAWAL"}:
                debit = abs(amt)
            elif amt > 0:
                credit = abs(amt)

        if not date_str and debit == 0.0 and credit == 0.0 and not narration:
            continue
        if re.search(r"(?i)\b(opening balance|closing balance|total)\b", narration) and debit == 0.0 and credit == 0.0:
            continue

        decoded = decode_narration(
            narration,
            explicit_channel=_clean_str(_get("channel")),
            explicit_ref=_clean_str(_get("refId")),
        )

        sender_acct = _clean_str(_get("senderAccount"))
        sender_name = _clean_str(_get("senderName"))
        receiver_acct = _clean_str(_get("receiverAccount"))
        receiver_name = _clean_str(_get("receiverName"))

        row_acct = _clean_str(_get("accountId"))
        if row_acct and not stmt_acct:
            stmt_acct = row_acct
            account_meta["accountId"] = row_acct

        row_holder = _clean_str(_get("holderName"))
        if row_holder and not stmt_holder:
            stmt_holder = row_holder
            account_meta["holderName"] = row_holder

        row_bank = _clean_str(_get("bankName"))
        if row_bank and account_meta.get("bankName") == "Unknown":
            account_meta["bankName"] = row_bank

        row_cat = _clean_str(_get("businessCategory"))
        if row_cat and not account_meta.get("businessCategory"):
            account_meta["businessCategory"] = row_cat

        if debit > 0:
            if not sender_acct and stmt_acct:
                sender_acct = stmt_acct
            if not sender_name and stmt_holder:
                sender_name = stmt_holder
            if not receiver_acct:
                receiver_acct = decoded["counterpartyAccount"] or (
                    f"CP:{decoded['counterpartyName']}" if decoded["counterpartyName"] else ""
                )
            if not receiver_name:
                receiver_name = decoded["counterpartyName"]
        elif credit > 0:
            if not receiver_acct and stmt_acct:
                receiver_acct = stmt_acct
            if not receiver_name and stmt_holder:
                receiver_name = stmt_holder
            if not sender_acct:
                sender_acct = decoded["counterpartyAccount"] or (
                    f"CP:{decoded['counterpartyName']}" if decoded["counterpartyName"] else ""
                )
            if not sender_name:
                sender_name = decoded["counterpartyName"]

        tx_id = hashlib.sha256(
            f"{filename}:{idx}:{date_str}:{time_str}:{decoded['refId']}:{debit}:{credit}:{balance}".encode("utf-8")
        ).hexdigest()[:20]

        transactions.append(
            Transaction(
                id=f"tx_{tx_id}",
                date=date_str,
                time=time_str,
                timestampMs=ts_ms,
                refId=decoded["refId"],
                channel=decoded["channel"],
                rawNarration=narration,
                debit=round(debit, 2),
                credit=round(credit, 2),
                balance=round(balance, 2),
                senderAccount=sender_acct,
                senderName=sender_name,
                receiverAccount=receiver_acct,
                receiverName=receiver_name,
                isTainted=False,
                taintedAmount=0.0,
                hopDeltaMinutes=None,
                sourceFile=filename,
            )
        )

    if not account_meta.get("accountId") and transactions:
        candidates: dict[str, int] = {}
        for tx in transactions:
            acct = tx.senderAccount if tx.debit > 0 else tx.receiverAccount
            if acct and not acct.startswith("CP:"):
                candidates[acct] = candidates.get(acct, 0) + 1
        if candidates:
            account_meta["accountId"] = max(candidates, key=lambda k: candidates[k])

    return transactions


def _parse_csv(content: bytes, filename: str) -> tuple[list[Transaction], dict[str, Any]]:
    text = None
    for encoding in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            text = content.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        return [], _extract_metadata_from_lines([], filename)

    rows = [row for row in csv.reader(io.StringIO(text)) if any(_clean_str(c) for c in row)]
    if not rows:
        return [], _extract_metadata_from_lines([], filename)

    header_idx, pre_lines = _find_header_row_index(rows)
    meta = _extract_metadata_from_lines(pre_lines, filename)
    headers = rows[header_idx]
    data_rows = rows[header_idx + 1:]
    return _rows_to_transactions(headers, data_rows, filename, meta), meta


def _parse_excel(content: bytes, filename: str, ext: str) -> tuple[list[Transaction], dict[str, Any]]:
    rows: list[list[Any]] = []
    if ext == ".xls":
        wb = xlrd.open_workbook(file_contents=content)
        sheet = wb.sheet_by_index(0)
        for r in range(sheet.nrows):
            row_vals = []
            for c in range(sheet.ncols):
                cell = sheet.cell(r, c)
                if cell.ctype == xlrd.XL_CELL_DATE:
                    dt_tuple = xlrd.xldate_as_tuple(cell.value, wb.datemode)
                    row_vals.append(datetime(*dt_tuple))
                else:
                    row_vals.append(cell.value)
            if any(_clean_str(v) for v in row_vals):
                rows.append(row_vals)
    else:
        wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True, read_only=True)
        sheet = wb.active
        for r in sheet.iter_rows(values_only=True):
            row_vals = list(r)
            if any(_clean_str(v) for v in row_vals):
                rows.append(row_vals)
        wb.close()

    if not rows:
        return [], _extract_metadata_from_lines([], filename)

    header_idx, pre_lines = _find_header_row_index(rows)
    meta = _extract_metadata_from_lines(pre_lines, filename)
    headers = rows[header_idx]
    data_rows = rows[header_idx + 1:]
    return _rows_to_transactions(headers, data_rows, filename, meta), meta


def _parse_pdf_text_lines(lines: list[str], filename: str, account_meta: dict[str, Any]) -> list[Transaction]:
    date_line_re = re.compile(
        r"^\s*(\d{2}[/-]\d{2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{2}\s+[A-Za-z]{3}\s+\d{2,4})"
        r"(?:\s+(\d{2}:\d{2}(?::\d{2})?))?\s+(.*)$"
    )
    amount_re = re.compile(r"(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}")
    transactions: list[Transaction] = []
    stmt_acct = account_meta.get("accountId", "")
    stmt_holder = account_meta.get("holderName", "")
    prev_balance: Optional[float] = None

    for idx, line in enumerate(lines):
        m = date_line_re.match(line)
        if not m:
            continue
        raw_date, raw_time, rest = m.group(1), m.group(2) or "", m.group(3)
        date_str, time_str, ts_ms = _parse_datetime_parts(raw_date, raw_time)
        if not date_str:
            continue

        nums = amount_re.findall(rest)
        if not nums:
            continue

        parsed_nums = [_clean_float(n) for n in nums]
        balance = 0.0
        debit = 0.0
        credit = 0.0
        if len(parsed_nums) >= 3:
            debit, credit, balance = parsed_nums[-3], parsed_nums[-2], parsed_nums[-1]
        elif len(parsed_nums) == 2:
            amt, balance = parsed_nums[0], parsed_nums[1]
            if re.search(r"(?i)\bCR\b|CREDIT|DEPOSIT|BY\s", rest):
                credit = amt
            elif re.search(r"(?i)\bDR\b|DEBIT|WITHDRAWAL|TO\s", rest):
                debit = amt
            elif prev_balance is not None:
                if balance < prev_balance:
                    debit = amt
                else:
                    credit = amt
            else:
                debit = amt
        else:
            amt = parsed_nums[0]
            if re.search(r"(?i)\bCR\b|CREDIT|DEPOSIT", rest):
                credit = amt
            else:
                debit = amt

        if len(parsed_nums) >= 2:
            prev_balance = balance

        narration = re.sub(r"(?:\s+(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2})+\s*$", "", rest).strip()
        decoded = decode_narration(narration)

        sender_acct = stmt_acct if debit > 0 else (decoded["counterpartyAccount"] or "")
        sender_name = stmt_holder if debit > 0 else decoded["counterpartyName"]
        receiver_acct = decoded["counterpartyAccount"] if debit > 0 else stmt_acct
        receiver_name = decoded["counterpartyName"] if debit > 0 else stmt_holder

        tx_id = hashlib.sha256(
            f"{filename}:pdf:{idx}:{date_str}:{time_str}:{decoded['refId']}:{debit}:{credit}:{balance}".encode("utf-8")
        ).hexdigest()[:20]

        transactions.append(
            Transaction(
                id=f"tx_{tx_id}",
                date=date_str,
                time=time_str,
                timestampMs=ts_ms,
                refId=decoded["refId"],
                channel=decoded["channel"],
                rawNarration=narration,
                debit=round(debit, 2),
                credit=round(credit, 2),
                balance=round(balance, 2),
                senderAccount=sender_acct,
                senderName=sender_name,
                receiverAccount=receiver_acct,
                receiverName=receiver_name,
                isTainted=False,
                taintedAmount=0.0,
                hopDeltaMinutes=None,
                sourceFile=filename,
            )
        )

    return transactions


def _parse_pdf(content: bytes, filename: str) -> tuple[list[Transaction], dict[str, Any]]:
    page_texts: list[str] = []
    raw_tables: list[tuple[list[Any], list[list[Any]]]] = []

    with pdfplumber.open(io.BytesIO(content)) as pdf:
        for page in pdf.pages:
            txt = page.extract_text() or ""
            if txt:
                page_texts.append(txt)
            tables = page.extract_tables() or []
            for table in tables:
                if not table or len(table) < 2:
                    continue
                cleaned = [[("" if c is None else str(c).replace("\n", " ").strip()) for c in row] for row in table]
                header_idx, _ = _find_header_row_index(cleaned)
                headers = cleaned[header_idx]
                rows = cleaned[header_idx + 1:]
                if rows and _map_columns(headers):
                    raw_tables.append((headers, rows))

    full_text = "\n".join(page_texts)
    meta = _extract_metadata_from_lines(full_text.splitlines(), filename)

    txs: list[Transaction] = []
    for headers, rows in raw_tables:
        txs.extend(_rows_to_transactions(headers, rows, filename, meta))

    if not txs and full_text.strip():
        txs = _parse_pdf_text_lines(full_text.splitlines(), filename, meta)

    return txs, meta


def parse_statement_file(filename: str, content: bytes) -> ParsedStatementResult:
    """
    Parse CSV, Excel (.xlsx/.xls), or PDF bank statement.
    Computes full SHA-256 hash BEFORE parsing for cryptographic chain of custody.
    """
    sha256_hex = hashlib.sha256(content).hexdigest()
    ext = "." + filename.lower().rsplit(".", 1)[-1] if "." in filename else ""

    if ext == ".csv":
        file_type = "CSV"
        txs, account_meta = _parse_csv(content, filename)
    elif ext in {".xlsx", ".xls"}:
        file_type = "XLSX"
        txs, account_meta = _parse_excel(content, filename, ext)
    elif ext == ".pdf":
        file_type = "PDF"
        txs, account_meta = _parse_pdf(content, filename)
    else:
        raise ValueError(f"Unsupported statement format: {ext or 'unknown'}")

    bank_detected = account_meta.get("bankName") or "Unknown"
    if bank_detected == "Unknown" and txs:
        for tx in txs:
            b = _detect_bank_name(tx.rawNarration)
            if b != "Unknown":
                bank_detected = b
                break
        account_meta["bankName"] = bank_detected

    file_hash = FileHashRecord(
        fileName=filename,
        fileType=file_type,
        bankDetected=bank_detected,
        transactionCount=len(txs),
        sha256=sha256_hex,
        uploadedAt=datetime.now(timezone.utc).isoformat(),
    )
    return ParsedStatementResult(
        file_hash=file_hash,
        raw_transactions=txs,
        account_meta=account_meta,
    )
