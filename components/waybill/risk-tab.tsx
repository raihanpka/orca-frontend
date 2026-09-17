"use client"

import useSWR from "swr"

import { apiFetch, type PredictionDetail } from "@/lib/api"
import { featureLabel } from "@/components/shipments/shipment-labels"

export function RiskTab({ id }: { id: string }) {
  // SHAP waterfall fetched on first tab open only, cached while open.
  const { data, error, isLoading } = useSWR<PredictionDetail>(
    `/shipments/${id}/prediction`,
    apiFetch,
    { revalidateOnFocus: false, dedupingInterval: 30000 }
  )

  if (isLoading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading risk drivers">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-10 bg-muted animate-pulse rounded" />
        ))}
      </div>
    )
  }

  if (error || !data) {
    return (
      <div role="status" className="text-center py-8">
        <p className="text-sm font-medium">Risk drivers unavailable</p>
        <p className="mt-1 text-sm text-muted-foreground">Retry by reopening this tab.</p>
      </div>
    )
  }

  if (data.shap_contributions.length === 0) {
    return (
      <div role="status" className="text-center py-8">
        <p className="text-sm font-medium">No prediction yet</p>
        <p className="mt-1 text-sm text-muted-foreground">Drivers appear after the first scoring pass.</p>
      </div>
    )
  }

  const maxAbs = Math.max(...data.shap_contributions.map((c) => Math.abs(c.contribution)), 1e-9)
  const ranked = [...data.shap_contributions].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Delay {(data.delay_probability * 100).toFixed(1)} percent, risk {data.sla_risk_score.toFixed(1)}, model {data.model_version}.
      </p>
      <ol className="space-y-2">
        {ranked.map((c) => (
          <li key={c.feature}>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="font-medium truncate">{c.display_name ?? featureLabel(c.feature)}</span>
              <span className="font-mono tabular-nums shrink-0">{c.contribution >= 0 ? "+" : ""}{c.contribution.toFixed(4)}</span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {typeof c.value === "number" ? c.value.toFixed(3) : String(c.value)}
            </p>
            <div className="mt-1 h-2 bg-muted rounded">
              <div
                className="h-2 rounded bg-primary"
                style={{ width: `${(Math.abs(c.contribution) / maxAbs) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
