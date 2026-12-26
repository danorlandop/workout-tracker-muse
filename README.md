# Workout Tracker

Train with a number. A 12-week reverse-pyramid (RPT) workout tracker:
log every set, beat the logbook, and watch strength goals move on a line.

![Screenshot](docs/screenshot.png)

▶️ Demo video: [docs/demo.mp4](docs/demo.mp4)

_Screenshot and demo use dummy sample data only — every workout, weight
and date shown is invented._

## Features

- **Train** — a Push / Pull / Leg split with a 12-week program-week
  selector; start a session and log weight × reps per set against RPT
  targets (main lifts 2 sets: 4–6, 6–8; accessories 3 sets: 4–6, 6–8,
  8–12), with a live progress ring and PR toast.
- **Personal records** — a set that beats every prior performance for
  that exercise is flagged as a PR and added to the PR history, with
  best-set and estimated-max tracking.
- **Goals** — strength targets per main lift (plus a clean pull-ups
  milestone) with current vs target, trend, and a logged-weight-over-time
  chart with a goal line.
- **Body** — progress check-ins: photo plus hips / chest / arm / glutes
  measurements, with deltas against the previous check-in.
- **History** — completed workouts with date, duration, set count and
  PR count.
- **Editable routine** — rename workouts, add / edit / remove exercises,
  switch an exercise between main lift and accessory.

## Stack

Built as a [Muse](https://muse.ai) Space: React + TypeScript client
(`client/`), typed server actions (`server/src/actions.ts`), Drizzle ORM
schema (`server/src/schema.ts`) over SQLite, migrations in `drizzle/`.
Charts via Recharts.

## Data model

Workouts → exercises → sessions → set logs, plus benchmarks (PRs),
strength goals, program settings (current week) and progress check-ins
(measurements + photo blob key).

The migrations seed a generic Push / Pull / Leg routine with a few
invented sample benchmarks and goal targets so the UI has something to
show on first run — edit the seed inserts in `drizzle/0002…` and
`drizzle/0005…`, or delete them and build your own split in the UI.

Workflow video: [docs/workout-workflow.mp4](docs/workout-workflow.mp4) — how workouts are managed by chat.
