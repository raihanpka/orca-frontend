# AGENTS.md

Agent instructions for `orca-frontend`, the live operations dashboard of ORCA
(Next.js 16, App Router). This file overrides the workspace root `AGENTS.md`
and any other guide for anything inside this tree. The dashboard was moved from
`orca-core/apps/orca-web` and keeps the same contract and stack.

## Goal

Give logistics operators a dense, readable operations dashboard: active
shipments with SLA risk, route optimizer with Pareto tradeoffs, carbon
analytics, hub status, and alerts. The dashboard talks only to the ORCA core
gateway (`NEXT_PUBLIC_API_BASE`, default `http://localhost:8010`) with
`NEXT_PUBLIC_API_TOKEN`, and updates via SWR polling
(`NEXT_PUBLIC_POLL_INTERVAL_MS`). Screen requirements and states are specified
in `orca-core/docs/ORCA_PRD.md` sections 17 to 20.

## Hard Rules

Non-negotiable, apply to every edit. Inherited from the workspace root
`AGENTS.md`, plus frontend-specific points.

- Write comments, commit messages, and explanations in English.
- Never use em dashes. Use commas, periods, or parentheses.
- Never use emojis.
- Single-line commits only: `type(scope): summary`, no bullets or bodies.
- Do not add a new dependency without asking first. The stack is fixed:
  Next 16, React 19, Tailwind 4, shadcn/base-ui, Zustand, SWR, Recharts,
  react-leaflet.
- Fix every ESLint issue you introduce before finishing.
- Commit here; pushing is done manually by the human.

## Architecture

- `app/`: App Router pages and layouts (Dashboard, Optimizer, Analytics, Hubs).
- `components/`: shadcn-based UI components. Status badges always pair text
  labels with icons, never color alone.
- `store/`: Zustand stores, one concern per store.
- `lib/`: API client, types, and helpers. All fetches go through one client
  module that injects the token, no ad-hoc fetch inside components.
- `hooks/`: reusable hooks; SWR owns all polling data.

## Data states

Every screen handles loading (skeleton rows), empty ("No active shipments
found"), unauthorized (token error), rate limited (retry prompt without
breaking layout), and partial data ("N/A" for missing fields). High-risk
states pair text labels with icons and strong visual priority.

## Testing

- `pnpm lint` (ESLint) and `pnpm build` are the merge gates; a failing build
  blocks the merge.
- There is no unit test suite yet; do not introduce one without asking.

## Commands

```bash
pnpm install --ignore-workspace   # deps (standalone repo, not a workspace)
pnpm dev                          # Next.js dev server on :3000
pnpm build                        # production build, the merge gate
pnpm lint                         # ESLint
pnpm start                        # serve the production build
```

## Config

- `NEXT_PUBLIC_API_BASE`: ORCA core gateway URL (default
  `http://localhost:8010`).
- `NEXT_PUBLIC_API_TOKEN`: public API token, must match the core's
  `PUBLIC_API_TOKEN`.
- `NEXT_PUBLIC_POLL_INTERVAL_MS`: SWR polling interval (default `15000`).
- Local config lives in `.env.local` (gitignored).

## Commit convention

`type(scope): summary` in one line, logical units. Prefix types: `feat`, `fix`,
`refactor`, `chore`, `docs`, `style`. Example: `feat(dashboard): add congestion
multiplier badge`.

## Documentation

- `README.md`: carried over from `orca-core/apps/orca-web`, describes the
  dashboard.
- `orca-core/docs/ORCA_PRD.md`: UI information architecture and screen
  requirements (sections 17 to 20).
- `../docs/ideas/orca-core-restructure.md`: target architecture and the
  event contract the dashboard will consume.
