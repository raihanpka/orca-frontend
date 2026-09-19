# ORCA Frontend: The Definitive Architecture & Codebase Deep Dive
**AI Open Innovation Challenge 2026 - Final Stage Technical Reference**

This document is the exhaustive, definitive technical reference for the `orca-frontend` repository. It dissects every folder, configuration, UI/UX decision, networking mechanism, and state management pattern implemented for the Blibli Control Tower.

---

## 1. Architectural Paradigm & Tech Stack
The ORCA Frontend is a **Real-Time Control Tower** built on the paradigm of **Management by Exception**.

### Core Stack
*   **Framework:** Next.js 16 (App Router) powered by React 19. Utilizes Server Components for initial shell rendering and Client Components for geospatial mapping and AI reactivity.
*   **Styling:** Tailwind CSS v4 alongside `shadcn/ui`. Class merging is handled via `clsx` and `tailwind-merge` in `lib/utils.ts`.
*   **Data Fetching:** SWR (Stale-While-Revalidate) for intelligent polling, caching, and optimistic mutations.
*   **State Management:** Zustand for lightweight, un-opinionated global state (preventing massive prop-drilling).
*   **Mapping:** Leaflet & `react-leaflet`.
*   **Tooling:** `pnpm` for package management, enforced strict ESLint (no `any` types), and Turbopack for fast builds.

```mermaid
flowchart TD
    Backend[ORCA Core Backend] -->|REST Polling (15s)| SWR[(SWR Global Cache)]
    Backend -->|SSE Stream (Instant)| Hook[hooks/use-live-stream.ts]
    
    Hook -->|Optimistic Cache Mutation| SWR
    
    SWR --> UI_Metrics[Dashboard Metrics / KPI]
    SWR --> UI_Map[Leaflet Maps]
    SWR --> UI_List[Sidebar Shipment List]
    
    UI_Map -->|Set Active ID| Zustand[(Zustand Stores)]
    Zustand --> UI_Sidebar[Waybill Detail Drawer]
    Zustand --> Copilot[Floating AI Copilot]
    
    classDef state fill:#f9f,stroke:#333,stroke-width:2px;
    class SWR,Zustand state;
```

---

## 2. Exhaustive Directory Breakdown

### 2.1 Configuration & Tooling (Root)
*   `.env.local`: Manages environment variables.
    *   `NEXT_PUBLIC_API_BASE`: Points to the ORCA Core gateway.
    *   `NEXT_PUBLIC_API_TOKEN`: Authenticates all outgoing requests.
    *   `NEXT_PUBLIC_POLL_INTERVAL_MS`: Controls SWR's background polling cadence (defaults to 15,000ms).
*   `eslint.config.js`: Enforces strict TypeScript rules, ensuring zero `any` types and maintaining codebase health.

### 2.2 `/app` (Routing & Layout)
*   **`layout.tsx`**: The root HTML shell. Configures fonts (Inter/Geist) and sets up the root layout for the dashboard.
*   **`page.tsx`**: The main Control Tower aggregator. It imports the Metrics row, the interactive Map, the Sidebar List, and the AI Copilot, arranging them in a responsive CSS Grid.

### 2.3 `/components/waybill` (Logistics Domain UI)
*   **`metrics.tsx`**: Renders executive KPI cards. Notably highlights **"Avoided SLA Penalties"**, translating AI interventions into direct financial ROI for business stakeholders.
*   **`waybill-list.tsx`**: Displays active shipments. Implements **Management by Exception** by aggressively sorting shipments so that High-Risk SLAs (Red) always appear at the absolute top of the queue.
*   **`room-map.tsx` (Intelligent Pre-fetching UX)**:
    This is one of the frontend's most significant UX innovations, eliminating the 1-2 second network lag when clicking a courier on a map to see their precise road route.

    ```mermaid
    sequenceDiagram
        participant Browser
        participant UI as RoomMap
        participant API as Next.js API / Backend
        
        Browser->>UI: Render active high-risk couriers
        Note over UI,API: Silent Background Process (useEffect)
        UI->>UI: Calculate Origin & Destination
        UI->>API: fetch(routeURL) [Pre-fetch]
        API-->>Browser: Save OSRM Polyline to Browser HTTP Cache
        
        Note over Browser,UI: User Clicks Courier Marker
        UI->>Browser: useSWR(routeURL)
        Browser-->>UI: INSTANT return from cache
        UI->>UI: Draw precise road path smoothly
    ```

### 2.4 `/components/maps` (Geospatial Visualization)
*   **`route-map.tsx`**: The core `react-leaflet` renderer.
    *   Translates vehicle types into custom SVG icons (Vans, Bikes).
    *   Colors markers based on SLA risk (Emerald, Amber, Red).
    *   **Dashed-Line Fallback**: If OSRM routing data is completely missing or the network is offline, it falls back to a dashed-line placeholder. This maintains visual feedback (preventing the UI from feeling frozen) while background retries occur.

### 2.5 `/components/floating-copilot.tsx` (AI Agent UI)
Connects to the backend LangChain agent via SSE. It parses the custom JSON event stream to render rich, interactive blocks:
1.  **"Thinking" State**: Animated indicators of LLM processing.
2.  **Tool Call Cards**: Visual blocks proving the AI is reading the actual TimescaleDB or checking weather APIs, fostering user trust.
3.  **Human-in-the-Loop (HITL)**: Renders Quick Action buttons (e.g., "Approve Reroute"). Clicking it resolves the backend interrupt, granting final authority to the human dispatcher.

### 2.6 `/hooks` & `/lib` (Data & Networking)
*   **`/lib/api.ts`**: The centralized API client. It intercepts all SWR fetches to automatically inject the `NEXT_PUBLIC_API_TOKEN`. It provides a centralized place to handle 401 Unauthorized or 429 Rate Limiting global errors.
*   **`/lib/leaflet-guard.ts`**: A crucial Next.js SSR hack. Prevents `window is not defined` crashes by ensuring Leaflet is dynamically imported only on the client side.
*   **`use-live-stream.ts` (Zero-Latency Perception)**:
    This hook powers the map's instantaneous updates without hammering the backend with HTTP requests or heavy WebSockets.

    ```mermaid
    flowchart LR
        Backend -->|SSE: prediction.updated| Hook[use-live-stream]
        Hook -->|mutate(key, data, revalidate: false)| SWR[SWR Local Cache]
        SWR -->|React Re-render| MapMarker[Marker turns Red Instantly]
    ```
    When an SLA risk worsens due to traffic, the SSE ping bypasses the standard 15-second SWR polling cycle. The hook intercepts the payload and mutates the SWR local memory directly, causing the map marker to change color immediately.

### 2.7 `/store` (Global State Management)
Utilizes Zustand with a strict "One Concern per Store" philosophy to prevent unnecessary React re-renders.
*   **`useWaybill.ts`**: Manages the globally selected `waybillId`. Allows the Map marker clicks and Sidebar list clicks to remain perfectly synced without massive prop-drilling through `page.tsx`.
*   **`useCopilot.ts`**: Manages the open/closed state of the Floating Copilot and stores the conversational message history locally.

---

## 3. Handling Edge Cases & Resiliency
The frontend guarantees a resilient UX under adverse network conditions:
*   **Loading State**: Elegant Skeleton rows block layout shifts (Cumulative Layout Shift prevention).
*   **Empty State**: Clear empty states ("No active shipments found") rather than rendering broken, zero-height tables.
*   **Network Failure & Retries**: If the SWR polling API fails, SWR automatically utilizes `keepPreviousData: true` so the screen never blanks out. It applies **exponential backoff retries** in the background, prompting the user with a subtle non-blocking notification if the outage persists.
