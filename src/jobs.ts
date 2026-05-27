import { computeBurnoutRisk } from "./lib/risk.js";
import { getSettings, putModActivity, putQueueSnapshot, putRiskState, type KVLike } from "./lib/kv.js";
import type { ModActivity, QueueSnapshot } from "./lib/types.js";
import type { DataProvider } from "./platform/devvit-adapter.js";

type JobContext = {
  kv: KVLike;
  now: Date;
  data: DataProvider;
};

function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function hourKey(d: Date): string {
  return d.toISOString().slice(0, 13);
}

export async function runHourlySnapshotJob(ctx: JobContext): Promise<void> {
  const snapshot = await ctx.data.fetchLiveQueueMetrics();
  await putQueueSnapshot(ctx.kv, hourKey(ctx.now), snapshot);
}

export async function runDailyAggregateJob(ctx: JobContext): Promise<void> {
  const activities = await ctx.data.fetchModActivity24h();
  const day = dateKey(ctx.now);
  for (const activity of activities) {
    await putModActivity(ctx.kv, day, activity);
  }
}

export async function runDailyRiskJob(ctx: JobContext): Promise<void> {
  const settings = await getSettings(ctx.kv);
  const activities24h = await ctx.data.fetchModActivity24h();
  const snapshots24h = [await ctx.data.fetchLiveQueueMetrics()];
  const risk = computeBurnoutRisk({
    activities24h,
    snapshots24h,
    baselineBacklog: settings.baselineBacklog,
    slaMinutes: settings.slaMinutes
  });
  await putRiskState(ctx.kv, dateKey(ctx.now), risk);
}

export async function runWeeklySummaryJob(_ctx: JobContext): Promise<void> {
  // TODO: build a modmail or pinned post payload with weekly summary metrics.
}
