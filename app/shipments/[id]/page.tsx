import { redirect } from "next/navigation"

export default async function ShipmentDeepLink({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  // Deep link instantly redirects to operations room with waybill query param.
  const { id } = await params
  redirect(`/?waybill=${encodeURIComponent(id)}`)
}
