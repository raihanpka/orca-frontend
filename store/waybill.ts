import { create } from "zustand"

type WaybillState = {
  selectedId: string | null
  isDrawerOpen: boolean
  selectWaybill: (id: string) => void
  open: (id: string) => void
  openDrawer: () => void
  close: () => void
}

export const useWaybill = create<WaybillState>()((set) => ({
  // Selected waybill drives map route, isDrawerOpen controls sidebar drawer visibility.
  selectedId: null,
  isDrawerOpen: false,
  selectWaybill: (id) => set({ selectedId: id, isDrawerOpen: false }),
  open: (id) => set({ selectedId: id, isDrawerOpen: true }),
  openDrawer: () => set({ isDrawerOpen: true }),
  close: () => set({ selectedId: null, isDrawerOpen: false }),
}))
