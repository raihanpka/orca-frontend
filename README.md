# ORCA Frontend

ORCA Frontend is the live operations dashboard of the ORCA logistics
intelligence platform (Blibli case). It gives operations managers, dispatchers,
and sustainability officers a dense, readable view of active shipments with SLA
risk, route tradeoffs, hub congestion, carbon analytics, and alerts. It talks
only to the ORCA core gateway in the sibling repository
[orca-core](../orca-core).

## Foundation

- **Live updates:** SWR polling on a configurable interval, patching individual rows so the operator view never flashes a full reload.
- **Decision clarity:** route alternatives render as a Pareto comparison (ETA, cost, CO2, SLA risk), never a single "best" answer.
- **Accessible status:** badges pair text labels with icons, never color alone.
- **Explainable AI:** risk scores come with drivers, model version, and prediction time.

## How It Works

1. The dashboard polls the ORCA core gateway (`NEXT_PUBLIC_API_BASE`) with `NEXT_PUBLIC_API_TOKEN` for active shipments, hub metrics, carbon analytics, and recent alerts.
2. High-risk shipments surface in the risk queue sorted by risk score; alert banners appear from the alerts endpoint.
3. The route optimizer submits an optimization request and renders the Pareto front (moving to an async job pattern, see Target Architecture).
4. SWR patches individual shipment rows as new predictions arrive.

## Project Structure

```
orca-frontend/
├── app/                      # App Router pages: operations dashboard, optimizer, analytics, hubs, alerts
├── components/               # shadcn-based UI components
├── hooks/                    # reusable hooks, SWR owns all polling data
├── lib/                      # API client (single module, injects the token), types, helpers
├── store/                    # Zustand stores, one concern per store
└── public/                   # static assets
```

## Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Framework** | Next.js 16.2.6 (App Router), React 19, TypeScript | Dashboard application |
| **Data** | SWR | Polling, caching, per-row patching |
| **State** | Zustand | Client state, one concern per store |
| **UI** | Tailwind 4, shadcn/base-ui, lucide-react | Component system, icons |
| **Charts** | Recharts | Pareto scatter, carbon trends |
| **Map** | react-leaflet | Route and hub visualization |

## Prerequisites

| Tool | Version | Purpose |
|---|---|---|
| **Node.js** | >= 20.9 | Run Next.js 16 |
| **pnpm** | >= 10 | Package manager |

## Installation

```bash
pnpm install --ignore-workspace
```

The dashboard is a standalone repository; `--ignore-workspace` keeps the
install isolated from any parent workspace.

## Configuration

Create `.env.local` (gitignored) with:

| Variable | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_BASE` | `http://localhost:8010` | ORCA core gateway URL |
| `NEXT_PUBLIC_API_TOKEN` | (required) | Public API token, must match the core's `PUBLIC_API_TOKEN` |
| `NEXT_PUBLIC_POLL_INTERVAL_MS` | `15000` | SWR polling interval |

## Running the Dashboard

```bash
pnpm dev       # development on http://localhost:3000
pnpm build     # production build (the merge gate)
pnpm start     # serve the production build
```

## Available Commands

| Command | Description |
|---|---|
| `pnpm install --ignore-workspace` | Install dependencies |
| `pnpm dev` | Development server on :3000 |
| `pnpm build` | Production build, the merge gate |
| `pnpm lint` | ESLint |
| `pnpm start` | Serve the production build |

## Target Architecture

The dashboard contract is stable, with one deliberate change from the core
restructure: the optimizer moves from a synchronous request to an async job
(`POST /optimize/jobs` returns a job id, the dashboard polls
`GET /optimize/jobs/{id}` until the Pareto front is ready). Decisions live in
`../docs/ideas/orca-core-event-transport.md`.

## Integration

- **API contract:** `../orca-core/docs/ORCA_PRD.md` section 16 (endpoints), sections 17 to 20 (screen requirements and states).
- **Agent conventions:** `AGENTS.md` in this directory overrides the workspace root for anything inside this repository.
