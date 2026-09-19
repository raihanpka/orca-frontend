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

  // Safeguard Map.prototype.initialize to prevent 'Map container is being reused by another instance'
  if (L.Map) {
    const mapProto = L.Map.prototype as unknown as {
      initialize?: (id: string | HTMLElement, options?: L.MapOptions) => void
    }
    const origMapInit = mapProto.initialize
    if (typeof origMapInit === "function") {
      mapProto.initialize = function (id: string | HTMLElement, options?: L.MapOptions) {
        try {
          const container = typeof id === "string" ? document.getElementById(id) : id
          if (container && (container as unknown as { _leaflet_id?: number })._leaflet_id) {
            delete (container as unknown as { _leaflet_id?: number })._leaflet_id
          }
        } catch {
          // Ignore container cleanup errors
        }
        return origMapInit.call(this, id, options)
      }
    }
  }

  // Safeguard DomUtil.getPosition so missing DOM elements return Point(0, 0) instead of throwing
  if (L.DomUtil) {
    const origGetPosition = L.DomUtil.getPosition
    if (typeof origGetPosition === "function") {
      L.DomUtil.getPosition = function (el: HTMLElement) {
        if (!el) return new L.Point(0, 0)
        try {
          return origGetPosition.call(this, el) || new L.Point(0, 0)
        } catch {
          return new L.Point(0, 0)
        }
      }
    }

    const origSetPosition = L.DomUtil.setPosition
    if (typeof origSetPosition === "function") {
      L.DomUtil.setPosition = function (el: HTMLElement, point: L.Point) {
        if (!el) return
        try {
          origSetPosition.call(this, el, point)
        } catch {
          // Suppress unmounted element errors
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
