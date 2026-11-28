from datetime import datetime, timezone
from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class CaseRecordDB(Base):
    __tablename__ = "cases"

    caseId: Mapped[str] = mapped_column(String(80), primary_key=True)
    complainantName: Mapped[str] = mapped_column(String(200), default="")
    victimAccountId: Mapped[str] = mapped_column(String(100), default="")
    reportedLoss: Mapped[float] = mapped_column(Float, default=0.0)
    createdAt: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    files = relationship("FileHashRecordDB", back_populates="case", cascade="all, delete-orphan")
    transactions = relationship("TransactionDB", back_populates="case", cascade="all, delete-orphan")
    accounts = relationship("AccountDB", back_populates="case", cascade="all, delete-orphan")
    edges = relationship("FlowEdgeDB", back_populates="case", cascade="all, delete-orphan")
    auditLogs = relationship("AuditLogDB", back_populates="case", cascade="all, delete-orphan")


class FileHashRecordDB(Base):
    __tablename__ = "uploaded_files"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    caseId: Mapped[str] = mapped_column(ForeignKey("cases.caseId", ondelete="CASCADE"), index=True)
    fileName: Mapped[str] = mapped_column(String(255))
    fileType: Mapped[str] = mapped_column(String(20))
    bankDetected: Mapped[str] = mapped_column(String(120), default="Unknown")
    transactionCount: Mapped[int] = mapped_column(Integer, default=0)
    sha256: Mapped[str] = mapped_column(String(64))
    uploadedAt: Mapped[str] = mapped_column(String(50))
    detectedAccountId: Mapped[str] = mapped_column(String(120), default="")
    detectedHolderName: Mapped[str] = mapped_column(String(200), default="")

    case = relationship("CaseRecordDB", back_populates="files")


class TransactionDB(Base):
    __tablename__ = "transactions"
    __table_args__ = (UniqueConstraint("caseId", "id", name="uq_case_tx_id"),)

    pk: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id: Mapped[str] = mapped_column(String(120), index=True)
    caseId: Mapped[str] = mapped_column(ForeignKey("cases.caseId", ondelete="CASCADE"), index=True)
    date: Mapped[str] = mapped_column(String(30), default="")
    time: Mapped[str] = mapped_column(String(30), default="")
    timestampMs: Mapped[int] = mapped_column(BigInteger, default=0, index=True)
    refId: Mapped[str] = mapped_column(String(120), default="", index=True)
    channel: Mapped[str] = mapped_column(String(20), default="OTHER")
    rawNarration: Mapped[str] = mapped_column(Text, default="")
    debit: Mapped[float] = mapped_column(Float, default=0.0)
    credit: Mapped[float] = mapped_column(Float, default=0.0)
    balance: Mapped[float] = mapped_column(Float, default=0.0)
    senderAccount: Mapped[str] = mapped_column(String(120), default="")
    senderName: Mapped[str] = mapped_column(String(200), default="")
    receiverAccount: Mapped[str] = mapped_column(String(120), default="")
    receiverName: Mapped[str] = mapped_column(String(200), default="")
    isTainted: Mapped[bool] = mapped_column(Boolean, default=False)
    taintedAmount: Mapped[float] = mapped_column(Float, default=0.0)
    hopDeltaMinutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sourceFile: Mapped[str] = mapped_column(String(255), default="")

    case = relationship("CaseRecordDB", back_populates="transactions")


class AccountDB(Base):
    __tablename__ = "accounts"
    __table_args__ = (UniqueConstraint("caseId", "accountId", name="uq_case_account"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    caseId: Mapped[str] = mapped_column(ForeignKey("cases.caseId", ondelete="CASCADE"), index=True)
    accountId: Mapped[str] = mapped_column(String(120), index=True)
    holderName: Mapped[str] = mapped_column(String(200), default="")
    businessCategory: Mapped[str] = mapped_column(String(120), default="")
    bankName: Mapped[str] = mapped_column(String(120), default="")
    role: Mapped[str] = mapped_column(String(30), default="EXIT_NODE")
    layer: Mapped[int] = mapped_column(Integer, default=0)
    totalInflow: Mapped[float] = mapped_column(Float, default=0.0)
    totalOutflow: Mapped[float] = mapped_column(Float, default=0.0)
    currentBalance: Mapped[float] = mapped_column(Float, default=0.0)
    taintedAmountReceived: Mapped[float] = mapped_column(Float, default=0.0)
    riskScore: Mapped[int] = mapped_column(Integer, default=0)
    riskLevel: Mapped[str] = mapped_column(String(20), default="LOW")
    explainableReasons: Mapped[list] = mapped_column(JSON, default=list)
    recommendedAction: Mapped[str] = mapped_column(String(40), default="NO_ACTION")
    linkedUtrs: Mapped[list] = mapped_column(JSON, default=list)

    case = relationship("CaseRecordDB", back_populates="accounts")


class FlowEdgeDB(Base):
    __tablename__ = "flow_edges"
    __table_args__ = (UniqueConstraint("caseId", "id", name="uq_case_edge_id"),)

    pk: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id: Mapped[str] = mapped_column(String(160), index=True)
    caseId: Mapped[str] = mapped_column(ForeignKey("cases.caseId", ondelete="CASCADE"), index=True)
    source: Mapped[str] = mapped_column(String(120), index=True)
    target: Mapped[str] = mapped_column(String(120), index=True)
    amount: Mapped[float] = mapped_column(Float, default=0.0)
    refId: Mapped[str] = mapped_column(String(120), default="")
    channel: Mapped[str] = mapped_column(String(20), default="OTHER")
    timeDeltaMinutes: Mapped[int] = mapped_column(Integer, default=0)
    isTainted: Mapped[bool] = mapped_column(Boolean, default=False)

    case = relationship("CaseRecordDB", back_populates="edges")


class AuditLogDB(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    caseId: Mapped[str] = mapped_column(ForeignKey("cases.caseId", ondelete="CASCADE"), index=True)
    timestamp: Mapped[str] = mapped_column(String(50))
    officerBadge: Mapped[str] = mapped_column(String(100), default="")
    accountId: Mapped[str] = mapped_column(String(120), default="")
    previousAction: Mapped[str] = mapped_column(String(40), default="NO_ACTION")
    newAction: Mapped[str] = mapped_column(String(40), default="NO_ACTION")
    reason: Mapped[str] = mapped_column(Text, default="")

    case = relationship("CaseRecordDB", back_populates="auditLogs")
