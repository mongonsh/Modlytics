# Modlytics Privacy Policy

Modlytics helps subreddit moderators understand operational workload, queue pressure, and team balance.

## Data Used

Modlytics reads moderation-related signals available to the installed subreddit through Devvit, including mod queue counts, approximate queue age, moderator list, and recent moderation action summaries.

## Data Storage

Modlytics stores dashboard snapshots and subreddit-level configuration in Devvit Redis. Stored configuration includes thresholds such as SLA minutes, backlog baseline, forecast horizon, workload share cap, advisor mode, and moderator-provided community context.

## Optional AI Advisor

The app defaults to a local advisor. If moderators enable the OpenAI advisor and the app owner configures an OpenAI key, Modlytics sends aggregate operational metrics to `api.openai.com`, such as risk score, backlog count, queue age, team size, balance score, workload concentration, and community context.

Modlytics does not send post text, comment text, Reddit IDs, message content, or raw usernames to OpenAI.

## Data Sharing

Modlytics does not sell data. Optional OpenAI calls are used only to generate moderator operations recommendations.

## Contact

For questions, contact the app owner through Reddit.
