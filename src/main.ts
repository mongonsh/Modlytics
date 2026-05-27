import { runDailyAggregateJob, runDailyRiskJob, runHourlySnapshotJob, runWeeklySummaryJob } from "./jobs.js";
import { mockDataProvider } from "./platform/devvit-adapter.js";
import type { KVLike } from "./lib/kv.js";

class InMemoryKV implements KVLike {
  private readonly store = new Map<string, unknown>();

  async get<T>(key: string): Promise<T | undefined> {
    return this.store.get(key) as T | undefined;
  }

  async put<T>(key: string, value: T): Promise<void> {
    this.store.set(key, value);
  }
}

export async function runLocalSimulation(): Promise<void> {
  const kv = new InMemoryKV();
  const now = new Date();
  const ctx = { kv, now, data: mockDataProvider };
  await runHourlySnapshotJob(ctx);
  await runDailyAggregateJob(ctx);
  await runDailyRiskJob(ctx);
  await runWeeklySummaryJob(ctx);
}

/*
Devvit integration map:
1) Replace InMemoryKV with context.redis implementation adapter.
2) Replace mockDataProvider with a provider using Reddit/Devvit APIs.
3) Register jobs:
   - hourly snapshot cron -> runHourlySnapshotJob
   - daily aggregate cron -> runDailyAggregateJob
   - daily risk cron -> runDailyRiskJob
   - weekly summary cron -> runWeeklySummaryJob
4) In your mod UI route, read stored risk + activity keys and render dashboard blocks.
*/
