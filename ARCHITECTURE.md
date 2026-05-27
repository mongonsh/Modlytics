# Modlytics Architecture

```mermaid
flowchart LR
  Mod["Moderator"] --> RedditUI["Reddit Custom Post<br/>Modlytics Console"]
  Mod --> Menu["Subreddit Menu Actions<br/>Open Dashboard / Run Now"]

  RedditUI --> Client["React WebView Client<br/>src/client/game.tsx"]
  Menu --> Server["Devvit Hono Server<br/>src/server/index.ts"]
  Client --> Api["API Routes<br/>/api/init<br/>/api/refresh<br/>/api/config<br/>/api/advisor"]
  Api --> Server

  Server --> RedditApi["Reddit API<br/>mod queue, moderators,<br/>moderation log"]
  Server --> Redis["Devvit Redis<br/>dashboard snapshots<br/>subreddit config"]
  Server --> Settings["Devvit Settings<br/>openai_api_key"]

  Server --> Risk["Modlytics Risk Engine<br/>volume pressure<br/>workload imbalance<br/>latency pressure"]
  Risk --> Forecast["Forecast + Intervention Planner<br/>six-hour risk<br/>balance score<br/>suggested owner"]

  Forecast --> LocalAI["Local Advisor<br/>deterministic fallback"]
  Forecast --> OpenAI{"OpenAI mode enabled<br/>and key configured?"}
  OpenAI -- no --> LocalAI
  OpenAI -- yes --> OpenAIAPI["OpenAI Responses API<br/>aggregate metrics only"]

  LocalAI --> Snapshot["Dashboard Snapshot"]
  OpenAIAPI --> Snapshot
  Snapshot --> Redis
  Snapshot --> Client
```

## Privacy Boundary

```mermaid
flowchart TB
  Aggregates["Sent to optional AI advisor<br/>risk score<br/>backlog count<br/>queue age<br/>team size<br/>balance score<br/>workload concentration<br/>community context"]
  Blocked["Never sent<br/>post text<br/>comment text<br/>Reddit IDs<br/>message content<br/>raw usernames"]
  Advisor["Advisor Output<br/>headline<br/>summary<br/>up to 3 actions<br/>rationale<br/>expected impact<br/>caveat"]

  Aggregates --> OpenAI["OpenAI Responses API<br/>optional"]
  OpenAI --> Advisor
  Blocked -. blocked by design .-> OpenAI
```

## Demo Flow

```mermaid
sequenceDiagram
  participant M as Moderator
  participant UI as Modlytics WebView
  participant S as Devvit Server
  participant R as Reddit API
  participant DB as Redis
  participant AI as Optional OpenAI

  M->>UI: Open operations console
  UI->>S: GET /api/init
  S->>DB: Load cached dashboard + config
  S-->>UI: Dashboard snapshot

  M->>UI: Configure thresholds
  UI->>S: POST /api/config
  S->>DB: Save subreddit config
  S-->>UI: Refreshed dashboard

  M->>UI: Refresh live
  UI->>S: POST /api/refresh
  S->>R: Read queue/mod/modlog signals
  S->>S: Compute risk + forecast + intervention plan
  S->>DB: Store dashboard snapshot
  S-->>UI: Updated dashboard

  M->>UI: Ask AI
  UI->>S: POST /api/advisor
  alt OpenAI advisor enabled
    S->>AI: Send aggregate metrics only
    AI-->>S: Structured recommendation
  else Local advisor
    S->>S: Generate deterministic recommendation
  end
  S-->>UI: Advisor plan
```

## One-Sentence Architecture Summary

Modlytics is a Devvit custom-post app where a React WebView calls Hono server routes, the server reads Reddit moderation signals, stores subreddit configuration and snapshots in Redis, computes workload risk and forecasts, and optionally calls OpenAI with aggregate-only metrics to generate a moderator intervention plan.
