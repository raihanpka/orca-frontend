"use client"

import L from "leaflet"

interface LeafletTooltipWithInternals {
  _updatePosition?: () => void
  _source?: {
    _icon?: {
      _leaflet_pos?: unknown
    }
  }
}

// Patches Leaflet prototypes to prevent unmounted DOM access errors during React 19 Strict Mode and HMR.
export function applyLeafletSafeguards() {
  if (typeof window === "undefined" || !L) return

  // Safeguard Map.prototype.getPane so destroyed panes return a dummy element instead of undefined
  if (L.Map) {
    const mapProto = L.Map.prototype as unknown as {
      getPane?: (pane: string | HTMLElement) => HTMLElement | undefined
    }
    const origMapGetPane = mapProto.getPane
    if (typeof origMapGetPane === "function") {
      mapProto.getPane = function (pane: string | HTMLElement) {
        try {
          const res = origMapGetPane.call(this, pane)
          return res || document.createElement("div")
        } catch {
          return document.createElement("div")
        }
      }
    }
  }

  // Safeguard Layer.prototype.getPane so unmounted layers safely append to a detached element
  if (L.Layer) {
    const layerProto = L.Layer.prototype as unknown as {
      getPane?: (name?: string) => HTMLElement | undefined
      _map?: L.Map
    }
    const origLayerGetPane = layerProto.getPane
    if (typeof origLayerGetPane === "function") {
      layerProto.getPane = function (name?: string) {
        if (!this._map) {
          return document.createElement("div")
        }
        try {
          const res = origLayerGetPane.call(this, name)
          return res || document.createElement("div")
        } catch {
          return document.createElement("div")
        }
      }
    }
  }

  // Safeguard Tooltip._updatePosition against race conditions where _leaflet_pos is missing
  if (L.Tooltip) {
    const tooltipProto = L.Tooltip.prototype as unknown as LeafletTooltipWithInternals
    const origTooltipUpdate = tooltipProto._updatePosition
    if (typeof origTooltipUpdate === "function") {
      tooltipProto._updatePosition = function (this: LeafletTooltipWithInternals) {
        try {
          const source = this._source
          if (source && (!source._icon || !source._icon._leaflet_pos)) {
            return
          }
          origTooltipUpdate.call(this)
        } catch {
          // Suppress race condition during unmount
        }
      }
    }
  }
}

// Apply safeguards immediately when module is imported
applyLeafletSafeguards()
