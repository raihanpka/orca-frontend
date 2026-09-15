# ORCA Frontend Foundation

## Design Read

Reading this as: dense operations dashboard for dispatchers and ops managers, with a Bloomberg Terminal and Palantir Command Center language, leaning toward Blibli BLUE as the brand authority and Tailwind 4 plus shadcn as the build material.

## Dials

- DESIGN_VARIANCE: 4 (predictable, cockpit symmetry, one asymmetric moment max)
- MOTION_INTENSITY: 3 (static with intent, transitions only, skeleton states)
- VISUAL_DENSITY: 9 (cockpit, tabular numerals, 1px dividers, no decorative cards)

## Brand Authority

Blibli BLUE (https://blue.blibli.com/blue3/) is the single source of truth for
brand expression. shadcn and Tailwind are build material only, never the visual
direction.

- Primary action blue `#0095DA` (Blibli primary, confirmed in `public/logo.svg`)
- Deep navy `#277091` and ink `#1E4E64` (from `public/logo.svg` gradient stack)
- Kanit is the Blibli headline voice. Geist stays for body and data only.

## Anti Slop Rules

- No gradient text. Ever.
- No em dash in any visible string. Use commas, periods, or parentheses.
- No emoji in code, markup, or visible text. Use lucide-react glyphs.
- No Inter as display face. Kanit for headlines, Geist for body, Geist Mono for numbers.
- No pure black (`#000000`). Ink is `#1E4E64`, surfaces stay neutral.
- No AI purple glow, no neon shadows, no glassmorphism by default.
- One accent per screen: Blibli blue. Risk red only for semantic risk state.
- Status always pairs text label with icon, never color alone.
- Numbers in cockpit views use tabular numerals or Geist Mono.
- No three equal feature cards. No centered hero. No decorative marquees.

## BLUE Component Map

Blibli BLUE components map to shadcn primitives already in the tree.
Never rebuild a BLUE pattern by hand when a shadcn primitive exists.

- Button (BLUE primary, secondary, ghost) maps to `components/ui/button.tsx`
- Badge and status chip (BLUE label) maps to `components/ui/badge.tsx`
- Input, Select, Label (BLUE form) maps to `components/ui/input.tsx`,
  `components/ui/select.tsx`, `components/ui/label.tsx`
- Card container (BLUE surface) maps to `components/ui/card.tsx`
- Table (BLUE data grid) maps to `components/ui/table.tsx`
- Dialog and Sheet (BLUE overlay) maps to `components/ui/dialog.tsx`,
  `components/ui/sheet.tsx`
- Sonner toast (BLUE feedback) stays via `sonner`, text only, no emoji

## Map Markers

Vehicle markers on Leaflet use lucide glyphs inside a divIcon, never emoji.
One icon family per map. Risk tone rides on border and label, never color alone.

- `scooter_electric` uses Bike, non toll routes preferred
- `van_diesel` uses Car, standard road costing
- `truck_lt35t`, `truck_35_75t`, `truck_gt75t` use Truck, toll aware routing

## Data States

Every screen handles loading (skeleton rows matching layout shape),
empty ("No active shipments found"), unauthorized (token error),
rate limited (retry prompt without breaking layout), and partial data
("N/A" for missing fields). High risk states pair text labels with icons
and strong visual priority.

## Performance Contract

- SWR owns all polling data. No ad hoc fetch inside components.
- Polling budgets: queue 15s (`NEXT_PUBLIC_POLL_INTERVAL_MS`), markers 3s
  delta only, analytics 30s.
- `dedupingInterval` set per key so tab focus never doubles requests.
- `revalidateOnFocus: false` on high frequency keys. Focus storms are banned.
- `keepPreviousData: true` on paginated queues. No layout flash on page turn.
- `stale-while-revalidate` on reference data (`/hubs/`, `/optimize/vehicles`).
- Leaflet and Recharts load with `ssr: false` and dynamic import.
- Images use `next/image` with AVIF and WebP. `poweredByHeader` stays off.

## Verification

- `pnpm lint` and `pnpm build` are the merge gates.
- Preflight before ship: zero em dashes, zero gradient text, zero emoji,
  one accent, tabular numerals in cockpit views, skeleton states present,
  focus rings visible, contrast WCAG AA.
