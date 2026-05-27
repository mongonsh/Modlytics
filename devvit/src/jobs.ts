import { computeBurnoutRisk } from "./lib/risk.js";
import { KVKeys, getSettings, putModActivity, putQueueSnapshot, putRiskState, type KVLike } from "./lib/kv.js";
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

function suggestNextOwner(activities24h: ModActivity[]): string {
  if (!activities24h.length) return "n/a";
  const totalByMod = activities24h.map((m) => ({
    modId: m.modId,
    total: m.approvals + m.removals + m.reportsHandled + m.commentsHandled + m.postsHandled
  }));
  totalByMod.sort((a, b) => a.total - b.total);
  return totalByMod[0].modId;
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
  await ctx.kv.put(KVKeys.dashboardState(dateKey(ctx.now)), {
    date: dateKey(ctx.now),
    risk,
    backlog: snapshots24h[0]?.backlogCount ?? 0,
    avgItemAgeMinutes: snapshots24h[0]?.avgItemAgeMinutes ?? 0,
    teamSize: activities24h.length,
    suggestedOwner: suggestNextOwner(activities24h)
  });
}

export async function runWeeklySummaryJob(_ctx: JobContext): Promise<void> {
  const date = dateKey(_ctx.now);
  const raw = await _ctx.kv.get<string>(KVKeys.dashboardState(date));
  const dashboard = raw ? JSON.parse(raw) : undefined;
  const summary = dashboard
    ? {
        date,
        riskScore: Math.round(dashboard.risk.totalRisk),
        riskLevel: dashboard.risk.level,
        backlog: dashboard.backlog,
        avgItemAgeMinutes: dashboard.avgItemAgeMinutes,
        teamSize: dashboard.teamSize,
        suggestedOwner: dashboard.suggestedOwner
      }
    : {
        date,
        message: "No dashboard state available for weekly summary."
      };
  await _ctx.kv.put(`weekly_summary:${date}`, summary);
}
