# ORCA Frontend Rendering

## Mental Model

React renders in two passes: render (pure, cheap to repeat) and commit
(DOM writes, expensive). Every rule below exists to keep the commit pass
small while SWR polls in the background. Data freshness is a data layer
concern. DOM churn is a rendering concern. Never fix one by breaking the other.

## Ownership

- SWR owns remote data and its cache. Zustand owns client state only
  (drawer selection, filters, acknowledged ids).
- Container components fetch. Presentational components render.
  A component that calls `useSWR` never formats a row.
- All fetches go through `apiFetch` in `lib/api.ts`. No ad hoc fetch
  inside components.

## Reconciliation

React diffs the virtual DOM and patches only what changed. Help it:

- Stable keys from data ids (`shipment.id`, `hub.hub_id`, `alert.id`).
  Never use array index as key on live lists. Index keys turn one row
  update into a full list re-render.
- Keep row components small so a risk score change reconciles one row,
  not the table. Extract `ShipmentRow` before optimizing anything else.
- `React.memo` only on leaf rows with stable props, and only after
  measuring. Memo on unstable props (inline objects, fresh closures)
  costs more than it saves.
- `useMemo` for derived lists (filter, sort, paginate). The queue sorts
  and filters on every poll tick without it.
- `useCallback` for handlers passed to memoized children. A fresh closure
  per render defeats the memo it feeds.

## State Placement

- State lives as low as possible. Search text lives in the queue header,
  not the page root. A keystroke must not re-render the map.
- `useSWRInfinite` pages append. Filters derive from loaded pages with
  `useMemo`, never by refetching.
- `keepPreviousData` on paginated views. Old rows stay mounted while the
  next page loads, so React reconciles a diff instead of a blank mount.
- Drawer selection is a single id in Zustand. Opening the drawer mounts
  one subtree, never re-renders the queue or the map.

## Commit Phase

- No layout reads inside render. Measure in `useLayoutEffect` only when
  the map must fit bounds, then write once.
- Leaflet markers update via `setLatLng` on existing marker instances,
  never by remounting `<Marker>`. Remount resets animation state and
  drops 60fps interpolation to slideshow.
- Permanent `<Tooltip>` per marker is a DOM cost. Cap permanent labels
  to the visible set (top 50 waybills max, virtualized).
- `L.divIcon` HTML strings bypass React. Sanitize every interpolated
  label before it reaches the icon template.
- Recharts renders SVG per data point. Cap scatter points, memoize
  `chartData`, and never pass fresh config objects per render.

## Effects

- One effect, one job. Polling belongs to SWR options, not `useEffect`.
- `useEffect` for prefetch (next SWR page near scroll end) and map
  viewport sync only. Both need cleanup functions.
- Never `window.addEventListener("scroll")`. Use IntersectionObserver
  or SWR builtins. Scroll listeners fire per frame and re-render per fire.
- StrictMode double invokes effects in dev. Handlers passed to `setState`
  inside updaters must be pure. Side effects belong in event handlers.

## Server and Client Boundary

- Pages are Server Components by default. Interactivity is an isolated
  leaf with `"use client"` at the top (map, queue table, drawer, charts).
- Leaflet and Recharts stay behind dynamic import with `ssr: false`.
  Map and chart code never enters the first paint bundle.
- Server renders the shell and skeletons. Client hydrates the live parts.
  A hydration mismatch on polled data is a bug, not a warning to ignore.

## Verification

- React DevTools profiler: one poll tick re-renders changed rows only.
  Whole table flash on every tick is a fail.
- Search keystroke: map does not re-render. Queue filters locally.
- Paginate: previous rows persist, no flash, no scroll jump.
- Throttle to slow 3G: skeletons match layout shape, no spinner discs.
- Kill the API: retry prompts inline, layout holds, no blank page.
- `pnpm lint` and `pnpm build` stay green. A failing build blocks merge.
