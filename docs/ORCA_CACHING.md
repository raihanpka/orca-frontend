# ORCA Frontend Caching

## Ownership

SWR owns all polling data. Zustand owns client state only (drawer selection,
filters, acknowledged ids). No fetch lives inside components except through
the single `apiFetch` client in `lib/api.ts`, which injects `X-API-Token`.

## Key Map

- `/shipments/active?limit=50` plus cursor pages: risk queue, 15s budget
- `/alerts/recent`: alert strip, 15s budget
- `/analytics/hubs`: hub health, 15s budget
- `/analytics/carbon?date_from=`: carbon analytics, 30s budget
- `/analytics/carriers`: carrier ranking, 30s budget
- `/shipments/{id}` plus `/prediction`: drawer detail, 30s budget, on demand only
- `/hubs/`, `/optimize/vehicles`: reference data, stale while revalidate

## Rules

- One key string per resource. Never build the same URL two ways.
- `dedupingInterval` set on every key. Identical requests inside the window
  share one network call.
- `revalidateOnFocus: false` on queue, marker, and alert keys. Tab focus
  must not trigger a request storm.
- `keepPreviousData: true` on paginated and filtered views. Old rows stay
  visible while the next page loads.
- `fallbackData` for alerts and reference lists so first paint never flashes empty.
- `refreshInterval` follows the budgets above. Markers poll deltas at 3s,
  never full refetch.
- Mutations (acknowledge, dispatch, optimize submit) call `mutate` on the
  affected key instead of refetching the world.
- `apiFetch` aborts at 120s via AbortController. Slow requests die loudly,
  never hang silently.
- Rate limit (429) shows a retry prompt inline. Layout never breaks.

## Next.js Layer

- `next.config.ts` sets `Cache-Control` per asset class. Guide assets are
  immutable for 3 months. Logos use stale while revalidate for 1 week.
  Everything else revalidates immediately.
- `output: standalone` keeps the container lean. `compress: true`,
  `poweredByHeader: false`, `reactStrictMode: true`.
- `optimizePackageImports` covers lucide-react, date-fns, clsx,
  tailwind-merge, and recharts.
- Leaflet and Recharts stay behind dynamic import with `ssr: false`.
  Map and chart code never enters the first paint bundle.
- Images prefer AVIF then WebP. Remote patterns stay allowlisted.

## Verification

- Open devtools network tab, focus the tab repeatedly. Request count stays flat.
- Throttle to slow 3G. Skeletons match layout shape, no spinner discs.
- Paginate the queue. Previous rows persist, no flash, no jump.
- Kill the API. Screens show retry prompts, layout holds, no blank page.
