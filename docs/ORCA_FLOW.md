# ORCA Frontend Flow

Status: rancangan, belum dieksekusi. Tree masih struktur lama 6 page.
Dokumen ini mengunci arah sebelum satu file UI pun diubah.

## Design Read

Dense operations dashboard for dispatchers first, demoable by managers second.
Bloomberg Terminal and Palantir Command Center language. Blibli BLUE is the
brand authority. One rule governs everything: one order is one work row, and
the courier never gets a page of its own.

Anti slop: no gradient text, no em dash in any visible string, no emoji,
one accent per screen (Blibli blue `#0095DA`), status always text plus icon,
tabular numerals in cockpit views.

## Current Map (as Built)

| Route | File | Fetches | Problem |
|---|---|---|---|
| `/` | `app/page.tsx` | `/analytics/carbon` (30s) | Home shows carbon analytics, not dispatcher work. Wrong home. |
| `/operations` | `app/operations/page.tsx` | `/shipments/active` infinite (15s), `/alerts/recent` (15s), `/analytics/hubs` (15s) | Real work lives here, but actions do not. Detail links navigate away to `/shipments/[id]`. |
| `/optimize` | `app/optimize/page.tsx` | `/optimize/vehicles`, `/hubs/`, `/shipments/active`, POST `/optimize/route` | Standalone sandbox. Dispatcher must memorize an ID in operations, retype waypoints here. |
| `/alerts` | `app/alerts/page.tsx` | `/alerts/recent` (15s) | Duplicates the operations banner. Acknowledge is local state only, never persisted. |
| `/shipments/new` | `app/shipments/new/page.tsx` | `/hubs/`, POST `/shipments/` | The one page that deserves to stay standalone. Success redirects to detail page. |
| `/shipments/[id]` | `app/shipments/[id]/page.tsx` | `/shipments/{id}`, `/prediction` (30s) | Intelligence locked behind navigation. Every investigation is a round trip. |

Sidebar (`components/app-sidebar.tsx`) still lists 5 items: Analytics (Home),
Operations, Add Shipment, Route Optimizer, Alerts. This sidebar is replaced
in the target below.

## Target IA

| Route | Status | Role |
|---|---|---|
| `/` | Reshape | Live Situation Room. Only working screen. |
| `/network` | New | Network and Carrier Atlas. Read only analytics. |
| `/copilot` | New | Ops Copilot. Chat plus approval cards. Shell first, wired at Task 11. |
| `/shipments/new` | Keep | Manual entry form. Success opens the drawer, not a detail page. |
| `/shipments/[id]` | Reshape | Deep link only. Renders room plus open drawer, never a separate detail UI. |
| `/operations` | Delete | Redirect to `/`. |
| `/optimize` | Delete | Redirect to `/` with drawer open on Remediate tab. Manual sandbox moves into the drawer. |
| `/alerts` | Delete | Banner plus drawer absorb it. Acknowledge persists via API. |

Sidebar target is 3 items: Situation Room (`/`), Network Atlas (`/network`),
Ops Copilot (`/copilot`). Plus a header button for New Shipment, not a nav item.

## Page Spec: `/` Live Situation Room

Question answered: which order is critical right now, what proves it, what fixes it.

Layout, single screen, three zones:

```
Alert strip (one row, dismissible, red only when risk at or above 70)
Risk queue (left) | Map (center) | Hub strip (right)
```

Risk queue:

- Source: `GET /shipments/active?limit=50` via `useSWRInfinite`, 15s budget,
  `keepPreviousData`, stable keys from `shipment.id`.
- Columns: AWB plus toko plus customer zone, carrier locked plus active leg,
  ETA plus SLA deadline, risk badge (text plus icon), custody dot (linked or gap).
- Sort risk desc default. Search filters loaded pages locally via `useMemo`,
  never refetches. Click row opens the drawer, no navigation.
- States: skeleton rows on load, "No active shipments found" on empty,
  token error inline, 429 retry inline, "N/A" on missing fields.

Map:

- Leaflet via dynamic import, `ssr: false`. Tiles OSM. Fit bounds on room enter.
- Markers: one per active vehicle, max 50, virtualized. Icon per `vehicle_type`
  with lucide glyphs inside `L.divIcon` (Bike for `scooter_electric`, Car for
  `van_diesel`, Truck for truck classes). Border tone carries risk tier, label
  carries stop order plus AWB short id. Never color alone.
- Position: client dead reckoning interpolation along `route_geometry`
  polyline between scan milestones, labeled estimated, 60fps, synced on 3s
  delta poll with structural sharing. Markers move via `setLatLng` on existing
  instances, never remount.
- Click marker opens the same drawer as queue click. Same store, same tabs.

Hub strip:

- Source: `GET /analytics/hubs`, 15s. Nine hubs, congestion badge each.
- Click hub filters the queue locally. Full table moves to `/network`.

Files: reshape `app/page.tsx` from carbon content to room content, extend
`components/maps/route-map.tsx` with vehicle markers, new `store/waybill.ts`
(Zustand selected id plus open and close), new `components/waybill/drawer.tsx`.

## Page Spec: `/network` Network and Carrier Atlas

Question answered: which partner is late, where is the bottleneck, what is our emission.

Layout, two zones:

```
Carrier ranking (left) | Hub bottleneck plus carbon (right)
```

- Carrier ranking: `GET /analytics/carriers`, 30s. Trust lowest first per PRD
  section 16 contract. Row click opens the drawer when the row references a
  waybill, else expands inline service detail.
- Hub bottleneck: `GET /analytics/hubs`. Congestion badge per hub, dwell time,
  inbound volume. Read only.
- Carbon: `GET /analytics/carbon`, 30s, moved from current `/`. Total, by day,
  by vehicle, CSV export kept. GLEC version label shown from response.
- No actions here except the drawer. No optimize form. No alert management.

Files: new `app/network/page.tsx`, reuse ranking, hub, and carbon components
lifted from current `/` and `/operations` tab.

## Page Spec: `/copilot` Ops Copilot

Question answered: why is this risky, and do you approve the fix.

Layout: chat thread left, context panel right.

- Backend pending Task 11 (`POST /agent/ask`, `POST /agent/interrupts/{id}/resolve`).
  Until then this route ships as an honest empty state, not mock chat.
- When wired: grounded answers with DB quotes, approval cards for notify,
  reroute, escalate with approve, edit, reject plus dispatcher session token.
  Every decision writes to `agent_note.tool_calls`.
- Context panel lists referenced waybills. Click opens the drawer, no navigation.

Files: new `app/copilot/page.tsx`, new `components/copilot/` thread and card
components at wiring time only.

## Supporting Route: `/shipments/new`

Kept standalone. Form fields match `POST /shipments` contract. On success,
open the drawer for the created id instead of pushing to a detail page.
Cancel returns to `/`.

## Deep Link: `/shipments/[id]`

No dedicated UI. Route renders the room with the drawer open for the id.
Shareable URL preserved, single UI source preserved.

## Waybill Drawer (Not a Page)

Mounted once at root layout. Opened via Zustand from queue row, map marker,
alert banner, carrier row, or copilot context. Same drawer everywhere.

```
Slide over right, 480px
Header: AWB plus risk badge plus locked carrier plus acknowledge button
Tab 1 Custody: leg 1 to N timeline, carrier plus run plus scan pair per leg,
  red gap on custody_gap, estimated position labeled estimated
Tab 2 Risk drivers: SHAP waterfall from GET /shipments/{id}/prediction,
  fetched on demand when the tab opens, never prefetched
Tab 3 Remediate: 3 Pareto cards (fastest, balanced, eco_saver) with
  Approve and Dispatch. POST /optimize/jobs then poll inline until done.
Footer: notify courier and escalate hand off to copilot approval flow
```

Contracts used: `GET /shipments/{id}/custody`, `GET /shipments/{id}/prediction`,
`POST /optimize/jobs` plus poll, `POST /alerts/{id}/acknowledge`.
Acknowledge persists in DB, banner and queue update via `mutate`, no reload.

## Map Marker Spec

- One icon family (lucide) inside `L.divIcon`. No emoji. Sanitize every label
  interpolated into icon HTML.
- `scooter_electric`: Bike glyph, non toll routes preferred, drawer shows
  a small badge when routing avoided toll.
- `van_diesel`: Car glyph, standard costing.
- Truck classes: Truck glyph, toll aware costing.
- Risk tone on border plus text label. Permanent tooltips capped at visible
  set. Non visible markers drop labels first, then cluster by hub.

## Intelligence Placement Matrix

| Backend output | Surfaces in | Never in |
|---|---|---|
| `sla_risk_score` | Queue badge, marker border, drawer header, alert strip | Map tile, sidebar |
| SHAP contributions | Drawer Risk tab only, on demand | Queue cells, tooltips |
| Pareto 3 profiles | Drawer Remediate tab only | Standalone page |
| Custody timeline plus gaps | Drawer Custody tab, queue custody dot | Analytics charts |
| Carrier trust | Network ranking, drawer header carrier line | Queue sort key |
| Carbon totals | Network carbon block | Room queue |
| Agent answers plus approvals | Copilot thread plus cards | Drawer footer actions |

## Endpoint Contract (PRD Section 16, Frozen)

| Method and path | Used by | Polling |
|---|---|---|
| `GET /shipments/active` | Room queue | 15s infinite |
| `GET /shipments/{id}` | Drawer header, deep link | On open only |
| `GET /shipments/{id}/prediction` | Drawer Risk tab | On tab open only |
| `GET /shipments/{id}/custody` | Drawer Custody tab | On open only |
| `POST /shipments/` | New form | Mutation |
| `POST /optimize/jobs`, `GET /optimize/jobs/{id}` | Drawer Remediate tab | Submit then poll to done |
| `GET /analytics/carriers` | Network ranking | 30s |
| `GET /analytics/hubs` | Room strip plus network | 15s |
| `GET /analytics/carbon` | Network carbon | 30s |
| `GET /alerts/recent` | Room strip | 15s |
| `POST /alerts/{id}/acknowledge` | Drawer header, strip | Mutation plus `mutate` |
| `GET /hubs/` | Room map origins, new form | Stale while revalidate |
| `GET /optimize/vehicles` | Drawer Remediate vehicle select | Stale while revalidate |
| `POST /agent/ask`, `POST /agent/interrupts/{id}/resolve` | Copilot | On send, Task 11 |

## Demo 2 Minute Script

1. Room loads: alert strip shows one high risk AWB, queue sorted risk desc.
2. Click the top row. Drawer opens on Custody: 3 legs, one red gap, carrier
   locked per leg, position labeled estimated.
3. Switch to Risk tab. SHAP waterfall names hub dwell and weather as drivers.
4. Switch to Remediate. Three cards: fastest, balanced, eco_saver with time,
   cost, CO2, risk. Click Approve on balanced.
5. Job polls inline to done. Banner confirms. Drawer closes. Queue row risk
   badge updates via SWR without reload.
6. Open Network. Carrier ranking shows the late partner at rank one.
   Carbon total matches the GLEC label.

Zero page navigations between step 1 and step 5.

## Migration Slices (Build Order)

1. Shell: sidebar 3 items plus redirects for deleted routes. Old pages stay
   mounted, no visual change yet.
2. Store plus empty drawer shell: open and close from queue rows only.
3. Room: move queue and banner from `/operations`, add hub strip, delete
   carbon content from `/` (moved to network spec, built later).
4. Drawer tabs: custody, then risk, then remediate. Each tab ships with its
   contract test against live backend.
5. Network page: ranking plus hubs plus carbon in one read only screen.
6. Copilot shell with honest empty state. Wired at Task 11.
7. Delete `/operations`, `/optimize`, `/alerts` pages. Deep link rewrite for
   `/shipments/[id]`. Measure `pnpm build` bundle after slice 3.

## Acceptance

- Queue click and marker click open the identical drawer.
- Remediate approve completes without leaving `/`.
- No standalone optimizer, alert, or detail page remains in nav or code.
- Polling budgets hold under tab focus storm and slow 3G.
- `pnpm lint` and `pnpm build` green. Rendering doc profiler checks pass:
  one poll tick re-renders changed rows only, keystroke never re-renders map.
- Zero em dash, zero gradient text, zero emoji in shipped strings.

## Not Doing

- Realtime transport in this refactor. Default stays SWR polling (compose self
  host, no serverless limits, so the call is purely on need). SSE on top of
  SWR when one way push proves better; WebSocket only for real two way needs.
  Either way with proof plus strict pre deploy tests.
- New visual language or design system swap. BLUE plus shadcn stays.
- Frontend unit test suite. Barred by `AGENTS.md` without explicit approval.
- Contract changes in `lib/api.ts`. PRD section 16 stays frozen.
- POD photo capture or settlement flows. Marketplace layer, out of scope.

## Open Questions

- Copilot visible with empty state, or hidden until Task 11 lands.
- New Shipment as fourth nav item or header button in the room.
- Bundle budget 180KB gzipped remeasured after slice 3, still realistic
  with Leaflet plus Recharts plus drawer.
