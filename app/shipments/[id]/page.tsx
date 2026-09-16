"use client"

import { use, useEffect } from "react"
import { useRouter } from "next/navigation"

import { useWaybill } from "@/store/waybill"

export default function ShipmentDeepLink({ params }: { params: Promise<{ id: string }> }) {
  // Deep link renders room plus open drawer, never a separate detail UI.
  const { id } = use(params)
  const open = useWaybill((s) => s.open)
  const router = useRouter()

  useEffect(() => {
    open(id)
    router.replace("/")
  }, [id, open, router])

  return null
}
