from datetime import datetime
from enum import Enum
from typing import Literal, Optional
from pydantic import BaseModel, Field


class RiskLevel(str, Enum):
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"


class AccountRole(str, Enum):
    VICTIM = "VICTIM"
    SUSPECT_MULE = "SUSPECT_MULE"
    INNOCENT_MERCHANT = "INNOCENT_MERCHANT"
    EXIT_NODE = "EXIT_NODE"


class RecommendedAction(str, Enum):
    FULL_ACCOUNT_RESTRICTION = "FULL_ACCOUNT_RESTRICTION"
    MICRO_LIEN_ONLY = "MICRO_LIEN_ONLY"
    NO_ACTION = "NO_ACTION"


class PaymentChannel(str, Enum):
    UPI = "UPI"
    IMPS = "IMPS"
    NEFT = "NEFT"
    RTGS = "RTGS"
    ATM = "ATM"
    OTHER = "OTHER"


class OfficerProfile(BaseModel):
    name: str
    badgeId: str
    station: str
    loggedInAt: str


class OfficerLoginRequest(BaseModel):
    name: str = Field(..., min_length=1)
    badgeId: str = Field(..., min_length=1)
    station: str = Field(..., min_length=1)


class OfficerLoginResponse(BaseModel):
    accessToken: str
    tokenType: str = "bearer"
    officer: OfficerProfile


class FileHashRecord(BaseModel):
    fileName: str
    fileType: Literal["PDF", "CSV", "XLSX"]
    bankDetected: str = "Unknown"
    transactionCount: int = 0
    sha256: str
    uploadedAt: str


class Transaction(BaseModel):
    id: str
    date: str = ""
    time: str = ""
    timestampMs: int = 0
    refId: str = ""
    channel: PaymentChannel = PaymentChannel.OTHER
    rawNarration: str = ""
    debit: float = 0.0
    credit: float = 0.0
    balance: float = 0.0
    senderAccount: str = ""
    senderName: str = ""
    receiverAccount: str = ""
    receiverName: str = ""
    isTainted: bool = False
    taintedAmount: float = 0.0
    hopDeltaMinutes: Optional[int] = None
    sourceFile: str = ""


class AccountNodeData(BaseModel):
    accountId: str
    holderName: str = ""
    businessCategory: str = ""
    bankName: str = ""
    role: AccountRole = AccountRole.EXIT_NODE
    layer: int = 0
    totalInflow: float = 0.0
    totalOutflow: float = 0.0
    currentBalance: float = 0.0
    taintedAmountReceived: float = 0.0
    riskScore: int = Field(default=0, ge=0, le=100)
    riskLevel: RiskLevel = RiskLevel.LOW
    explainableReasons: list[str] = Field(default_factory=list)
    recommendedAction: RecommendedAction = RecommendedAction.NO_ACTION
    linkedUtrs: list[str] = Field(default_factory=list)


class FlowEdgeData(BaseModel):
    id: str
    source: str
    target: str
    amount: float
    refId: str = ""
    channel: PaymentChannel = PaymentChannel.OTHER
    timeDeltaMinutes: int = 0
    isTainted: bool = False


class AuditLogEntry(BaseModel):
    id: str
    timestamp: str
    officerBadge: str
    accountId: str
    previousAction: RecommendedAction
    newAction: RecommendedAction
    reason: str


class CaseCreate(BaseModel):
    caseId: str = Field(..., min_length=1)
    complainantName: str = ""
    victimAccountId: str = ""
    reportedLoss: float = Field(default=0.0, ge=0.0)


class CaseSummary(BaseModel):
    caseId: str
    complainantName: str
    victimAccountId: str
    reportedLoss: float
    createdAt: datetime
    fileCount: int = 0
    transactionCount: int = 0


class CaseRecord(BaseModel):
    caseId: str
    complainantName: str
    victimAccountId: str
    reportedLoss: float
    createdAt: datetime
    fileHashes: list[FileHashRecord] = Field(default_factory=list)
    transactions: list[Transaction] = Field(default_factory=list)
    accounts: list[AccountNodeData] = Field(default_factory=list)
    edges: list[FlowEdgeData] = Field(default_factory=list)
    auditLogs: list[AuditLogEntry] = Field(default_factory=list)


# --- Screen-specific response schemas ---

class ChannelDistributionItem(BaseModel):
    channel: PaymentChannel
    count: int
    amount: float


class CaseOverviewResponse(BaseModel):
    caseId: str
    hasData: bool
    totalDisputedAmount: Optional[float] = None
    linkedAccountsCount: int = 0
    maxLayeringDepth: int = 0
    overallTrailVelocityMinutes: Optional[int] = None
    channelDistribution: list[ChannelDistributionItem] = Field(default_factory=list)
    fileHashes: list[FileHashRecord] = Field(default_factory=list)


class TransactionAnatomyResponse(BaseModel):
    transaction: Transaction
    rawNarration: str
    senderAccount: str
    senderName: str
    receiverAccount: str
    receiverName: str
    channel: PaymentChannel
    refId: str
    hopDeltaMinutes: Optional[int] = None
    taintedAmount: float


class FundSplitStat(BaseModel):
    accountId: str
    holderName: str
    bankName: str
    layer: int
    taintedAmountReceived: float
    sharePercent: float


class HopVelocityStat(BaseModel):
    layer: int
    avgDeltaMinutes: float
    minDeltaMinutes: int
    maxDeltaMinutes: int
    hopCount: int


class TaintedVsCleanStat(BaseModel):
    accountId: str
    holderName: str
    taintedAmount: float
    cleanBalance: float
    currentBalance: float


class CaseAnalyticsResponse(BaseModel):
    caseId: str
    hasData: bool
    fundSplitStats: list[FundSplitStat] = Field(default_factory=list)
    hopVelocityStats: list[HopVelocityStat] = Field(default_factory=list)
    taintedVsCleanStats: list[TaintedVsCleanStat] = Field(default_factory=list)


class ReactFlowNode(BaseModel):
    id: str
    type: str = "accountNode"
    position: dict[str, float]
    data: AccountNodeData


class ReactFlowEdge(BaseModel):
    id: str
    source: str
    target: str
    type: str = "smoothstep"
    animated: bool = False
    label: str = ""
    data: FlowEdgeData


class NetworkGraphResponse(BaseModel):
    caseId: str
    hasData: bool
    taintedOnly: bool = False
    nodes: list[ReactFlowNode] = Field(default_factory=list)
    edges: list[ReactFlowEdge] = Field(default_factory=list)
    accounts: list[AccountNodeData] = Field(default_factory=list)
    rawEdges: list[FlowEdgeData] = Field(default_factory=list)


class EvidenceBasisResponse(BaseModel):
    caseId: str
    accountId: str
    holderName: str
    role: AccountRole
    riskScore: int
    riskLevel: RiskLevel
    recommendedAction: RecommendedAction
    linkedUtrs: list[str]
    explainableReasons: list[str]
    matchingTransactions: list[Transaction]
    sourceFileHashes: list[FileHashRecord]


class OverrideActionRequest(BaseModel):
    newAction: RecommendedAction
    reason: str = Field(..., min_length=3)
    officerBadge: Optional[str] = None


class VerdictResponse(BaseModel):
    caseId: str
    hasData: bool
    accounts: list[AccountNodeData] = Field(default_factory=list)
    auditLogs: list[AuditLogEntry] = Field(default_factory=list)
