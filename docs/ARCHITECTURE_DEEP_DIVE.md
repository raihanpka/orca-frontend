# ORCA Frontend: Deep Architecture & Codebase Analysis
**AI Open Innovation Challenge 2026 - Final Stage Technical Reference**

This document serves as an exhaustive technical deep dive into the `orca-frontend` repository. It is designed to provide complete visibility into the Control Tower's architecture, folder structures, mechanisms, and UX design decisions to prepare for the final presentation and Q&A sessions.

---

## 1. High-Level Architecture & Paradigm
The ORCA Frontend is built as a highly reactive, real-time **Control Tower**. It shifts logistics management from "monitoring lists" to "Management by Exception".

### Core Tech Stack:
1.  **Next.js 16 (App Router)**: Provides the React 19 foundation, utilizing Server Components for fast initial payloads and Client Components for the heavy interactive maps and AI Copilot.
2.  **SWR (Stale-While-Revalidate)**: The core data synchronization engine. It handles polling, caching, and most importantly, Optimistic UI Mutations.
3.  **Server-Sent Events (SSE)**: Enables a unidirectional, low-latency stream from the backend for live telemetry updates and AI token streaming without the overhead of WebSockets.
4.  **Zustand**: Manages lightweight, cross-component global states (like the active selected waybill or AI Copilot toggle).
5.  **Tailwind CSS 4 + shadcn/ui**: Ensures a highly consistent, accessible, and fast design system.

---

## 2. Directory Structure & Deep Dive

### `/app` (The Routing & Layout Layer)
*   *Purpose*: Follows Next.js 16 App Router conventions. Defines the pages and overarching layouts.
*   *Key Files*:
    *   `page.tsx`: The main Control Tower dashboard. It aggregates the Metrics, Map, and AI Copilot into a single cohesive view.
    *   `layout.tsx`: The global shell, importing fonts (Inter/Geist) and configuring the root HTML.

### `/components` (The Presentation & Logic Layer)
This folder contains the bulk of the frontend application, separated by domain.

#### `/components/maps` (Geospatial Visualization)
*   *Purpose*: Handles Leaflet rendering (`react-leaflet`).
*   *Key Files*:
    *   `route-map.tsx`: The core mapping component. It renders custom SVG markers (vans, bikes) based on vehicle types, dynamically colors them based on SLA risk (Red, Amber, Emerald), and utilizes `Polyline` to draw exact OSRM road routes.
    *   *UX Optimization*: Implements a dashed-line fallback while precise OSRM routing data is loading, ensuring the map feels responsive instantly upon interaction.

#### `/components/waybill` (Logistics Domain UI)
*   *Purpose*: Components specific to logistics entities (Shipments, Drivers).
*   *Key Files*:
    *   `room-map.tsx`: The intelligent wrapper around `route-map.tsx`. **Crucial Mechanism**: It implements a background pre-fetcher. It calculates the OSRM route URLs for the top active shipments and fetches them silently. When a dispatcher clicks a courier on the map, the route renders *instantaneously* from the browser cache, eliminating network lag.
    *   `metrics.tsx`: Renders the high-level KPI cards (e.g., "Active Shipments", "Avoided SLA Penalties"). Designed for immediate executive visibility (ROI).
    *   `waybill-list.tsx`: The list view of active shipments, sorted automatically by SLA risk (Management by Exception).

#### `/components/floating-copilot.tsx` (The AI Interface)
*   *Purpose*: The conversational interface for the Deep Agents AI.
*   *Mechanism*: It doesn't just display text. It parses a custom JSON stream from the backend to render:
    *   Markdown text.
    *   **"Thinking" Indicators**: Showing the AI's thought process.
    *   **Tool Call Cards**: Visually indicating when the AI is querying the database or checking weather.
    *   **Quick Action Buttons**: For Human-in-the-Loop (HITL) resolution (e.g., "Approve Reroute").

### `/hooks` (The State & Data Layer)
*   *Purpose*: Encapsulates complex React logic and data fetching.
*   *Key Files*:
    *   `use-live-stream.ts`: **The most critical performance hook.** It opens an SSE connection to `/api/events/stream`. When a telemetry event arrives (e.g., a courier moves, or a delay prediction worsens), it intercepts the event and performs an *Optimistic SWR Cache Mutation* (`mutate(key, data, {revalidate: false})`). This instantly updates the UI (moving markers, changing colors to red) *without* waiting for the next 15-second polling cycle or making a new HTTP request.

### `/store` (The Global State Layer)
*   *Purpose*: Zustand stores for decoupled component communication.
*   *Key Files*:
    *   `useWaybill.ts`: Manages the currently selected shipment ID, allowing the Map and the Sidebar List to remain perfectly synced without complex prop-drilling.

### `/lib` (The Utility Layer)
*   *Purpose*: Helper functions and configurations.
*   *Key Files*:
    *   `utils.ts`: Contains the `cn` utility for merging Tailwind classes cleanly.
    *   `leaflet-guard.ts`: Fixes Leaflet's SSR (Server-Side Rendering) issues in Next.js.

---

## 3. Core UX & Design Decisions

### A. Management by Exception
The UI is specifically designed to prevent dispatcher fatigue. If a hub has 10,000 packages, the dispatcher shouldn't see 10,000 dots. They only see the active vehicles, and the UI visually elevates (via red/amber colors) only the tours that are at risk of breaching SLA.

### B. Optimistic UI & Zero-Latency Perception
To make a web app feel like a native desktop application, we hide network latency.
1.  **Map Pre-fetching**: OSRM routes are prefetched in the background.
2.  **SSE Cache Mutations**: When a driver hits traffic, the backend sends a tiny SSE ping. The frontend locally updates the SWR cache, and the map marker turns red instantly. No loading spinners are ever shown for live updates.

### C. Human-in-the-Loop (HITL) Integration
The AI Copilot is intentionally designed as a drawer/overlay rather than an autonomous bot. When the AI recommends switching a delivery to a "Balanced Pareto" route to save fuel, it renders a card with an "Approve" button. This enforces human accountability before any state is mutated in the backend, aligning perfectly with enterprise risk management requirements.
