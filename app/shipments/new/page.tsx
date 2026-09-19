"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeftIcon, MapPinIcon, TruckIcon, CalendarIcon, PackageIcon, AlertCircleIcon, Loader2Icon, CheckCircle2Icon } from "lucide-react"
import useSWR from "swr"

import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import dynamic from "next/dynamic"
const LocationPickerMap = dynamic(() => import("@/components/maps/location-picker-map").then(mod => mod.LocationPickerMap), { ssr: false, loading: () => <div className="h-[300px] w-full bg-muted animate-pulse rounded-lg" /> })
import { apiFetch } from "@/lib/api"
import { cn } from "@/lib/utils"

function toTitleCase(str: string) {
  return str.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
}

const FALLBACK_HUBS = [
  { id: "hub_cakung", name: "Hub Cakung (East Jakarta)" },
  { id: "hub_kebon_jeruk", name: "Hub Kebon Jeruk (West Jakarta)" },
  { id: "hub_pasar_minggu", name: "Hub Pasar Minggu (South Jakarta)" },
  { id: "hub_kelapa_gading", name: "Hub Kelapa Gading (North Jakarta)" },
  { id: "hub_cikarang", name: "Hub Cikarang (Bekasi Regency)" },
  { id: "hub_tangerang", name: "Hub Tangerang (Airport Cargo)" },
  { id: "hub_bekasi", name: "Hub Bekasi (MM2100)" },
  { id: "hub_bogor", name: "Hub Bogor (Sentul)" },
  { id: "hub_depok", name: "Hub Depok (Cimanggis)" },
  { id: "wh_marunda", name: "Warehouse Marunda (North Coast DC)" },
  { id: "hub_cawang", name: "Hub Cawang (East Jakarta Sortation)" },
]

export default function NewShipmentPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pickingLocation, setPickingLocation] = useState(false)
  const [tempCoords, setTempCoords] = useState<[number, number] | null>(null)

  const { data: hubsResponse } = useSWR<{ hubs: Array<{ id: string; name: string }> }>("/hubs/", apiFetch)
  const availableHubs = hubsResponse?.hubs ?? FALLBACK_HUBS

  const [formData, setFormData] = useState({
    origin_hub_id: "hub_cakung",
    destination_zone: "",
    customer_lat: "-6.5960",
    customer_lng: "106.7970",
    vehicle_type: "van_diesel",
    load_weight_kg: "50",
    item_count: "2",
    sla_deadline: "",
  })

  // Pre-fill SLA deadline to +2 days from now to ensure valid input
  useState(() => {
    const d = new Date()
    d.setDate(d.getDate() + 2)
    // format as YYYY-MM-DDThh:mm
    const tzoffset = d.getTimezoneOffset() * 60000; //offset in milliseconds
    const localISOTime = (new Date(d.getTime() - tzoffset)).toISOString().slice(0, 16);
    setFormData(prev => ({ ...prev, sla_deadline: localISOTime }))
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    // Validate SLA is not in the past
    const sla = new Date(formData.sla_deadline)
    if (sla <= new Date()) {
      setError("SLA Deadline must be in the future.")
      setLoading(false)
      return
    }

    try {
      const payload = {
        origin_hub_id: formData.origin_hub_id,
        destination_zone: formData.destination_zone,
        customer_lat: parseFloat(formData.customer_lat),
        customer_lng: parseFloat(formData.customer_lng),
        vehicle_type: formData.vehicle_type,
        load_weight_kg: parseFloat(formData.load_weight_kg),
        item_count: parseInt(formData.item_count),
        sla_deadline: new Date(formData.sla_deadline).toISOString()
      }

      const body = await apiFetch<{ shipment_id: string }>("/shipments/", {
        method: "POST",
        body: JSON.stringify(payload)
      })

      const shipmentId = body?.shipment_id
      if (!shipmentId) {
        throw new Error("Shipment created but no ID returned")
      }

      setSuccess(true)
      setTimeout(() => {
        router.push(`/?waybill=${encodeURIComponent(shipmentId)}`)
      }, 800)

    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Submit failed")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex-1 space-y-4 p-4 sm:p-8 pt-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Manual Entry: Add Shipment</h2>
        <Link href="/" className={cn(buttonVariants({ variant: "outline" }), "w-full sm:w-auto")}>
          <ArrowLeftIcon className="mr-2 h-4 w-4" />
          Back to Dashboard
        </Link>
      </div>

      <p className="text-muted-foreground">
        Enter the shipping data manually, ORCA AI will automatically calculate the actual distance on the road, predict delays, and calculate GLEC carbon emissions.
      </p>

      {error && (
        <div className="p-4 bg-red-50 text-red-700 border border-red-200 rounded-md flex items-center gap-2">
          <AlertCircleIcon className="w-5 h-5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-4 bg-green-50 text-green-700 border border-green-200 rounded-md flex items-center gap-2">
          <CheckCircle2Icon className="w-5 h-5" />
          <span>Shipment created! Opening AI risk analysis...</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Shipment Details</CardTitle>
          <CardDescription>All fields are required to run the AI delay predictor and route calculator.</CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">

              <div className="space-y-2">
                <Label className="flex items-start gap-2"><MapPinIcon className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" /> <span>Origin Hub</span></Label>
                <Select value={formData.origin_hub_id} onValueChange={(v) => v && setFormData({ ...formData, origin_hub_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select Origin">
                      {availableHubs.find(h => h.id === formData.origin_hub_id)?.name ?? toTitleCase(formData.origin_hub_id)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {availableHubs.map(h => (
                      <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="flex items-start gap-2"><MapPinIcon className="w-4 h-4 text-green-500 shrink-0 mt-0.5" /> <span>Destination Label (Desa/Kecamatan)</span></Label>
                <Input required placeholder="e.g. Dramaga, Bogor" value={formData.destination_zone} onChange={(e) => setFormData({ ...formData, destination_zone: e.target.value })} />
              </div>

              <div className="space-y-2 sm:col-span-2 md:col-span-1">
                <Label>Destination Coordinates (Lat / Lng)</Label>
                <div className="flex flex-col gap-2">
                  <div className="flex gap-2">
                    <Input disabled placeholder="Lat" value={formData.customer_lat} className="bg-slate-50 cursor-not-allowed" />
                    <Input disabled placeholder="Lng" value={formData.customer_lng} className="bg-slate-50 cursor-not-allowed" />
                  </div>
                  <Button type="button" variant="outline" onClick={() => {
                    setTempCoords([parseFloat(formData.customer_lat), parseFloat(formData.customer_lng)])
                    setPickingLocation(true)
                  }}>
                    <MapPinIcon className="mr-2 h-4 w-4" /> Pick on Map
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="flex items-start gap-2"><TruckIcon className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" /> <span>Vehicle Type</span></Label>
                <Select value={formData.vehicle_type} onValueChange={(v) => v && setFormData({ ...formData, vehicle_type: v })}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select Vehicle">
                      {formData.vehicle_type === "van_diesel" ? "Diesel Van (< 3.5t)" :
                        formData.vehicle_type === "truck_lt35t" ? "Light Truck (< 3.5t)" :
                          formData.vehicle_type === "truck_35_75t" ? "Medium Truck (3.5 - 7.5t)" :
                            formData.vehicle_type === "truck_gt75t" ? "Heavy Truck (> 7.5t)" :
                              formData.vehicle_type === "scooter_electric" ? "EV Scooter (Last Mile)" :
                                toTitleCase(formData.vehicle_type)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="w-full min-w-[var(--radix-select-trigger-width)]">
                    <SelectItem value="van_diesel">Diesel Van (&lt; 3.5t)</SelectItem>
                    <SelectItem value="truck_lt35t">Light Truck (&lt; 3.5t)</SelectItem>
                    <SelectItem value="truck_35_75t">Medium Truck (3.5 - 7.5t)</SelectItem>
                    <SelectItem value="truck_gt75t">Heavy Truck (&gt; 7.5t)</SelectItem>
                    <SelectItem value="scooter_electric">EV Scooter (Last Mile)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="flex items-start gap-2"><CalendarIcon className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" /> <span>SLA Deadline</span></Label>
                <Input required type="datetime-local" value={formData.sla_deadline} onChange={(e) => setFormData({ ...formData, sla_deadline: e.target.value })} />
              </div>

              <div className="space-y-2">
                <Label className="flex items-start gap-2"><PackageIcon className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" /> <span>Total Weight (kg)</span></Label>
                <Input required type="number" min="0.1" step="0.1" value={formData.load_weight_kg} onChange={(e) => setFormData({ ...formData, load_weight_kg: e.target.value })} />
              </div>

              <div className="space-y-2">
                <Label>Item Count (boxes/packages)</Label>
                <Input required type="number" min="1" step="1" value={formData.item_count} onChange={(e) => setFormData({ ...formData, item_count: e.target.value })} />
              </div>

            </div>
          </CardContent>
          <CardFooter className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 sm:gap-4 border-t p-4 sm:p-6 mt-8 bg-slate-50/50">
            <Link href="/" className={cn(buttonVariants({ variant: "ghost" }), "w-full sm:w-auto")}>
              Cancel
            </Link>
            <Button type="submit" disabled={loading} className="bg-blue-600 hover:bg-blue-700 w-full sm:w-auto h-auto py-2.5">
              {loading ? <Loader2Icon className="w-4 h-4 mr-2 animate-spin shrink-0" /> : <CheckCircle2Icon className="w-4 h-4 mr-2 shrink-0" />}
              <span className="whitespace-normal text-left">Save & Calculate AI Metrics</span>
            </Button>
          </CardFooter>
        </form>
      </Card>

      <Dialog open={pickingLocation} onOpenChange={setPickingLocation}>
        <DialogContent className="w-[95vw] sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Pick Destination Location</DialogTitle>
            <DialogDescription>
              Click on the map to accurately place the destination coordinate.
            </DialogDescription>
          </DialogHeader>
          <div className="my-2 border rounded-md overflow-hidden">
            {pickingLocation && (
              <LocationPickerMap 
                defaultLocation={tempCoords || [-6.200, 106.816]}
                onLocationSelected={(lat, lng) => setTempCoords([lat, lng])} 
              />
            )}
          </div>
          <div className="flex justify-end gap-3 mt-4">
            <Button type="button" variant="outline" onClick={() => setPickingLocation(false)}>Cancel</Button>
            <Button type="button" onClick={() => {
              if (tempCoords) {
                setFormData({
                  ...formData,
                  customer_lat: tempCoords[0].toFixed(5),
                  customer_lng: tempCoords[1].toFixed(5),
                })
              }
              setPickingLocation(false)
            }}>Done</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
