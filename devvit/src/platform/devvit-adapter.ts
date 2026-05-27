import type { ModActivity, QueueSnapshot } from "../lib/types.js";

export type DataProvider = {
  fetchLiveQueueMetrics(): Promise<QueueSnapshot>;
  fetchModActivity24h(): Promise<ModActivity[]>;
};

type DevvitContext = any;

// Replace internals with real queue/mod-action data calls available in your Devvit runtime.
export function createDevvitDataProvider(ctx: DevvitContext): DataProvider {
  return {
    async fetchLiveQueueMetrics() {
      const now = Date.now();
      try {
        // Best-effort probing for modqueue surfaces across SDK variants.
        const queue =
          (ctx.reddit && ctx.subredditName && ctx.reddit.getModQueue && await ctx.reddit.getModQueue({ subredditName: ctx.subredditName, limit: 100 })) ||
          (ctx.reddit && ctx.subredditName && ctx.reddit.getModqueue && await ctx.reddit.getModqueue({ subredditName: ctx.subredditName, limit: 100 })) ||
          [];
        const items = Array.isArray(queue) ? queue : [];
        if (!items.length) {
          return { timestamp: now, backlogCount: 0, avgItemAgeMinutes: 0 };
        }
        const ages = items.map((item: any) => {
          const created =
            item?.createdAt ||
            item?.created ||
            item?.createdUtc ||
            item?.created_utc;
          if (!created) return 0;
          const createdMs = typeof created === "number" ? (created > 1e12 ? created : created * 1000) : Date.parse(String(created));
          if (!Number.isFinite(createdMs)) return 0;
          return Math.max(0, (now - createdMs) / 60000);
        });
        const avgAge = ages.reduce((a: number, b: number) => a + b, 0) / Math.max(1, ages.length);
        return {
          timestamp: now,
          backlogCount: items.length,
          avgItemAgeMinutes: Math.round(avgAge)
        };
      } catch {
        // Keep jobs resilient even if one API surface is unavailable.
      }
      return {
        timestamp: now,
        backlogCount: 0,
        avgItemAgeMinutes: 0
      };
    },
    async fetchModActivity24h() {
      const mods = (ctx.reddit && ctx.subredditName && ctx.reddit.getModerators)
        ? await ctx.reddit.getModerators({ subredditName: ctx.subredditName, limit: 100 })
        : [];
      return mods.map((m: any) => ({
        modId: m.id ?? m.name ?? "unknown_mod",
        approvals: 0,
        removals: 0,
        reportsHandled: 0,
        commentsHandled: 0,
        postsHandled: 0,
        avgHandleMinutes: 0
      }));
    }
  };
}
