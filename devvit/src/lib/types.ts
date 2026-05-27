export type ModId = string;

export type ModActivity = {
  modId: ModId;
  approvals: number;
  removals: number;
  reportsHandled: number;
  commentsHandled: number;
  postsHandled: number;
  avgHandleMinutes: number;
};

export type QueueSnapshot = {
  timestamp: number;
  backlogCount: number;
  avgItemAgeMinutes: number;
};

export type RiskInputs = {
  activities24h: ModActivity[];
  snapshots24h: QueueSnapshot[];
  baselineBacklog?: number;
  slaMinutes?: number;
};

export type RiskBreakdown = {
  volumePressure: number;
  imbalance: number;
  latencyPressure: number;
  totalRisk: number;
  level: "LOW" | "MEDIUM" | "HIGH";
};
