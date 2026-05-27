import type { ModActivity, QueueSnapshot } from "../lib/types.js";

export type DataProvider = {
  fetchLiveQueueMetrics(): Promise<QueueSnapshot>;
  fetchModActivity24h(): Promise<ModActivity[]>;
};

// Replace this with real Devvit API data collection.
export const mockDataProvider: DataProvider = {
  async fetchLiveQueueMetrics() {
    return {
      timestamp: Date.now(),
      backlogCount: 18,
      avgItemAgeMinutes: 42
    };
  },
  async fetchModActivity24h() {
    return [
      { modId: "mod_alex", approvals: 12, removals: 9, reportsHandled: 18, commentsHandled: 7, postsHandled: 3, avgHandleMinutes: 24 },
      { modId: "mod_rin", approvals: 5, removals: 3, reportsHandled: 7, commentsHandled: 2, postsHandled: 1, avgHandleMinutes: 31 },
      { modId: "mod_sam", approvals: 3, removals: 2, reportsHandled: 4, commentsHandled: 1, postsHandled: 0, avgHandleMinutes: 36 }
    ];
  }
};
