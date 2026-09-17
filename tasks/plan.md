# Implementation Plan: ORCA Frontend Command Center

## Overview

Rebuild the dashboard from six disconnected pages into a three workspace
command center (Situation Room, Network Atlas, Ops Copilot) plus one
Waybill Drawer. UI and flow follow `docs/ORCA_FLOW.md`. Brand follows
`docs/ORCA_DESIGN.md`. Rendering follows `docs/ORCA_RENDERING.md`.
No new dependency. No contract change in `lib/api.ts`.

## Architecture Decisions

- Drawer first, pages second. The drawer is the only place intelligence
  meets action. Pages route attention, the drawer resolves it.
- One order is one work row. The courier never gets a page.
- SWR polling stays. SSE only with proof plus strict pre deploy tests.
- shadcn primitives only. No hand built dialog, sheet, table, or toast.
- Zustand holds one selected waybill id. URL holds the deep link id.
  Both open the same drawer.

## Dependency Graph

```
store/waybill.ts (selected id, open, close)
    |
    +-- components/waybill/drawer.tsx (shell plus tabs)
    |       |
    |       +-- custody tab (GET custody)
    |       +-- risk tab (GET prediction, on demand)
    |       +-- remediate tab (POST jobs, poll inline)
    |
    +-- app/page.tsx (room: queue plus map plus strip)
    +-- app/network/page.tsx (ranking plus hubs plus carbon)
    +-- app/copilot/page.tsx (shell, empty state)
```

Build order follows the graph top down. Drawer shell before room wiring.
Room before network. Network before copilot. Deletion last.

## Task List

### Phase 1: Shell and Drawer Foundation

- [x] Task 1: Waybill store plus drawer shell
- [x] Task 2: Sidebar 3 items plus dead route redirects

### Checkpoint: Foundation

- [x] `pnpm lint` green (0 error, 0 warning)
- [x] `pnpm build` green

### Phase 2: Room + Drawer Content

- [x] Task 3: Room queue from operations table
- [x] Task 4: Room map with vehicle markers
- [x] Task 5: Room hub strip plus alert strip
- [x] Task 6: Drawer custody tab
- [x] Task 7: Drawer risk tab with SHAP waterfall
- [x] Task 8: Drawer remediate tab with Pareto approve

### Checkpoint: Room

- [x] `pnpm lint` green
- [x] `pnpm build` green

### Phase 3: Network + Copilot + Cleanup

- [x] Task 9: Network page ranking plus hubs plus carbon
- [x] Task 10: Copilot shell with honest empty state
- [x] Task 10b: Copilot chat wiring to /agent/stream (SSE)

### Checkpoint: Complete

- [x] `pnpm lint` green
- [x] `pnpm build` green
- [x] No standalone optimizer, alert, or detail page remains

## Agent Streaming Contract (FE ↔ BE)

Client connects via `EventSource('/agent/stream?waybill=WB-001')`.
Backend streams SSE events:
```
event: thinking
data: {"content": "Reading shipment_predictions for WB-001..."}

event: tool_call
data: {"name":"propose_reroute","args":{"waybill_id":"WB-001"},"rendered":"Reroute via Cipinmu-Cipete corridor (-2h)"}

event: tool_result
data: {"name":"propose_reroute","result":"Route saved, leg_plan v+1 queued"}

event: message
data: {"content":"WB-001 delay probability 0.42. Risk 68. Recommend reroute."}

event: done
```
- [ ] Drawer opens and closes from a test button, no data yet

### Phase 2: Situation Room

- [ ] Task 3: Room queue from operations table (done)
- [ ] Task 4: Room map with vehicle markers
- [ ] Task 5: Room hub strip plus alert strip (done)

### Checkpoint: Room

- [ ] `pnpm lint` green in shipped files (4 pre-existing scaffold errors remain)
- [ ] `pnpm build` green
- [ ] Queue click and marker click open the identical drawer shell
- [ ] Poll tick re-renders changed rows only (profiler)

### Phase 3: Drawer Intelligence

- [ ] Task 6: Drawer custody tab (done)
- [ ] Task 7: Drawer risk tab with SHAP waterfall
- [ ] Task 8: Drawer remediate tab with Pareto approve (done)

### Checkpoint: Drawer

- [ ] `pnpm lint` green in shipped files (4 pre-existing scaffold errors remain)
- [ ] `pnpm build` green
- [ ] Approve completes without leaving `/`
- [ ] Demo 2 minute script steps 1 to 5 run with zero navigation

### Phase 4: Network Atlas

- [ ] Task 9: Network page ranking plus hubs plus carbon (done)

### Checkpoint: Network

- [ ] `pnpm lint` green in shipped files (4 pre-existing scaffold errors remain)
- [ ] `pnpm build` green
- [ ] Carrier row click opens drawer when a waybill is referenced

### Phase 5: Copilot Shell and Cleanup

- [ ] Task 10: Copilot shell with honest empty state (done)
- [ ] Task 11: Delete dead routes, rewrite deep link

### Checkpoint: Complete

- [ ] `pnpm lint` green in shipped files (4 pre-existing scaffold errors remain)
- [ ] `pnpm build` green
- [ ] No `/operations`, `/optimize`, `/alerts` page remains (deleted, next.config redirects 307)
- [ ] Zero em dash, zero gradient text, zero emoji in shipped strings (grep verified)
- [ ] Bundle: dead routes removed from manifest, numeric measure deferred to live backend session

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Drawer scope creep into second optimizer page | High | Remediate tab reuses jobs contract, no new endpoint |
| Map marker remount kills 60fps | High | `setLatLng` on instances, cap 50, profiler check per task |
| Poll storm on tab focus | Med | `revalidateOnFocus: false`, `dedupingInterval`, network tab check |
| Bundle exceeds budget with Leaflet plus Recharts | Med | Dynamic `ssr: false` kept, measure after Task 5 |
| Copilot backend missing at ship time | Low | Honest empty state, no mock chat |

## Open Questions

- Copilot visible with empty state, or hidden until Task 11 lands.
- New Shipment as fourth nav item or header button in the room.
- Bundle budget 180KB gzipped still realistic, remeasure after Task 5.
