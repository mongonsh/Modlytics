import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createPost } from '../core/post';
import { refreshDashboard } from '../lib/modlytics';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    await refreshDashboard();
    const post = await createPost();

    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create post',
      },
      400
    );
  }
});

menu.post('/refresh-now', async (c) => {
  try {
    const snapshot = await refreshDashboard();
    return c.json<UiResponse>(
      {
        showToast: `Modlytics refreshed. Risk ${Math.round(snapshot.risk.totalRisk)} (${snapshot.risk.level}).`,
      },
      200
    );
  } catch (error) {
    console.error(`Error refreshing Modlytics: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to refresh Modlytics',
      },
      400
    );
  }
});
