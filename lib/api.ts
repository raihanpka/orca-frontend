export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8010").replace(/\/+$/, "");
export const API_TOKEN = process.env.NEXT_PUBLIC_API_TOKEN ?? "dd82cd5adbcbaa1ea1d95cb9c804dcbaafc1ef32dc23368452527b256ba03037";

type ApiEnvelope<T> = {
  status?: string;
  data?: T;
};

export type SystemConfig = {
  routing_engine: string;
  traffic_multiplier: number;
  sla_risk_amplifier: number;
  alert_risk_threshold: number;
  demo_mode: boolean;
  nsga2_population_size: number;
  nsga2_generations: number;
  osrm_url: string;
  engine_health?: { engine: string; url: string; healthy: boolean };
  glec_version?: string;
  emission_factors?: { vehicle_type: string; factor: number }[];
  ui_flags?: Record<string, boolean>;
};

export type Shipment = {
  id: string;
  external_id?: string | null;
  origin_hub_id: string;
  destination_zone: string;
  vehicle_type: string;
  sla_deadline?: string | null;
  dispatched_at?: string | null;
  delay_probability?: number | null;
  sla_risk_score?: number | null;
  predicted_delay_hours?: number | null;
  co2_kg?: number | null;
  distance_km?: number | null;
  load_weight_kg?: number | null;
  status: string;
  intervention_recommended?: boolean | null;
  driver_name?: string | null;
  driver_id?: string | null;
  vehicle_plate?: string | null;
  partner_name?: string | null;
  courier_batch_size?: number | null;
  package_weight_display?: string | null;
  route_summary?: string | null;
  courier_role?: "FIRST_MILE" | "LINEHAUL" | "LAST_MILE" | string | null;
  customer_lat?: number | null;
  customer_lng?: number | null;
  driver_current_lat?: number | null;
  driver_current_lng?: number | null;
  driver_heading?: number | null;
  driver_speed_kmh?: number | null;
  stops_done?: number | null;
  stops_total?: number | null;
  all_stops_complete?: boolean | null;
};

export type ShipmentDetail = {
  id: string;
  external_id?: string | null;
  origin_hub_id: string;
  destination_zone: string;
  vehicle_type: string;
  load_weight_kg: number;
  item_count: number;
  distance_km: number;
  status: string;
  sla_deadline: string;
  dispatched_at: string;
  created_at: string;
  driver_name?: string | null;
  driver_id?: string | null;
  vehicle_plate?: string | null;
  partner_name?: string | null;
  courier_batch_size?: number | null;
  package_weight_display?: string | null;
  route_summary?: string | null;
  courier_role?: "FIRST_MILE" | "LINEHAUL" | "LAST_MILE" | string | null;
  customer_lat?: number | null;
  customer_lng?: number | null;
  driver_current_lat?: number | null;
  driver_current_lng?: number | null;
  driver_heading?: number | null;
  driver_speed_kmh?: number | null;
  stops_done?: number | null;
  stops_total?: number | null;
  all_stops_complete?: boolean | null;
  carbon?: {
    co2_kg: number | null;
    distance_km: number | null;
    emission_factor: number | null;
    glec_version: string | null;
  } | null;
  sla_risk_score?: number | null;
  delay_probability?: number | null;
  predicted_delay_hours?: number | null;
  inference_time_ms?: number | null;
  model_version?: string | null;
  active_manifest?: {
    id: string;
    external_id?: string | null;
    destination_zone: string;
    package_weight_display: string;
    sla_deadline?: string | null;
    sla_risk_score: number;
    is_current: boolean;
    is_most_critical: boolean;
  }[];
};

export type ShapContribution = {
  feature: string;
  display_name?: string;
  value: number | string;
  contribution: number;
};

export type ActiveShipmentsResponse = {
  shipments: Shipment[];
  next_cursor?: string | null;
  total_at_risk: number;
};

export type PredictionDetail = {
  shipment_id: string;
  delay_probability: number;
  sla_risk_score: number;
  predicted_delay_hours: number;
  model_version: string;
  inference_time_ms?: number;
  shap_contributions: ShapContribution[];
  intervention_options: string[];
};

export type ShipmentEvent = {
  id: string;
  shipment_id: string;
  event_type: string;
  event_payload: Record<string, unknown>;
  created_at: string;
};

export type CarbonAnalytics = {
  total_co2_kg: number;
  avg_co2_per_shipment_kg: number;
  vs_baseline_pct: number;
  by_day: Array<{date: string; co2_kg: number; shipment_count: number}>;
  by_vehicle_type: Array<{vehicle_type: string; co2_kg: number; shipment_count: number}>;
  recent_routes: {
    shipment_id: string
    external_id: string
    origin: string
    destination: string
    vehicle_type: string
    co2_kg: number
    distance_km: number
    load_weight_kg: number
    calculated_at: string
    sla_risk_score?: number | null
  }[]
  glec_version: string;
};

export type HubMetric = {
  hub_id: string;
  hub_name: string;
  current_inbound_volume: number;
  avg_dwell_time_min: number;
  delay_rate_7d: number;
  congestion_level: "low" | "medium" | "high";
  alert: boolean;
};

export type RecentAlert = {
  id: string;
  shipment_id: string;
  external_id?: string | null;
  alert_type: string;
  sla_risk_score: number;
  intervention: string;
  created_at: string;
  status?: string;
};

export type RouteSolution = {
  index: number;
  label: string;
  stops_order: string[];
  route_geometry?: {
    type: "LineString";
    coordinates: [number, number][];
  };
  travel_time_min: number;
  co2_kg: number;
  fuel_cost_idr: number;
  sla_risk_score: number;
};

export type RouteOptimizationResponse = {
  request_id: string;
  vehicle_id: string;
  pareto_solutions: RouteSolution[];
  optimization_time_ms: number;
  sla_compliance_guaranteed: boolean;
};

export async function apiFetch<T>(path: string, init?: RequestInit, timeoutMs = 120_000): Promise<T> {
  // Fetch with fallback to local gateway if remote proxy returns 404/failure.
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);
  const localBase = "http://localhost:8010";
  const devBase = "http://localhost:8001";

  try {
    let response: Response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "X-API-Token": API_TOKEN,
          ...(init?.headers ?? {})
        }
      });
    } catch (networkErr) {
      if (typeof window !== "undefined") {
        const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
        if (isLocal) {
          const altBase = API_BASE === localBase ? devBase : localBase;
          const fallbackUrl = path === "/analytics/carriers" ? "/api/analytics/carriers" : `${altBase}${path}`;
          try {
            response = await fetch(fallbackUrl, {
              ...init,
              signal: controller.signal,
              headers: {
                "Content-Type": "application/json",
                "X-API-Token": API_TOKEN,
                ...(init?.headers ?? {})
              }
            });
          } catch {
            throw networkErr;
          }
        } else {
          throw networkErr;
        }
      } else {
        throw networkErr;
      }
    }

    // If remote returns 404 on local environment, fallback to alternative local port
    if (response.status === 404 && typeof window !== "undefined") {
      const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
      if (isLocal) {
        try {
          const fallbackUrl = path === "/analytics/carriers" ? "/api/analytics/carriers" : `${localBase}${path}`;
          const fallbackRes = await fetch(fallbackUrl, {
            ...init,
            signal: controller.signal,
            headers: {
              "Content-Type": "application/json",
              "X-API-Token": API_TOKEN,
              ...(init?.headers ?? {})
            }
          });
          if (fallbackRes.ok) {
            response = fallbackRes;
          }
        } catch {
          // Keep original 404 response if fallback is unreachable
        }
      }
    }

    if (!response.ok) {
      throw new Error(`API request failed: ${response.status}`);
    }
    const payload = (await response.json()) as ApiEnvelope<T> | T;
    if (payload && typeof payload === "object" && "data" in payload) {
      return (payload as ApiEnvelope<T>).data as T;
    }
    return payload as T;
  } finally {
    clearTimeout(timerId);
  }
}
