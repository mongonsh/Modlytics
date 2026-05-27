import { Devvit } from "@devvit/public-api";
import { runDailyAggregateJob, runDailyRiskJob, runHourlySnapshotJob, runWeeklySummaryJob } from "./jobs.js";
import { createDevvitDataProvider } from "./platform/devvit-adapter.js";
import { KVKeys, type KVLike } from "./lib/kv.js";

Devvit.configure({
  redditAPI: true,
  redis: true
});

Devvit.addSettings([
  { type: "number", name: "baselineBacklog", label: "Baseline Backlog", defaultValue: 25 },
  { type: "number", name: "slaMinutes", label: "Response SLA (minutes)", defaultValue: 30 },
  { type: "number", name: "highRiskThreshold", label: "High Risk Threshold", defaultValue: 70 },
  { type: "number", name: "mediumRiskThreshold", label: "Medium Risk Threshold", defaultValue: 40 }
]);

function kvFromContext(context: any): KVLike {
  return {
    get: async (key) => context.redis.get(key),
    put: async (key, value) => {
      await context.redis.set(key, JSON.stringify(value));
    }
  };
}

async function runJob(context: any, fn: (ctx: { kv: KVLike; now: Date; data: ReturnType<typeof createDevvitDataProvider> }) => Promise<void>) {
  const kv = kvFromContext(context);
  const data = createDevvitDataProvider(context);
  await fn({ kv, now: new Date(), data });
}

function buildDashboardSummary(dashboard: any, risk: any): string {
  if (dashboard) {
    return [
      "ModPulse Snapshot",
      `Risk: ${Math.round(dashboard.risk.totalRisk)} (${dashboard.risk.level})`,
      `Backlog: ${dashboard.backlog}`,
      `Queue Age: ${dashboard.avgItemAgeMinutes}m`,
      `Team Size: ${dashboard.teamSize}`,
      `Suggested Next Owner: ${dashboard.suggestedOwner}`
    ].join(" | ");
  }
  if (risk) return `ModPulse Snapshot | Risk: ${Math.round(risk.totalRisk)} (${risk.level})`;
  return "No risk snapshot yet. Run ModPulse Now first.";
}

Devvit.addSchedulerJob({ name: "modpulse_hourly_snapshot", onRun: async (_e, c) => runJob(c, runHourlySnapshotJob) });
Devvit.addSchedulerJob({ name: "modpulse_daily_aggregate", onRun: async (_e, c) => runJob(c, runDailyAggregateJob) });
Devvit.addSchedulerJob({ name: "modpulse_daily_risk", onRun: async (_e, c) => runJob(c, runDailyRiskJob) });
Devvit.addSchedulerJob({
  name: "modpulse_weekly_summary",
  onRun: async (_e, c) => {
    await runJob(c, runWeeklySummaryJob);
    const day = new Date().toISOString().slice(0, 10);
    const raw = await c.redis.get(`weekly_summary:${day}`);
    const summary = raw ? JSON.parse(raw) : undefined;
    const preview = summary?.message
      ? summary.message
      : `Risk ${summary?.riskScore ?? "n/a"} (${summary?.riskLevel ?? "n/a"}) | Backlog ${summary?.backlog ?? "n/a"} | Age ${summary?.avgItemAgeMinutes ?? "n/a"}m | Team ${summary?.teamSize ?? "n/a"} | Next ${summary?.suggestedOwner ?? "n/a"}`;
    await c.reddit.submitPost({
      title: `ModPulse Weekly Summary ${day}`,
      subredditName: c.subredditName ?? "",
      preview
    });
  }
});

Devvit.addMenuItem({
  label: "Run ModPulse Now",
  location: "subreddit",
  forUserType: "moderator",
  onPress: async (_event, context) => {
    await runJob(context, runHourlySnapshotJob);
    await runJob(context, runDailyAggregateJob);
    await runJob(context, runDailyRiskJob);
    context.ui.showToast({ text: "ModPulse refresh complete." });
  }
});

Devvit.addMenuItem({
  label: "ModPulse Dashboard",
  location: "subreddit",
  forUserType: "moderator",
  onPress: async (_event, context) => {
    const day = new Date().toISOString().slice(0, 10);
    const riskRaw = await context.redis.get(KVKeys.riskState(day));
    const dashboardRaw = await context.redis.get(KVKeys.dashboardState(day));
    const risk = riskRaw ? JSON.parse(riskRaw) : undefined;
    const dashboard = dashboardRaw ? JSON.parse(dashboardRaw) : undefined;
    const summary = buildDashboardSummary(dashboard, risk);
    context.ui.showToast({ text: summary });

    await context.reddit.submitPost({
      title: `ModPulse Snapshot ${day}`,
      subredditName: context.subredditName ?? "",
      preview: summary
    });
  }
});

export default Devvit;
