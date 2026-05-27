export type InitResponse = {
  type: 'init';
  postId: string;
  count: number;
  username: string;
};

export type IncrementResponse = {
  type: 'increment';
  postId: string;
  count: number;
};

export type DecrementResponse = {
  type: 'decrement';
  postId: string;
  count: number;
};

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export type ModActivity = {
  modId: string;
  approvals: number;
  removals: number;
  reportsHandled: number;
  commentsHandled: number;
  postsHandled: number;
  avgHandleMinutes: number;
};

export type AdvisorAction = {
  title: string;
  owner: string;
  rationale: string;
  expectedImpact: string;
  priority: 'High' | 'Medium' | 'Low';
};

export type AiAdvisor = {
  engine: 'local' | 'openai' | 'disabled';
  headline: string;
  summary: string;
  actions: AdvisorAction[];
  caveat: string;
  generatedAt: string;
};

export type ModlyticsConfig = {
  baselineBacklog: number;
  slaMinutes: number;
  forecastHours: number;
  queueGoalMinutes: number;
  maxSingleModShare: number;
  sensitivity: 'conservative' | 'balanced' | 'aggressive';
  aiMode: 'local' | 'openai' | 'off';
  focusArea: 'burnout' | 'speed' | 'fairness' | 'quality';
  communityContext: string;
};

export type DashboardSnapshot = {
  date: string;
  updatedAt: string;
  subredditName: string;
  risk: {
    volumePressure: number;
    imbalance: number;
    latencyPressure: number;
    totalRisk: number;
    level: RiskLevel;
  };
  backlog: number;
  avgItemAgeMinutes: number;
  teamSize: number;
  suggestedOwner: string;
  activity: ModActivity[];
  notes: string[];
  mode: 'live' | 'sample';
  forecast: {
    projectedRisk6h: number;
    riskReductionIfBalanced: number;
    balanceScore: number;
    clearanceMinutes: number;
    singleModLoadShare: number;
    overloadedMod: string;
  };
  trend: Array<{
    label: string;
    risk: number;
    backlog: number;
  }>;
  interventionPlan: Array<{
    title: string;
    owner: string;
    impact: string;
    confidence: number;
  }>;
  insight: string;
  advisor: AiAdvisor;
};

export type DashboardResponse = {
  type: 'dashboard';
  username: string;
  snapshot: DashboardSnapshot;
  config: ModlyticsConfig;
};

export type RefreshResponse = {
  type: 'refresh';
  snapshot: DashboardSnapshot;
  config: ModlyticsConfig;
};

export type ConfigResponse = {
  type: 'config';
  config: ModlyticsConfig;
};

export type AdvisorResponse = {
  type: 'advisor';
  advisor: AiAdvisor;
  snapshot: DashboardSnapshot;
  config: ModlyticsConfig;
};
