export type RiskLevel = 'HIGH' | 'MEDIUM' | 'LOW';
export type AccountRole = 'VICTIM' | 'SUSPECT_MULE' | 'INNOCENT_MERCHANT' | 'EXIT_NODE';
export type RecommendedAction = 'FULL_ACCOUNT_RESTRICTION' | 'MICRO_LIEN_ONLY' | 'NO_ACTION';
export type PaymentChannel = 'UPI' | 'IMPS' | 'NEFT' | 'RTGS' | 'ATM' | 'OTHER';

export interface OfficerProfile {
  name: string;
  badgeId: string;
  station: string;
  loggedInAt: string;
}

export interface OfficerLoginResponse {
  accessToken: string;
  tokenType: string;
  officer: OfficerProfile;
}

export interface FileHashRecord {
  fileName: string;
  fileType: 'PDF' | 'CSV' | 'XLSX';
  bankDetected: string;
  transactionCount: number;
  sha256: string;
  uploadedAt: string;
}

export interface Transaction {
  id: string;
  date: string;
  time: string;
  timestampMs: number;
  refId: string;
  channel: PaymentChannel;
  rawNarration: string;
  debit: number;
  credit: number;
  balance: number;
  senderAccount: string;
  senderName: string;
  receiverAccount: string;
  receiverName: string;
  isTainted: boolean;
  taintedAmount: number;
  hopDeltaMinutes: number | null;
  sourceFile: string;
}

export interface AccountNodeData {
  accountId: string;
  holderName: string;
  businessCategory: string;
  bankName: string;
  role: AccountRole;
  layer: number;
  totalInflow: number;
  totalOutflow: number;
  currentBalance: number;
  taintedAmountReceived: number;
  riskScore: number;
  riskLevel: RiskLevel;
  explainableReasons: string[];
  recommendedAction: RecommendedAction;
  linkedUtrs: string[];
}

export interface FlowEdgeData {
  id: string;
  source: string;
  target: string;
  amount: number;
  refId: string;
  channel: PaymentChannel;
  timeDeltaMinutes: number;
  isTainted: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  officerBadge: string;
  accountId: string;
  previousAction: RecommendedAction;
  newAction: RecommendedAction;
  reason: string;
}

export interface CaseSummary {
  caseId: string;
  complainantName: string;
  victimAccountId: string;
  reportedLoss: number;
  createdAt: string;
  fileCount: number;
  transactionCount: number;
}

export interface CaseRecord {
  caseId: string;
  complainantName: string;
  victimAccountId: string;
  reportedLoss: number;
  createdAt: string;
  fileHashes: FileHashRecord[];
  transactions: Transaction[];
  accounts: AccountNodeData[];
  edges: FlowEdgeData[];
  auditLogs: AuditLogEntry[];
}

export interface CaseOverviewResponse {
  caseId: string;
  hasData: boolean;
  totalDisputedAmount: number | null;
  linkedAccountsCount: number;
  maxLayeringDepth: number;
  overallTrailVelocityMinutes: number | null;
  channelDistribution: Array<{ channel: PaymentChannel; count: number; amount: number }>;
  fileHashes: FileHashRecord[];
}

export interface TransactionAnatomyResponse {
  transaction: Transaction;
  rawNarration: string;
  senderAccount: string;
  senderName: string;
  receiverAccount: string;
  receiverName: string;
  channel: PaymentChannel;
  refId: string;
  hopDeltaMinutes: number | null;
  taintedAmount: number;
}

export interface CaseAnalyticsResponse {
  caseId: string;
  hasData: boolean;
  fundSplitStats: Array<{
    accountId: string;
    holderName: string;
    bankName: string;
    layer: number;
    taintedAmountReceived: number;
    sharePercent: number;
  }>;
  hopVelocityStats: Array<{
    layer: number;
    avgDeltaMinutes: number;
    minDeltaMinutes: number;
    maxDeltaMinutes: number;
    hopCount: number;
  }>;
  taintedVsCleanStats: Array<{
    accountId: string;
    holderName: string;
    taintedAmount: number;
    cleanBalance: number;
    currentBalance: number;
  }>;
}

export interface NetworkGraphResponse {
  caseId: string;
  hasData: boolean;
  taintedOnly: boolean;
  nodes: Array<{ id: string; type: string; position: { x: number; y: number }; data: AccountNodeData }>;
  edges: Array<{ id: string; source: string; target: string; type: string; animated: boolean; label: string; data: FlowEdgeData }>;
  accounts: AccountNodeData[];
  rawEdges: FlowEdgeData[];
}

export interface EvidenceBasisResponse {
  caseId: string;
  accountId: string;
  holderName: string;
  role: AccountRole;
  riskScore: number;
  riskLevel: RiskLevel;
  recommendedAction: RecommendedAction;
  linkedUtrs: string[];
  explainableReasons: string[];
  matchingTransactions: Transaction[];
  sourceFileHashes: FileHashRecord[];
}

export interface VerdictResponse {
  caseId: string;
  hasData: boolean;
  accounts: AccountNodeData[];
  auditLogs: AuditLogEntry[];
}

export type OfficerCredentials = Pick<OfficerProfile, 'name' | 'badgeId' | 'station'>;
export type NewCase = Pick<CaseSummary, 'caseId' | 'complainantName' | 'victimAccountId' | 'reportedLoss'>;

export interface TransactionFilters {
  channel?: PaymentChannel;
  taintedOnly?: boolean;
  accountId?: string;
  search?: string;
}

export interface ActionOverride {
  newAction: RecommendedAction;
  reason: string;
  officerBadge: string;
}
