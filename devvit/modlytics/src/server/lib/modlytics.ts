import { context, reddit, redis, settings } from '@devvit/web/server';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export type ModActivity = {
  modId: string;
  approvals: number;
  removals: number;
  reportsHandled: number;
  commentsHandled: number;
  postsHandled: number;
  avgHandleMinutes: number;
};

export type AdvisorAction = {
  title: string;
  owner: string;
  rationale: string;
  expectedImpact: string;
  priority: 'High' | 'Medium' | 'Low';
};

export type AiAdvisor = {
  engine: 'local' | 'openai' | 'disabled';
  headline: string;
  summary: string;
  actions: AdvisorAction[];
  caveat: string;
  generatedAt: string;
};

export type ModlyticsConfig = {
  baselineBacklog: number;
  slaMinutes: number;
  forecastHours: number;
  queueGoalMinutes: number;
  maxSingleModShare: number;
  sensitivity: 'conservative' | 'balanced' | 'aggressive';
  aiMode: 'local' | 'openai' | 'off';
  focusArea: 'burnout' | 'speed' | 'fairness' | 'quality';
  communityContext: string;
};

export type DashboardSnapshot = {
  date: string;
  updatedAt: string;
  subredditName: string;
  risk: {
    volumePressure: number;
    imbalance: number;
    latencyPressure: number;
    totalRisk: number;
    level: RiskLevel;
  };
  backlog: number;
  avgItemAgeMinutes: number;
  teamSize: number;
  suggestedOwner: string;
  activity: ModActivity[];
  notes: string[];
  mode: 'live' | 'sample';
  forecast: {
    projectedRisk6h: number;
    riskReductionIfBalanced: number;
    balanceScore: number;
    clearanceMinutes: number;
    singleModLoadShare: number;
    overloadedMod: string;
  };
  trend: Array<{
    label: string;
    risk: number;
    backlog: number;
  }>;
  interventionPlan: Array<{
    title: string;
    owner: string;
    impact: string;
    confidence: number;
  }>;
  insight: string;
  advisor: AiAdvisor;
};

type QueueCapableSubreddit = {
  getModQueue(options: {
    type: 'all';
    limit: number;
    pageSize: number;
  }): unknown;
};

type ModLike = {
  username?: string;
  name?: string;
  id?: string;
};

type ModActionLike = {
  createdAt?: Date | string;
  moderatorName?: string;
  mod?: string;
  type?: string;
};

const DEFAULT_CONFIG: ModlyticsConfig = {
  baselineBacklog: 25,
  slaMinutes: 30,
  forecastHours: 6,
  queueGoalMinutes: 45,
  maxSingleModShare: 45,
  sensitivity: 'balanced',
  aiMode: 'local',
  focusArea: 'burnout',
  communityContext:
    'General-purpose subreddit. Prioritize sustainable moderation, fast report handling, and fair workload distribution.',
};

const clamp = (n: number, min = 0, max = 100): number =>
  Math.max(min, Math.min(max, n));

const avg = (arr: number[]): number =>
  arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

const totalActions = (m: ModActivity): number =>
  m.approvals + m.removals + m.reportsHandled + m.commentsHandled + m.postsHandled;

const todayKey = (): string => new Date().toISOString().slice(0, 10);

export const dashboardKey = (date = todayKey()): string =>
  `modlytics:dashboard:${date}`;

const configKey = (): string => `modlytics:config:${context.subredditName}`;

function chooseEnum<const T extends string>(
  value: unknown,
  options: readonly T[],
  fallback: T
): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

export function sanitizeConfig(input: Partial<ModlyticsConfig>): ModlyticsConfig {
  const sensitivity = chooseEnum(
    input.sensitivity,
    ['conservative', 'balanced', 'aggressive'],
    DEFAULT_CONFIG.sensitivity
  );
  const aiMode = chooseEnum(input.aiMode, ['local', 'openai', 'off'], DEFAULT_CONFIG.aiMode);
  const focusArea = chooseEnum(
    input.focusArea,
    ['burnout', 'speed', 'fairness', 'quality'],
    DEFAULT_CONFIG.focusArea
  );

  return {
    baselineBacklog: clamp(Number(input.baselineBacklog ?? DEFAULT_CONFIG.baselineBacklog), 1, 500),
    slaMinutes: clamp(Number(input.slaMinutes ?? DEFAULT_CONFIG.slaMinutes), 5, 360),
    forecastHours: clamp(Number(input.forecastHours ?? DEFAULT_CONFIG.forecastHours), 2, 24),
    queueGoalMinutes: clamp(Number(input.queueGoalMinutes ?? DEFAULT_CONFIG.queueGoalMinutes), 5, 720),
    maxSingleModShare: clamp(Number(input.maxSingleModShare ?? DEFAULT_CONFIG.maxSingleModShare), 20, 90),
    sensitivity,
    aiMode,
    focusArea,
    communityContext: String(input.communityContext ?? DEFAULT_CONFIG.communityContext).slice(0, 800),
  };
}

export async function getConfig(): Promise<ModlyticsConfig> {
  const raw = await redis.get(configKey());
  if (!raw) return DEFAULT_CONFIG;
  try {
    return sanitizeConfig(JSON.parse(raw) as Partial<ModlyticsConfig>);
  } catch {
    return DEFAULT_CONFIG;
  }
}

export async function saveConfig(input: Partial<ModlyticsConfig>): Promise<ModlyticsConfig> {
  const next = sanitizeConfig(input);
  await redis.set(configKey(), JSON.stringify(next));
  return next;
}

function computeImbalance(activity: ModActivity[]): number {
  const loads = activity.map(totalActions).sort((a, b) => a - b);
  const n = loads.length;
  const total = loads.reduce((a, b) => a + b, 0);
  if (n <= 1 || total === 0) return 0;

  let cum = 0;
  for (let i = 0; i < n; i += 1) cum += (i + 1) * (loads[i] ?? 0);
  const gini = (2 * cum) / (n * total) - (n + 1) / n;
  return clamp(gini * 100);
}

function sensitivityMultiplier(config: ModlyticsConfig): number {
  if (config.sensitivity === 'aggressive') return 1.18;
  if (config.sensitivity === 'conservative') return 0.88;
  return 1;
}

function computeRisk(
  backlog: number,
  avgItemAgeMinutes: number,
  activity: ModActivity[],
  config: ModlyticsConfig
) {
  const volumePressure = clamp(
    ((backlog / config.baselineBacklog) * 60 + (avgItemAgeMinutes / config.queueGoalMinutes) * 40) *
      sensitivityMultiplier(config)
  );
  const imbalance = computeImbalance(activity);
  const latencyPressure = clamp(
    (avg(activity.map((m) => m.avgHandleMinutes)) / config.slaMinutes) *
      100 *
      sensitivityMultiplier(config)
  );
  const totalRisk = clamp(
    0.4 * volumePressure + 0.35 * imbalance + 0.25 * latencyPressure
  );
  const level: RiskLevel =
    totalRisk >= 70 ? 'HIGH' : totalRisk >= 40 ? 'MEDIUM' : 'LOW';

  return { volumePressure, imbalance, latencyPressure, totalRisk, level };
}

function rebalanceActivity(activity: ModActivity[]): ModActivity[] {
  if (activity.length < 2) return activity;
  const teamTotal = activity.reduce((sum, mod) => sum + totalActions(mod), 0);
  const target = Math.max(1, Math.round(teamTotal / activity.length));

  return activity.map((mod) => {
    const load = totalActions(mod);
    const scale = load > 0 ? target / load : 0;
    return {
      ...mod,
      approvals: Math.round(mod.approvals * scale),
      removals: Math.round(mod.removals * scale),
      reportsHandled: Math.round(mod.reportsHandled * scale),
      commentsHandled: Math.round(mod.commentsHandled * scale),
      postsHandled: Math.round(mod.postsHandled * scale),
      avgHandleMinutes: Math.max(12, Math.round(mod.avgHandleMinutes * 0.85)),
    };
  });
}

function buildAdvancedSignals(
  backlog: number,
  avgItemAgeMinutes: number,
  activity: ModActivity[],
  config: ModlyticsConfig
): Pick<DashboardSnapshot, 'forecast' | 'trend' | 'interventionPlan' | 'insight'> {
  const currentRisk = computeRisk(backlog, avgItemAgeMinutes, activity, config);
  const teamActions = activity.reduce((sum, mod) => sum + totalActions(mod), 0);
  const sorted = [...activity].sort((a, b) => totalActions(b) - totalActions(a));
  const overloadedMod = sorted[0]?.modId ?? 'n/a';
  const suggested = [...activity].sort((a, b) => totalActions(a) - totalActions(b))[0]?.modId ?? 'n/a';
  const topLoad = sorted[0] ? totalActions(sorted[0]) : 0;
  const singleModLoadShare = teamActions > 0 ? (topLoad / teamActions) * 100 : 0;
  const throughputPerHour = Math.max(1, teamActions / 24);
  const incomingPerHour = Math.max(1, backlog / 8);
  const projectedBacklog6h = Math.max(
    0,
    Math.round(backlog + incomingPerHour * config.forecastHours - throughputPerHour * config.forecastHours)
  );
  const projectedAge6h = backlog > 0 ? avgItemAgeMinutes + 90 : avgItemAgeMinutes;
  const projectedRisk6h = computeRisk(projectedBacklog6h, projectedAge6h, activity, config).totalRisk;
  const balancedRisk = computeRisk(
    Math.max(0, Math.round(backlog - throughputPerHour * 2)),
    Math.max(0, avgItemAgeMinutes - 30),
    rebalanceActivity(activity),
    config
  ).totalRisk;
  const riskReductionIfBalanced = Math.max(0, currentRisk.totalRisk - balancedRisk);
  const balanceScore = clamp(100 - currentRisk.imbalance);
  const clearanceMinutes = Math.round((backlog / throughputPerHour) * 60);

  const step = Math.max(1, Math.round(config.forecastHours / 3));
  const trend = [0, step, step * 2, config.forecastHours].map((hour) => {
    const nextBacklog = Math.max(0, Math.round(backlog + incomingPerHour * hour - throughputPerHour * hour));
    const nextAge = backlog > 0 ? avgItemAgeMinutes + hour * 15 : avgItemAgeMinutes;
    return {
      label: hour === 0 ? 'Now' : `+${hour}h`,
      risk: Math.round(computeRisk(nextBacklog, nextAge, activity, config).totalRisk),
      backlog: nextBacklog,
    };
  });

  const interventionPlan = [
    {
      title: 'Assign next queue block',
      owner: suggested,
      impact: `Expected risk reduction ${Math.round(riskReductionIfBalanced)} pts`,
      confidence: teamActions > 0 ? 86 : 62,
    },
    {
      title: 'Protect overloaded moderator',
      owner: overloadedMod,
      impact: `Current single-mod share ${Math.round(singleModLoadShare)}%`,
      confidence: singleModLoadShare > config.maxSingleModShare ? 91 : 70,
    },
    {
      title: 'Clear oldest items first',
      owner: 'Team',
      impact: `Estimated clearance ${Math.max(1, clearanceMinutes)} min`,
      confidence: backlog > 0 ? 82 : 58,
    },
  ];

  const insight =
    currentRisk.totalRisk >= 70
      ? `${overloadedMod} is carrying the highest load while queue pressure is rising. Rebalancing the next block is the fastest intervention.`
      : currentRisk.totalRisk >= 40
        ? `Moderation pressure is building. A short queue block assigned to ${suggested} can prevent uneven load later.`
        : 'Community operations are currently stable. Modlytics will keep watching for queue age and workload drift.';

  return {
    forecast: {
      projectedRisk6h,
      riskReductionIfBalanced,
      balanceScore,
      clearanceMinutes,
      singleModLoadShare,
      overloadedMod,
    },
    trend,
    interventionPlan,
    insight,
  };
}

async function listingToArray<T>(listing: unknown, count = 100): Promise<T[]> {
  if (!listing) return [];
  if (Array.isArray(listing)) return listing as T[];
  const maybeListing = listing as {
    get?: (n: number) => Promise<T[]>;
    all?: () => Promise<T[]>;
  };
  if (typeof maybeListing.get === 'function') return maybeListing.get(count);
  if (typeof maybeListing.all === 'function') return maybeListing.all();
  return [];
}

function createdMinutesAgo(item: unknown, now: number): number {
  const raw =
    (item as { createdAt?: Date | string | number }).createdAt ??
    (item as { created?: Date | string | number }).created ??
    (item as { createdUtc?: Date | string | number }).createdUtc ??
    (item as { created_utc?: Date | string | number }).created_utc;

  if (!raw) return 0;
  const ms =
    raw instanceof Date
      ? raw.getTime()
      : typeof raw === 'number'
        ? raw > 1e12
          ? raw
          : raw * 1000
        : Date.parse(String(raw));
  return Number.isFinite(ms) ? Math.max(0, Math.round((now - ms) / 60000)) : 0;
}

async function getQueueMetrics(subredditName: string): Promise<{
  backlog: number;
  avgItemAgeMinutes: number;
  notes: string[];
}> {
  const notes: string[] = [];
  try {
    const subreddit = await reddit.getSubredditByName(subredditName);
    const listing = (subreddit as unknown as QueueCapableSubreddit).getModQueue({
      type: 'all',
      limit: 100,
      pageSize: 100,
    });
    const items = await listingToArray<unknown>(listing, 100);
    const now = Date.now();
    const ages = items.map((item) => createdMinutesAgo(item, now));
    return {
      backlog: items.length,
      avgItemAgeMinutes: Math.round(avg(ages)),
      notes,
    };
  } catch (error) {
    notes.push('Queue metrics unavailable in this playtest session.');
    return { backlog: 0, avgItemAgeMinutes: 0, notes };
  }
}

async function getTeamActivity(subredditName: string): Promise<{
  activity: ModActivity[];
  notes: string[];
}> {
  const notes: string[] = [];
  try {
    const [mods, actions] = await Promise.all([
      listingToArray<ModLike>(
        reddit.getModerators({ subredditName, limit: 100, pageSize: 100 }),
        100
      ),
      listingToArray<ModActionLike>(
        reddit.getModerationLog({ subredditName, limit: 250, pageSize: 100 }),
        250
      ),
    ]);

    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const byMod = new Map<string, ModActivity>();

    for (const mod of mods) {
      const name = mod.username ?? mod.name ?? mod.id ?? 'unknown_mod';
      byMod.set(name, {
        modId: name,
        approvals: 0,
        removals: 0,
        reportsHandled: 0,
        commentsHandled: 0,
        postsHandled: 0,
        avgHandleMinutes: 0,
      });
    }

    for (const action of actions) {
      const created = action.createdAt instanceof Date
        ? action.createdAt.getTime()
        : Date.parse(String(action.createdAt));
      if (Number.isFinite(created) && created < cutoff) continue;

      const modId = action.moderatorName ?? action.mod ?? 'unknown_mod';
      const entry =
        byMod.get(modId) ??
        {
          modId,
          approvals: 0,
          removals: 0,
          reportsHandled: 0,
          commentsHandled: 0,
          postsHandled: 0,
          avgHandleMinutes: 0,
        };
      const type = String(action.type ?? '');

      if (type.includes('approve')) entry.approvals += 1;
      if (type.includes('remove') || type.includes('spam')) entry.removals += 1;
      if (type.includes('report') || type.includes('ignore')) entry.reportsHandled += 1;
      if (type.includes('comment')) entry.commentsHandled += 1;
      if (type.includes('link') || type.includes('post')) entry.postsHandled += 1;

      byMod.set(modId, entry);
    }

    const activity = [...byMod.values()].map((mod) => ({
      ...mod,
      avgHandleMinutes: totalActions(mod) > 0 ? 18 + totalActions(mod) * 2 : 0,
    }));

    return { activity, notes };
  } catch (error) {
    notes.push(`Moderator activity unavailable: ${String(error).slice(0, 90)}`);
    return { activity: [], notes };
  }
}

function suggestOwner(activity: ModActivity[]): string {
  if (!activity.length) return 'n/a';
  return [...activity].sort((a, b) => totalActions(a) - totalActions(b))[0]?.modId ?? 'n/a';
}

function localAdvisor(
  snapshot: Omit<DashboardSnapshot, 'advisor'>,
  config: ModlyticsConfig
): AiAdvisor {
  if (config.aiMode === 'off') {
    return {
      engine: 'disabled',
      headline: 'AI advisor disabled',
      summary: 'Moderator-controlled automation is still active through deterministic scoring.',
      actions: [],
      caveat: 'Enable local or OpenAI advisor mode in Configure to generate recommendations.',
      generatedAt: new Date().toISOString(),
    };
  }

  const pressure = snapshot.risk.totalRisk >= 70 ? 'high' : snapshot.risk.totalRisk >= 40 ? 'moderate' : 'low';
  const priority: AdvisorAction['priority'] = pressure === 'high' ? 'High' : pressure === 'moderate' ? 'Medium' : 'Low';
  const fairnessOwner = snapshot.suggestedOwner === 'n/a' ? 'Team' : snapshot.suggestedOwner;
  const overloadedOwner =
    snapshot.forecast.overloadedMod === 'n/a' ? 'Team lead' : snapshot.forecast.overloadedMod;

  return {
    engine: 'local',
    headline: `${pressure[0]?.toUpperCase() ?? 'L'}${pressure.slice(1)} operational pressure`,
    summary:
      config.focusArea === 'fairness'
        ? `Workload balance is the strongest signal. Single-mod concentration is ${Math.round(snapshot.forecast.singleModLoadShare)}%.`
        : config.focusArea === 'speed'
          ? `Queue recovery should focus on items older than ${config.queueGoalMinutes} minutes and short owner blocks.`
          : config.focusArea === 'quality'
            ? 'Keep human review in the loop while reducing repeated queue handoffs.'
            : snapshot.insight,
    actions: [
      {
        title: 'Run a focused queue block',
        owner: fairnessOwner,
        rationale: `This is the lowest-load owner under the current distribution.`,
        expectedImpact: `Risk may drop by ${Math.round(snapshot.forecast.riskReductionIfBalanced)} points after rebalancing.`,
        priority,
      },
      {
        title: 'Pause overload on lead moderator',
        owner: overloadedOwner,
        rationale: `Single-mod share is ${Math.round(snapshot.forecast.singleModLoadShare)}%; configured limit is ${config.maxSingleModShare}%.`,
        expectedImpact: 'Reduces concentration risk and preserves review quality.',
        priority: snapshot.forecast.singleModLoadShare > config.maxSingleModShare ? 'High' : 'Medium',
      },
      {
        title: 'Review oldest queue items first',
        owner: 'Team',
        rationale: `Queue age goal is ${config.queueGoalMinutes} minutes.`,
        expectedImpact: `Estimated clearance time is ${Math.max(1, Math.round(snapshot.forecast.clearanceMinutes))} minutes.`,
        priority: snapshot.avgItemAgeMinutes > config.queueGoalMinutes ? 'High' : 'Low',
      },
    ],
    caveat: 'Local advisor uses transparent rules and aggregated moderation metrics only.',
    generatedAt: new Date().toISOString(),
  };
}

type OpenAIAdvisorShape = {
  headline?: string;
  summary?: string;
  actions?: Array<{
    title?: string;
    rationale?: string;
    expectedImpact?: string;
    priority?: string;
  }>;
  caveat?: string;
};

function readOutputText(data: unknown): string {
  if (typeof data !== 'object' || data === null) return '';
  const record = data as { output_text?: unknown; output?: unknown };
  if (typeof record.output_text === 'string') return record.output_text;
  if (!Array.isArray(record.output)) return '';

  return record.output
    .flatMap((item) => {
      if (typeof item !== 'object' || item === null) return [];
      const content = (item as { content?: unknown }).content;
      return Array.isArray(content) ? content : [];
    })
    .map((part) => {
      if (typeof part !== 'object' || part === null) return '';
      const text = (part as { text?: unknown }).text;
      return typeof text === 'string' ? text : '';
    })
    .join('');
}

async function openAiAdvisor(
  snapshot: Omit<DashboardSnapshot, 'advisor'>,
  config: ModlyticsConfig
): Promise<AiAdvisor | undefined> {
  const apiKey = await settings.get<string>('openai_api_key');
  if (!apiKey || config.aiMode !== 'openai') return undefined;

  const payload = {
    riskScore: Math.round(snapshot.risk.totalRisk),
    riskLevel: snapshot.risk.level,
    backlog: snapshot.backlog,
    queueAgeMinutes: snapshot.avgItemAgeMinutes,
    teamSize: snapshot.teamSize,
    balanceScore: Math.round(snapshot.forecast.balanceScore),
    projectedRisk: Math.round(snapshot.forecast.projectedRisk6h),
    singleModLoadShare: Math.round(snapshot.forecast.singleModLoadShare),
    configuredMaxSingleModShare: config.maxSingleModShare,
    focusArea: config.focusArea,
    sensitivity: config.sensitivity,
    communityContext: config.communityContext,
  };

  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-5-mini',
        input: [
          {
            role: 'system',
            content:
              'You are an operations advisor for Reddit moderators. Return concise JSON only. Do not ask for raw user data. Do not mention private user identities.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              task: 'Generate a moderator workload intervention plan from aggregate metrics only.',
              metrics: payload,
              schema:
                'headline:string, summary:string, actions:[{title,rationale,expectedImpact,priority}], caveat:string',
            }),
          },
        ],
        text: {
          format: {
            type: 'json_schema',
            name: 'modlytics_advisor',
            strict: true,
            schema: {
              type: 'object',
              additionalProperties: false,
              required: ['headline', 'summary', 'actions', 'caveat'],
              properties: {
                headline: { type: 'string' },
                summary: { type: 'string' },
                caveat: { type: 'string' },
                actions: {
                  type: 'array',
                  minItems: 1,
                  maxItems: 3,
                  items: {
                    type: 'object',
                    additionalProperties: false,
                    required: ['title', 'rationale', 'expectedImpact', 'priority'],
                    properties: {
                      title: { type: 'string' },
                      rationale: { type: 'string' },
                      expectedImpact: { type: 'string' },
                      priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                    },
                  },
                },
              },
            },
          },
        },
        max_output_tokens: 600,
      }),
    });

    if (!response.ok) return undefined;
    const data: unknown = await response.json();
    const parsed = JSON.parse(readOutputText(data) || '{}') as OpenAIAdvisorShape;

    return {
      engine: 'openai',
      headline: parsed.headline ?? 'AI operations plan',
      summary: parsed.summary ?? snapshot.insight,
      actions: (parsed.actions ?? []).slice(0, 3).map((action, index) => ({
        title: action.title ?? `AI action ${index + 1}`,
        owner: index === 0 ? snapshot.suggestedOwner : index === 1 ? snapshot.forecast.overloadedMod : 'Team',
        rationale: action.rationale ?? 'Based on aggregate workload and queue pressure signals.',
        expectedImpact: action.expectedImpact ?? 'Improves team balance and queue response.',
        priority:
          action.priority === 'High' || action.priority === 'Medium' || action.priority === 'Low'
            ? action.priority
            : 'Medium',
      })),
      caveat:
        parsed.caveat ??
        'OpenAI advisor used aggregate operational metrics only; no post text, comment text, IDs, or usernames were sent.',
      generatedAt: new Date().toISOString(),
    };
  } catch {
    return undefined;
  }
}

async function attachAdvisor(
  snapshot: Omit<DashboardSnapshot, 'advisor'>,
  config: ModlyticsConfig
): Promise<DashboardSnapshot> {
  const advisor = (await openAiAdvisor(snapshot, config)) ?? localAdvisor(snapshot, config);
  return { ...snapshot, advisor };
}

export async function refreshDashboard(): Promise<DashboardSnapshot> {
  const subredditName = context.subredditName;
  const config = await getConfig();
  const [queue, team] = await Promise.all([
    getQueueMetrics(subredditName),
    getTeamActivity(subredditName),
  ]);
  const advanced = buildAdvancedSignals(queue.backlog, queue.avgItemAgeMinutes, team.activity, config);
  const snapshot = await attachAdvisor({
    date: todayKey(),
    updatedAt: new Date().toISOString(),
    subredditName,
    risk: computeRisk(queue.backlog, queue.avgItemAgeMinutes, team.activity, config),
    backlog: queue.backlog,
    avgItemAgeMinutes: queue.avgItemAgeMinutes,
    teamSize: team.activity.length,
    suggestedOwner: suggestOwner(team.activity),
    activity: team.activity.sort((a, b) => totalActions(b) - totalActions(a)),
    notes: [...queue.notes, ...team.notes],
    mode: 'live',
    ...advanced,
  }, config);

  await redis.set(dashboardKey(snapshot.date), JSON.stringify(snapshot));
  return snapshot;
}

export async function getDashboard(): Promise<DashboardSnapshot> {
  const raw = await redis.get(dashboardKey());
  if (raw) {
    const parsed = JSON.parse(raw) as Partial<DashboardSnapshot>;
    if (parsed.advisor && parsed.forecast && parsed.interventionPlan) {
      return parsed as DashboardSnapshot;
    }
  }
  return refreshDashboard();
}

export async function runAdvisor(): Promise<DashboardSnapshot> {
  const config = await getConfig();
  const snapshot = await getDashboard();
  const { advisor: _advisor, ...baseSnapshot } = snapshot;
  const updated = await attachAdvisor(
    {
      ...baseSnapshot,
      updatedAt: new Date().toISOString(),
    },
    config
  );
  await redis.set(dashboardKey(updated.date), JSON.stringify(updated));
  return updated;
}

export async function loadSampleScenario(): Promise<DashboardSnapshot> {
  const subredditName = context.subredditName;
  const config = await getConfig();
  const activity: ModActivity[] = [
    {
      modId: 'LeadModerator',
      approvals: 34,
      removals: 29,
      reportsHandled: 41,
      commentsHandled: 18,
      postsHandled: 11,
      avgHandleMinutes: 46,
    },
    {
      modId: 'QueueSupport',
      approvals: 8,
      removals: 5,
      reportsHandled: 9,
      commentsHandled: 3,
      postsHandled: 2,
      avgHandleMinutes: 26,
    },
    {
      modId: 'NightShift',
      approvals: 3,
      removals: 2,
      reportsHandled: 4,
      commentsHandled: 1,
      postsHandled: 1,
      avgHandleMinutes: 21,
    },
  ];
  const backlog = 37;
  const avgItemAgeMinutes = 94;
  const advanced = buildAdvancedSignals(backlog, avgItemAgeMinutes, activity, config);
  const snapshot = await attachAdvisor({
    date: todayKey(),
    updatedAt: new Date().toISOString(),
    subredditName,
    risk: computeRisk(backlog, avgItemAgeMinutes, activity, config),
    backlog,
    avgItemAgeMinutes,
    teamSize: activity.length,
    suggestedOwner: suggestOwner(activity),
    activity: activity.sort((a, b) => totalActions(b) - totalActions(a)),
    notes: [
      'Sample scenario loaded for judging demo.',
      'Shows an overloaded lead moderator, rising queue age, and a suggested owner for the next block.',
    ],
    mode: 'sample',
    ...advanced,
  }, config);
  await redis.set(dashboardKey(snapshot.date), JSON.stringify(snapshot));
  return snapshot;
}
