import { create } from "zustand"

type WaybillState = {
  selectedId: string | null
  open: (id: string) => void
  close: () => void
}

export const useWaybill = create<WaybillState>()((set) => ({
  // Selected waybill id drives the drawer, one concern only.
  selectedId: null,
  open: (id) => set({ selectedId: id }),
  close: () => set({ selectedId: null }),
}))
