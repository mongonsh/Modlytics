# Modlytics

Modlytics is a moderator operations intelligence app built with Devvit. It helps mod teams detect burnout risk before it becomes a crisis by combining queue pressure, workload balance, response latency, and a six-hour forecast into one moderator-first dashboard.

## Why It Matters

Most moderation tools help enforce rules. Modlytics helps protect the people doing the moderation.

Moderation teams can look healthy from the outside while one or two moderators quietly carry most of the work. Modlytics makes that imbalance visible, predicts whether pressure is getting worse, and recommends a concrete next action.

## Core Features

- Burnout Risk Score from queue volume, workload imbalance, and latency pressure
- Team Load Matrix showing moderation activity distribution
- Six-Hour Forecast for projected queue/risk growth
- Balance Score and single-moderator load concentration
- Intervention Plan with owners, expected impact, and confidence
- Native moderator configuration for SLA, queue baseline, workload cap, forecast horizon, and recommendation focus
- AI Advisor with local deterministic mode and optional OpenAI structured-output mode
- Live mode for real subreddit signals
- Sample load mode for demonstrating high-pressure moderation scenarios in empty test communities

## Demo Flow

1. Run the app in playtest.
2. Open the Modlytics custom post.
3. Click `Configure` and tune the SLA, queue baseline, workload share cap, forecast horizon, advisor mode, and community context.
4. Click `Refresh live` to show the current subreddit state.
5. Click `Sample load` to demonstrate a high-pressure moderation scenario.
6. Click `Ask AI` to regenerate the advisor plan from the current live or sample dashboard.
7. Show the risk score, forecast, intervention plan, configurable thresholds, and advisor plan.

## AI And Privacy

Modlytics defaults to a local advisor that uses transparent rules and aggregate moderation metrics. If `OpenAI advisor` is selected in the in-app configuration, the server calls `api.openai.com` with structured outputs. The payload contains only aggregate operational signals such as risk score, backlog count, queue age, team size, balance score, workload concentration, and mod-defined community context. It does not send post text, comment text, Reddit IDs, or raw usernames.

Set the optional OpenAI key with:

```bash
devvit settings set openai_api_key
```

## Fetch Domains

- `api.openai.com` - Optional AI advisor generation for structured moderator operations recommendations from aggregate Modlytics metrics.

Privacy and terms drafts are included in `PRIVACY.md` and `TERMS.md` for app review/submission.

## Commands

```bash
npm run dev
npm run type-check
npm run lint
npm run build
```

## Hackathon Pitch

Modlytics gives moderators an early-warning system for operational overload. It does not replace moderator judgment; it gives teams a shared signal for when queue pressure, uneven workload, and response latency are combining into burnout risk.

The result is a practical tool for healthier moderator teams and more resilient communities.
