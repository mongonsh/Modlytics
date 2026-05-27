import { Hono } from 'hono';
import { reddit } from '@devvit/web/server';
import type {
  AdvisorResponse,
  ConfigResponse,
  DashboardResponse,
  ModlyticsConfig,
  RefreshResponse,
} from '../../shared/api';
import {
  getConfig,
  getDashboard,
  loadSampleScenario,
  runAdvisor,
  refreshDashboard,
  saveConfig,
} from '../lib/modlytics';

type ErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();

api.get('/init', async (c) => {
  try {
    const [snapshot, username, config] = await Promise.all([
      getDashboard(),
      reddit.getCurrentUsername(),
      getConfig(),
    ]);

    return c.json<DashboardResponse>({
      type: 'dashboard',
      snapshot,
      username: username ?? 'anonymous',
      config,
    });
  } catch (error) {
    console.error('API Init Error:', error);
    let errorMessage = 'Unknown error during initialization';
    if (error instanceof Error) {
      errorMessage = `Initialization failed: ${error.message}`;
    }
    return c.json<ErrorResponse>(
      { status: 'error', message: errorMessage },
      400
    );
  }
});

api.post('/refresh', async (c) => {
  try {
    const [snapshot, config] = await Promise.all([refreshDashboard(), getConfig()]);
    return c.json<RefreshResponse>({
      type: 'refresh',
      snapshot,
      config,
    });
  } catch (error) {
    console.error('API Refresh Error:', error);
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: error instanceof Error ? error.message : 'Refresh failed',
      },
      400
    );
  }
});

api.post('/sample-scenario', async (c) => {
  try {
    const [snapshot, config] = await Promise.all([loadSampleScenario(), getConfig()]);
    return c.json<RefreshResponse>({
      type: 'refresh',
      snapshot,
      config,
    });
  } catch (error) {
    console.error('API Sample Scenario Error:', error);
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: error instanceof Error ? error.message : 'Sample scenario failed',
      },
      400
    );
  }
});

api.get('/config', async (c) => {
  const config = await getConfig();
  return c.json<ConfigResponse>({
    type: 'config',
    config,
  });
});

api.post('/config', async (c) => {
  try {
    const input = await c.req.json<Partial<ModlyticsConfig>>();
    const config = await saveConfig(input);
    const snapshot = await refreshDashboard();
    return c.json<DashboardResponse>({
      type: 'dashboard',
      snapshot,
      config,
      username: (await reddit.getCurrentUsername()) ?? 'anonymous',
    });
  } catch (error) {
    console.error('API Config Error:', error);
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: error instanceof Error ? error.message : 'Configuration failed',
      },
      400
    );
  }
});

api.post('/advisor', async (c) => {
  try {
    const [snapshot, config] = await Promise.all([runAdvisor(), getConfig()]);
    return c.json<AdvisorResponse>({
      type: 'advisor',
      advisor: snapshot.advisor,
      snapshot,
      config,
    });
  } catch (error) {
    console.error('API Advisor Error:', error);
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: error instanceof Error ? error.message : 'Advisor failed',
      },
      400
    );
  }
});
