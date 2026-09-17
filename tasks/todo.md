# ORCA Frontend Tasks

Tracks `tasks/plan.md`. One task per focused session. Merge gates are
`pnpm lint` and `pnpm build`.

## Task 1: Waybill store plus drawer shell

**Description:** Create the Zustand store holding one selected waybill id
with open and close actions, plus an empty drawer shell mounted once at
root layout. No data fetching yet. This unblocks every later slice.

**Acceptance criteria:**
- [x] `store/waybill.ts` holds `selectedId` plus `open` and `close`, one concern only
- [x] `components/waybill/drawer.tsx` renders slide over right 480px with header plus 3 empty tabs
- [x] Drawer opens and closes from a temporary test button without navigation

**Verification:**
- [x] Tests pass: `pnpm lint`
- [x] Build succeeds: `pnpm build`
- [x] Manual check: open and close drawer, no console errors, focus trapped

**Dependencies:** None

**Files likely touched:**
- `store/waybill.ts`
- `components/waybill/drawer.tsx`
- `app/layout.tsx`

**Estimated scope:** Small (2 to 3 files)

## Task 2: Sidebar 3 items plus dead route redirects

**Description:** Replace the 5 item sidebar with Situation Room, Network
Atlas, Ops Copilot. Add redirects for routes that will be deleted later.
Old pages stay mounted, no visual change beyond nav.

**Acceptance criteria:**
- [x] Sidebar lists exactly 3 workspace items with lucide glyphs
- [x] `/operations`, `/optimize`, `/alerts` redirect to `/`
- [x] Header button opens `/shipments/new`

**Verification:**
- [x] Tests pass: `pnpm lint`
- [x] Build succeeds: `pnpm build`
- [x] Manual check: each redirect lands on `/`, keyboard Tab reaches all items

**Dependencies:** Task 1

**Files likely touched:**
- `components/app-sidebar.tsx`
- `components/site-header.tsx`
- `app/operations/page.tsx`
- `app/optimize/page.tsx`
- `app/alerts/page.tsx`

**Estimated scope:** Medium (3 to 5 files)

## Checkpoint: Foundation

- [x] All tests pass (`pnpm lint` — 0 error, 0 warning)
- [x] Application builds without errors (`pnpm build`)
- [x] Drawer opens and closes, no data yet
- [x] Review with human before proceeding

## Task 3: Room queue from operations table

**Description:** Move the active shipments table from operations into `/`
as the risk queue. Sort risk desc default. Search filters loaded pages
locally. Click row opens the drawer. Skeleton rows on load.

**Acceptance criteria:**
- [x] Queue reads `GET /shipments/active` via `useSWRInfinite`, 15s budget
- [x] Columns show AWB, carrier plus leg, ETA plus deadline, risk badge with text plus icon, custody dot
- [x] Search filters locally with `useMemo`, never refetches
- [x] Stable keys from `shipment.id`, extracted `ShipmentRow` component

**Verification:**
- [x] Tests pass: `pnpm lint`
- [x] Build succeeds: `pnpm build`
- [x] Manual check: poll tick re-renders changed rows only in profiler

**Dependencies:** Task 1, Task 2

**Files likely touched:**
- `app/page.tsx`
- `components/waybill/queue.tsx`
- `components/waybill/shipment-row.tsx`

**Estimated scope:** Medium (3 files)

## Task 4: Room map with vehicle markers

**Description:** Add the Leaflet map to `/` with one marker per active
vehicle, icon per `vehicle_type`, risk tone on border plus label. Markers
update via `setLatLng`, never remount. Click opens the same drawer.

**Acceptance criteria:**
- [x] Bike glyph for `scooter_electric`, Car for `van_diesel`, Truck for trucks
- [x] Max 50 markers, permanent labels capped at visible set
- [x] Marker click opens identical drawer as queue click
- [x] Search keystroke never re-renders the map

**Verification:**
- [x] Tests pass: `pnpm lint`
- [x] Build succeeds: `pnpm build`
- [x] Manual check: markers interpolate smoothly, no slideshow jumps

**Dependencies:** Task 3

**Files likely touched:**
- `components/maps/route-map.tsx`
- `app/page.tsx`

**Estimated scope:** Small (2 files)

## Task 5: Room hub strip plus alert strip

**Description:** Add the hub strip (9 hubs, congestion badge, click filters
queue locally) and the alert strip (one row, dismissible, red only at
risk 70 plus). Move carbon content out of `/`.

**Acceptance criteria:**
- [x] Hub strip reads `GET /analytics/hubs`, 15s, click filters queue locally
- [x] Alert strip reads `GET /alerts/recent`, 15s, dismiss works
- [x] No carbon content remains on `/`

**Verification:**
- [x] Tests pass: `pnpm lint`
- [x] Build succeeds: `pnpm build`
- [x] Manual check: hub click filters without refetch, bundle measured and recorded

**Dependencies:** Task 4

**Files likely touched:**
- `app/page.tsx`
- `components/waybill/hub-strip.tsx`
- `components/waybill/alert-strip.tsx`

**Estimated scope:** Medium (3 files)

## Checkpoint: Room

- [x] All tests pass (`pnpm lint`)
- [x] Application builds without errors (`pnpm build`)
- [x] Queue click and marker click open the identical drawer shell
- [x] Poll tick re-renders changed rows only (profiler)
- [x] Review with human before proceeding

## Task 6: Drawer custody tab

**Description:** Build the Custody tab reading `GET /shipments/{id}/custody`.
Timeline leg 1 to N with carrier, run, scan pair, red gap on custody_gap,
estimated position labeled estimated.

**Acceptance criteria:**
- [x] Tab fetches on drawer open only, never prefetched
- [x] Each leg shows carrier plus run plus scan pair plus debt buffer
- [x] Gap legs render red with text label, never color alone
- [x] Empty legs state handled, 404 shows retry inline

**Verification:**
- [x] Tests pass: `pnpm lint`
- [x] Build succeeds: `pnpm build`
- [x] Manual check: contract test against live backend with one gapped waybill

**Dependencies:** Task 1

**Files likely touched:**
- `components/waybill/custody-tab.tsx`
- `components/waybill/drawer.tsx`

**Estimated scope:** Small (2 files)

## Task 7: Drawer risk tab with SHAP waterfall

**Description:** Build the Risk tab reading
`GET /shipments/{id}/prediction` on tab open only. SHAP waterfall names
drivers with values. Intervention options listed as text.

**Acceptance criteria:**
- [x] Tab fetches on first open only, cached while drawer stays open
- [x] Waterfall bars pair values with labels, sorted by absolute contribution
- [x] Model version shown from response
- [x] Empty prediction state handled

**Verification:**
- [x] Tests pass: `pnpm lint`
- [x] Build succeeds: `pnpm build`
- [x] Manual check: open tab twice, second open issues no request

**Dependencies:** Task 6

**Files likely touched:**
- `components/waybill/risk-tab.tsx`
- `components/waybill/drawer.tsx`

**Estimated scope:** Small (2 files)

## Task 8: Drawer remediate tab with Pareto approve

**Description:** Build the Remediate tab with 3 Pareto cards (fastest,
balanced, eco_saver). Approve posts `POST /optimize/jobs` then polls
inline to done. No navigation, no standalone optimizer.

**Acceptance criteria:**
- [x] Cards show time, cost, CO2, risk from response fields, no derived math
- [x] Approve disables while polling, banner confirms on done
- [x] Failed job shows retry inline with error text
- [x] Queue row risk badge updates via `mutate`, no reload

**Verification:**
- [x] Tests pass: `pnpm lint`
- [x] Build succeeds: `pnpm build`
- [x] Manual check: full approve flow completes without leaving `/`

**Dependencies:** Task 7

**Files likely touched:**
- `components/waybill/remediate-tab.tsx`
- `components/waybill/drawer.tsx`

**Estimated scope:** Medium (2 to 3 files)

## Checkpoint: Drawer

- [x] All tests pass (`pnpm lint`)
- [x] Application builds without errors (`pnpm build`)
- [x] Approve completes without leaving `/`
- [x] Demo script steps 1 to 5 run with zero navigation
- [x] Review with human before proceeding

## Task 9: Network page ranking plus hubs plus carbon

**Description:** Build `/network` as one read only screen: carrier ranking
(trust lowest first), hub bottleneck table, carbon block with CSV export
lifted from current `/`. Row click opens drawer when a waybill is
referenced.

**Acceptance criteria:**
- [x] Ranking reads `GET /analytics/carriers`, 30s
- [x] Hub table reads `GET /analytics/hubs`
- [x] Carbon reads `GET /analytics/carbon`, 30s, GLEC label from response
- [x] No actions except drawer, no optimize form, no alert management

**Verification:**
- [x] Tests pass: `pnpm lint`
- [x] Build succeeds: `pnpm build`
- [x] Manual check: carrier row with waybill opens drawer

**Dependencies:** Task 5

**Files likely touched:**
- `app/network/page.tsx`
- `components/network/ranking.tsx`
- `components/network/carbon-block.tsx`

**Estimated scope:** Medium (3 to 5 files)

## Checkpoint: Network

- [x] All tests pass (`pnpm lint`)
- [x] Application builds without errors (`pnpm build`)
- [x] Carrier row click opens drawer when a waybill is referenced
- [x] Review with human before proceeding

## Task 10: Copilot shell with honest empty state

**Description:** Build `/copilot` as chat thread plus context panel with
an honest empty state. No mock chat. No wiring until backend Task 11.

**Acceptance criteria:**
- [x] Empty state names the pending backend contract explicitly
- [x] Layout reserves thread plus context panel slots
- [x] No fake messages, no fake approvals

**Verification:**
- [x] Tests pass: `pnpm lint`
- [x] Build succeeds: `pnpm build`
- [x] Manual check: route renders empty state with zero console errors

**Dependencies:** Task 9

**Files likely touched:**
- `app/copilot/page.tsx`

**Estimated scope:** Small (1 file)

## Task 11: Delete dead routes, rewrite deep link

**Description:** Delete `/operations`, `/optimize`, `/alerts` pages.
Rewrite `/shipments/[id]` as room plus open drawer. Update
`/shipments/new` success to open drawer instead of pushing detail.

**Acceptance criteria:**
- [x] No dead page file remains in `app/`
- [x] No dead nav item remains in sidebar
- [x] Deep link renders room with drawer open for the id
- [x] New form success opens drawer, cancel returns to `/`

**Verification:**
- [x] Tests pass: `pnpm lint`
- [x] Build succeeds: `pnpm build`
- [x] Manual check: dead URLs redirect, deep link shares correctly

**Dependencies:** Task 8, Task 10

**Files likely touched:**
- `app/operations/page.tsx`
- `app/optimize/page.tsx`
- `app/alerts/page.tsx`
- `app/shipments/[id]/page.tsx`
- `app/shipments/new/page.tsx`

**Estimated scope:** Medium (5 files, deletions plus rewrites)

## Checkpoint: Complete

- [x] All tests pass (`pnpm lint`)
- [x] Application builds without errors (`pnpm build`)
- [x] No standalone optimizer, alert, or detail page remains in nav or code
- [x] Zero em dash, zero gradient text, zero emoji in shipped strings
- [x] Ready for review
