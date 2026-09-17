import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatNumber(value: number | null | undefined, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/A";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits
  }).format(value);
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "N/A";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "N/A";
  return new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  }).format(parsed);
}

export function riskLevel(score: number | null | undefined) {
  if (score === null || score === undefined) return "Unknown";
  if (score >= 70) return "High";
  if (score >= 40) return "Medium";
  return "Low";
}

export function toTitleCase(str: string | null | undefined): string {
  if (!str) return "N/A";
  return str
    .replace(/[_-]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((word) => {
      const lower = word.toLowerCase();
      if (lower === "awb") return "AWB";
      if (lower === "sla") return "SLA";
      if (lower === "co2") return "CO2";
      if (lower === "id") return "ID";
      if (lower === "glec") return "GLEC";
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

export function formatHubName(hubIdOrName: string | null | undefined): string {
  if (!hubIdOrName) return "N/A";
  if (hubIdOrName.toLowerCase().startsWith("hub_") || hubIdOrName.toLowerCase().startsWith("hub-")) {
    return toTitleCase(hubIdOrName);
  }
  if (hubIdOrName.toLowerCase().startsWith("wh_") || hubIdOrName.toLowerCase().startsWith("wh-")) {
    return toTitleCase(hubIdOrName.replace(/^wh[_-]/i, "Warehouse "));
  }
  return toTitleCase(hubIdOrName);
}

export function formatVehicleType(vehicle: string | null | undefined): string {
  if (!vehicle) return "N/A";
  return toTitleCase(vehicle);
}

export function formatStatus(status: string | null | undefined): string {
  if (!status) return "N/A";
  return toTitleCase(status);
}
