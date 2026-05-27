import type { ModActivity, QueueSnapshot, RiskBreakdown, RiskInputs } from "./types.js";

const clamp = (n: number, min = 0, max = 100): number => Math.max(min, Math.min(max, n));
const avg = (arr: number[]): number => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
const sumActions = (m: ModActivity): number =>
  m.approvals + m.removals + m.reportsHandled + m.commentsHandled + m.postsHandled;

export function computeImbalance(activities24h: ModActivity[]): number {
  const loads = activities24h.map(sumActions).sort((a, b) => a - b);
  const n = loads.length;
  if (n <= 1) return 0;
  const total = loads.reduce((a, b) => a + b, 0);
  if (total === 0) return 0;
  let cum = 0;
  for (let i = 0; i < n; i++) cum += (i + 1) * loads[i];
  const gini = (2 * cum) / (n * total) - (n + 1) / n;
  return clamp(gini * 100);
}

export function computeVolumePressure(snapshots24h: QueueSnapshot[], baselineBacklog = 25): number {
  if (!snapshots24h.length) return 0;
  const backlogAvg = avg(snapshots24h.map((s) => s.backlogCount));
  const ageAvg = avg(snapshots24h.map((s) => s.avgItemAgeMinutes));
  const backlogScore = clamp((backlogAvg / Math.max(1, baselineBacklog)) * 60);
  const ageScore = clamp((ageAvg / 120) * 40);
  return clamp(backlogScore + ageScore);
}

export function computeLatencyPressure(activities24h: ModActivity[], slaMinutes = 30): number {
  const weighted: number[] = [];
  for (const m of activities24h) {
    const weight = Math.max(1, sumActions(m));
    for (let i = 0; i < weight; i++) weighted.push(m.avgHandleMinutes);
  }
  const overallAvg = avg(weighted);
  if (overallAvg <= 0) return 0;
  return clamp((overallAvg / Math.max(1, slaMinutes)) * 100);
}

export function computeBurnoutRisk(input: RiskInputs): RiskBreakdown {
  const volumePressure = computeVolumePressure(input.snapshots24h, input.baselineBacklog ?? 25);
  const imbalance = computeImbalance(input.activities24h);
  const latencyPressure = computeLatencyPressure(input.activities24h, input.slaMinutes ?? 30);
  const totalRisk = clamp(0.4 * volumePressure + 0.35 * imbalance + 0.25 * latencyPressure);
  const level = totalRisk >= 70 ? "HIGH" : totalRisk >= 40 ? "MEDIUM" : "LOW";
  return { volumePressure, imbalance, latencyPressure, totalRisk, level };
}
