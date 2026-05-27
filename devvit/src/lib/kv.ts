import type { ModActivity, QueueSnapshot, RiskBreakdown } from "./types.js";

export const KVKeys = {
  settings: "settings",
  modActivity: (date: string, modId: string): string => `mod_activity:${date}:${modId}`,
  queueSnapshot: (hourKey: string): string => `queue_snapshot:${hourKey}`,
  riskState: (date: string): string => `risk_state:${date}`,
  dashboardState: (date: string): string => `dashboard_state:${date}`
} as const;

export type ModPulseSettings = {
  baselineBacklog: number;
  slaMinutes: number;
  highRiskThreshold: number;
  mediumRiskThreshold: number;
};

export const DEFAULT_SETTINGS: ModPulseSettings = {
  baselineBacklog: 25,
  slaMinutes: 30,
  highRiskThreshold: 70,
  mediumRiskThreshold: 40
};

export type KVLike = {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
};

export async function getSettings(kv: KVLike): Promise<ModPulseSettings> {
  const stored = await kv.get<ModPulseSettings>(KVKeys.settings);
  return { ...DEFAULT_SETTINGS, ...(stored ?? {}) };
}

export async function putQueueSnapshot(kv: KVLike, hourKey: string, snapshot: QueueSnapshot): Promise<void> {
  await kv.put(KVKeys.queueSnapshot(hourKey), snapshot);
}

export async function putModActivity(kv: KVLike, date: string, activity: ModActivity): Promise<void> {
  await kv.put(KVKeys.modActivity(date, activity.modId), activity);
}

export async function putRiskState(kv: KVLike, date: string, risk: RiskBreakdown): Promise<void> {
  await kv.put(KVKeys.riskState(date), risk);
}
