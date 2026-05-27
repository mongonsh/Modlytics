import './index.css';

import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { showForm, showToast } from '@devvit/web/client';
import type {
  AdvisorResponse,
  DashboardResponse,
  DashboardSnapshot,
  ModlyticsConfig,
  ModActivity,
  RefreshResponse,
} from '../shared/api';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; snapshot: DashboardSnapshot; username: string; config: ModlyticsConfig }
  | { status: 'error'; message: string };

const totalActions = (mod: ModActivity): number =>
  mod.approvals + mod.removals + mod.reportsHandled + mod.commentsHandled + mod.postsHandled;

const riskTone = (level: DashboardSnapshot['risk']['level']): string => {
  if (level === 'HIGH') return 'border-red-300 bg-red-50 text-red-900';
  if (level === 'MEDIUM') return 'border-amber-300 bg-amber-50 text-amber-900';
  return 'border-emerald-300 bg-emerald-50 text-emerald-900';
};

const fmt = (n: number): string => String(Math.round(n));

function Kpi({
  label,
  value,
  meta,
  tone = 'border-slate-200 bg-white text-slate-950',
}: {
  label: string;
  value: string;
  meta: string;
  tone?: string;
}) {
  return (
    <section className={`rounded-md border p-3 ${tone}`}>
      <div className="text-[11px] font-semibold uppercase tracking-normal text-slate-500">
        {label}
      </div>
      <div className="mt-1 text-3xl font-bold leading-8 tracking-normal">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{meta}</div>
    </section>
  );
}

function FactorBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="tabular-nums text-slate-500">{fmt(value)}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-sm bg-slate-100">
        <div
          className="h-full rounded-sm bg-blue-600"
          style={{ width: `${Math.max(2, Math.min(100, value))}%` }}
        />
      </div>
    </div>
  );
}

function MetricPanel({
  label,
  value,
  detail,
  tone = 'border-slate-200 bg-white',
}: {
  label: string;
  value: string;
  detail: string;
  tone?: string;
}) {
  return (
    <section className={`rounded-md border p-4 ${tone}`}>
      <div className="text-xs font-semibold uppercase tracking-normal text-slate-500">
        {label}
      </div>
      <div className="mt-2 text-2xl font-bold leading-7 tracking-normal text-slate-950">
        {value}
      </div>
      <div className="mt-1 text-sm text-slate-600">{detail}</div>
    </section>
  );
}

function ForecastTrend({ snapshot }: { snapshot: DashboardSnapshot }) {
  const maxRisk = Math.max(100, ...snapshot.trend.map((point) => point.risk));

  return (
    <section className="rounded-md border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-normal">Six-Hour Forecast</h2>
        <span className="text-xs text-slate-500">Risk / backlog</span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {snapshot.trend.map((point) => (
          <div key={point.label} className="rounded border border-slate-100 bg-slate-50 p-2">
            <div className="text-[11px] font-semibold text-slate-500">{point.label}</div>
            <div className="mt-2 flex h-16 items-end">
              <div
                className="w-full rounded-sm bg-blue-600"
                style={{ height: `${Math.max(8, (point.risk / maxRisk) * 64)}px` }}
              />
            </div>
            <div className="mt-2 text-sm font-bold text-slate-950">{point.risk}</div>
            <div className="text-[11px] text-slate-500">{point.backlog} queue</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function InterventionPlan({ snapshot }: { snapshot: DashboardSnapshot }) {
  return (
    <section className="rounded-md border border-slate-200 bg-white p-4">
      <h2 className="text-sm font-semibold tracking-normal">Intervention Plan</h2>
      <div className="mt-3 grid gap-2">
        {snapshot.interventionPlan.map((item) => (
          <div
            key={`${item.title}-${item.owner}`}
            className="grid grid-cols-[1fr_auto] gap-3 rounded border border-slate-100 bg-slate-50 p-3"
          >
            <div>
              <div className="text-sm font-semibold text-slate-950">{item.title}</div>
              <div className="mt-1 text-xs text-slate-600">
                Owner: <span className="font-semibold">{item.owner}</span>
              </div>
              <div className="mt-1 text-xs text-slate-500">{item.impact}</div>
            </div>
            <div className="text-right">
              <div className="text-lg font-bold text-slate-950">{item.confidence}%</div>
              <div className="text-[11px] uppercase text-slate-500">conf.</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function AiAdvisorPanel({ snapshot }: { snapshot: DashboardSnapshot }) {
  const advisor = snapshot.advisor;
  return (
    <section className="rounded-md border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold tracking-normal">AI Advisor</h2>
          <p className="mt-1 text-xs text-slate-500">
            Engine: {advisor.engine} · {new Date(advisor.generatedAt).toLocaleTimeString()}
          </p>
        </div>
        <span className="rounded-sm border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold uppercase text-slate-500">
          aggregate only
        </span>
      </div>
      <div className="rounded-md border border-blue-100 bg-blue-50 p-3">
        <div className="text-base font-bold text-blue-950">{advisor.headline}</div>
        <p className="mt-1 text-sm leading-5 text-blue-900">{advisor.summary}</p>
      </div>
      <div className="mt-3 grid gap-2">
        {advisor.actions.map((action) => (
          <div
            key={`${action.title}-${action.owner}`}
            className="rounded border border-slate-100 bg-slate-50 p-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-950">{action.title}</div>
                <div className="mt-1 text-xs text-slate-600">
                  Owner: <span className="font-semibold">{action.owner}</span>
                </div>
              </div>
              <span className="rounded-sm border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600">
                {action.priority}
              </span>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-600">{action.rationale}</p>
            <p className="mt-1 text-xs font-medium text-slate-700">{action.expectedImpact}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] leading-4 text-slate-500">{advisor.caveat}</p>
    </section>
  );
}

function TeamTable({ activity }: { activity: ModActivity[] }) {
  if (!activity.length) {
    return (
      <div className="rounded-md border border-slate-200 bg-white p-4 text-sm text-slate-600">
        No moderator activity was available for the selected window.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
      <table className="w-full border-collapse text-left text-xs">
        <thead className="bg-slate-50 text-slate-500">
          <tr>
            <th className="px-3 py-2 font-semibold">Moderator</th>
            <th className="px-3 py-2 font-semibold">Total</th>
            <th className="px-3 py-2 font-semibold">Approvals</th>
            <th className="px-3 py-2 font-semibold">Removals</th>
            <th className="px-3 py-2 font-semibold">Reports</th>
            <th className="px-3 py-2 font-semibold">Avg min</th>
          </tr>
        </thead>
        <tbody>
          {activity.slice(0, 8).map((mod) => (
            <tr key={mod.modId} className="border-t border-slate-100">
              <td className="max-w-[120px] truncate px-3 py-2 font-medium text-slate-900">
                {mod.modId}
              </td>
              <td className="px-3 py-2 tabular-nums text-slate-700">{totalActions(mod)}</td>
              <td className="px-3 py-2 tabular-nums text-slate-700">{mod.approvals}</td>
              <td className="px-3 py-2 tabular-nums text-slate-700">{mod.removals}</td>
              <td className="px-3 py-2 tabular-nums text-slate-700">{mod.reportsHandled}</td>
              <td className="px-3 py-2 tabular-nums text-slate-700">{mod.avgHandleMinutes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Dashboard({
  snapshot,
  username,
  config,
  refreshing,
  onRefresh,
  onSample,
  onConfigure,
  onAskAi,
}: {
  snapshot: DashboardSnapshot;
  username: string;
  config: ModlyticsConfig;
  refreshing: boolean;
  onRefresh: () => Promise<void>;
  onSample: () => Promise<void>;
  onConfigure: () => Promise<void>;
  onAskAi: () => Promise<void>;
}) {
  const updated = useMemo(
    () => new Date(snapshot.updatedAt).toLocaleString(),
    [snapshot.updatedAt]
  );

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 p-4">
        <header className="sticky top-0 z-10 flex flex-col justify-between gap-3 border-b border-slate-200 bg-slate-50/95 pb-3 pt-1 backdrop-blur sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-normal">Modlytics</h1>
              <span className="rounded-sm border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-500">
                {snapshot.mode}
              </span>
            </div>
            <p className="text-sm text-slate-500">
              r/{snapshot.subredditName} · {username} · {updated}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
              onClick={() => void onConfigure()}
              disabled={refreshing}
            >
              Configure
            </button>
            <button
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
              onClick={() => void onAskAi()}
              disabled={refreshing}
            >
              Ask AI
            </button>
            <button
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
              onClick={() => void onRefresh()}
              disabled={refreshing}
            >
              {refreshing ? 'Refreshing' : 'Refresh live'}
            </button>
            <button
              className="rounded-md border border-blue-700 bg-blue-700 px-3 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
              onClick={() => void onSample()}
              disabled={refreshing}
            >
              Sample load
            </button>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi
            label="Burnout Risk"
            value={fmt(snapshot.risk.totalRisk)}
            meta={snapshot.risk.level}
            tone={riskTone(snapshot.risk.level)}
          />
          <Kpi label="Backlog" value={fmt(snapshot.backlog)} meta="Open queue items" />
          <Kpi
            label="Queue Age"
            value={`${fmt(snapshot.avgItemAgeMinutes)}m`}
            meta="Average item age"
          />
          <Kpi label="Team Size" value={fmt(snapshot.teamSize)} meta="Moderators sampled" />
        </section>

        <section className="grid gap-3 lg:grid-cols-3">
          <MetricPanel
            label="Projected Risk"
            value={fmt(snapshot.forecast.projectedRisk6h)}
            detail="Expected risk in six hours if the queue continues at the current pace."
            tone="border-amber-200 bg-amber-50"
          />
          <MetricPanel
            label="Balance Score"
            value={`${fmt(snapshot.forecast.balanceScore)}/100`}
            detail={`${fmt(snapshot.forecast.singleModLoadShare)}% of recent work is concentrated on ${snapshot.forecast.overloadedMod}.`}
          />
          <MetricPanel
            label="Intervention Impact"
            value={`${fmt(snapshot.forecast.riskReductionIfBalanced)} pts`}
            detail={`Estimated clearance time: ${Math.max(1, Math.round(snapshot.forecast.clearanceMinutes))} minutes.`}
            tone="border-emerald-200 bg-emerald-50"
          />
        </section>

        <section className="rounded-md border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold uppercase tracking-normal text-slate-500">
            Executive Signal
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-800">{snapshot.insight}</p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-500 lg:grid-cols-4">
            <span>SLA {config.slaMinutes}m</span>
            <span>Baseline {config.baselineBacklog}</span>
            <span>Share cap {config.maxSingleModShare}%</span>
            <span>Focus {config.focusArea}</span>
          </div>
        </section>

        <section className="grid gap-3 lg:grid-cols-[1.8fr_1fr]">
          <div className="rounded-md border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-normal">Team Load Matrix</h2>
              <span className="text-xs text-slate-500">24h window</span>
            </div>
            <TeamTable activity={snapshot.activity} />
          </div>

          <aside className="flex flex-col gap-3">
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-semibold tracking-normal">Risk Factors</h2>
              <div className="mt-3 grid gap-3">
                <FactorBar label="Volume pressure" value={snapshot.risk.volumePressure} />
                <FactorBar label="Workload imbalance" value={snapshot.risk.imbalance} />
                <FactorBar label="Latency pressure" value={snapshot.risk.latencyPressure} />
              </div>
            </section>

            <section className="rounded-md border border-blue-200 bg-blue-50 p-4">
              <div className="text-xs font-semibold uppercase tracking-normal text-blue-700">
                Recommendation
              </div>
              <div className="mt-2 text-lg font-bold text-blue-950">
                {snapshot.suggestedOwner}
              </div>
              <p className="mt-1 text-sm text-blue-900">
                Suggested owner for the next moderation block based on current team load.
              </p>
            </section>

            <ForecastTrend snapshot={snapshot} />

            <section className="rounded-md border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-semibold tracking-normal">Operational Notes</h2>
              <div className="mt-2 grid gap-2 text-xs text-slate-600">
                {snapshot.notes.length ? (
                  snapshot.notes.map((note) => (
                    <div key={note} className="rounded border border-slate-100 bg-slate-50 p-2">
                      {note}
                    </div>
                  ))
                ) : (
                  <div className="rounded border border-emerald-100 bg-emerald-50 p-2 text-emerald-800">
                    Live signals loaded successfully.
                  </div>
                )}
              </div>
            </section>
          </aside>
        </section>

        <InterventionPlan snapshot={snapshot} />
        <AiAdvisorPanel snapshot={snapshot} />
      </div>
    </main>
  );
}

export const App = () => {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    const res = await fetch('/api/init');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: DashboardResponse = await res.json();
    setState({
      status: 'ready',
      snapshot: data.snapshot,
      username: data.username,
      config: data.config,
    });
  };

  useEffect(() => {
    // The dashboard is external Reddit state; this effect performs the initial sync.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch((error) => {
      setState({
        status: 'error',
        message: error instanceof Error ? error.message : 'Failed to load dashboard',
      });
    });
  }, []);

  const refresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/refresh', { method: 'POST' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: RefreshResponse = await res.json();
      setState((prev) => ({
        status: 'ready',
        snapshot: data.snapshot,
        username: prev.status === 'ready' ? prev.username : 'moderator',
        config: data.config,
      }));
    } finally {
      setRefreshing(false);
    }
  };

  const sample = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/sample-scenario', { method: 'POST' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: RefreshResponse = await res.json();
      setState((prev) => ({
        status: 'ready',
        snapshot: data.snapshot,
        username: prev.status === 'ready' ? prev.username : 'moderator',
        config: data.config,
      }));
    } finally {
      setRefreshing(false);
    }
  };

  const configure = async () => {
    if (state.status !== 'ready') return;
    const result = await showForm({
      title: 'Configure Modlytics',
      description: 'Tune risk thresholds, forecast behavior, and advisor mode for this subreddit.',
      acceptLabel: 'Save',
      fields: [
        {
          type: 'number',
          name: 'baselineBacklog',
          label: 'Baseline backlog',
          defaultValue: state.config.baselineBacklog,
          helpText: 'Typical number of open queue items before pressure becomes meaningful.',
        },
        {
          type: 'number',
          name: 'slaMinutes',
          label: 'Response SLA minutes',
          defaultValue: state.config.slaMinutes,
          helpText: 'Target response time for queue handling.',
        },
        {
          type: 'number',
          name: 'forecastHours',
          label: 'Forecast horizon hours',
          defaultValue: state.config.forecastHours,
          helpText: 'How far ahead Modlytics should project risk.',
        },
        {
          type: 'number',
          name: 'queueGoalMinutes',
          label: 'Queue age goal minutes',
          defaultValue: state.config.queueGoalMinutes,
        },
        {
          type: 'number',
          name: 'maxSingleModShare',
          label: 'Max single-mod workload share',
          defaultValue: state.config.maxSingleModShare,
          helpText: 'Flag overload when one moderator carries more than this percent.',
        },
        {
          type: 'select',
          name: 'sensitivity',
          label: 'Risk sensitivity',
          defaultValue: [state.config.sensitivity],
          options: [
            { label: 'Conservative', value: 'conservative' },
            { label: 'Balanced', value: 'balanced' },
            { label: 'Aggressive', value: 'aggressive' },
          ],
        },
        {
          type: 'select',
          name: 'aiMode',
          label: 'Advisor mode',
          defaultValue: [state.config.aiMode],
          options: [
            { label: 'Local AI-style advisor', value: 'local' },
            { label: 'OpenAI advisor', value: 'openai' },
            { label: 'Off', value: 'off' },
          ],
        },
        {
          type: 'select',
          name: 'focusArea',
          label: 'Recommendation focus',
          defaultValue: [state.config.focusArea],
          options: [
            { label: 'Burnout prevention', value: 'burnout' },
            { label: 'Queue speed', value: 'speed' },
            { label: 'Workload fairness', value: 'fairness' },
            { label: 'Review quality', value: 'quality' },
          ],
        },
        {
          type: 'paragraph',
          name: 'communityContext',
          label: 'Community context',
          defaultValue: state.config.communityContext,
          helpText: 'Describe subreddit norms, sensitive topics, or moderation priorities.',
        },
      ],
    });

    if (result.action !== 'SUBMITTED') return;
    setRefreshing(true);
    try {
      const values = result.values;
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...values,
          sensitivity: values.sensitivity?.[0],
          aiMode: values.aiMode?.[0],
          focusArea: values.focusArea?.[0],
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: DashboardResponse = await res.json();
      setState({
        status: 'ready',
        snapshot: data.snapshot,
        username: data.username,
        config: data.config,
      });
      showToast('Modlytics configuration saved.');
    } finally {
      setRefreshing(false);
    }
  };

  const askAi = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/advisor', { method: 'POST' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: AdvisorResponse = await res.json();
      setState((prev) => ({
        status: 'ready',
        snapshot: data.snapshot,
        username: prev.status === 'ready' ? prev.username : 'moderator',
        config: data.config,
      }));
      showToast(`Advisor updated using ${data.advisor.engine}.`);
    } finally {
      setRefreshing(false);
    }
  };

  if (state.status === 'loading') {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 text-sm text-slate-600">
        Loading Modlytics
      </main>
    );
  }

  if (state.status === 'error') {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-4">
        <section className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          {state.message}
        </section>
      </main>
    );
  }

  return (
    <Dashboard
      snapshot={state.snapshot}
      username={state.username}
      config={state.config}
      refreshing={refreshing}
      onRefresh={refresh}
      onSample={sample}
      onConfigure={configure}
      onAskAi={askAi}
    />
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
