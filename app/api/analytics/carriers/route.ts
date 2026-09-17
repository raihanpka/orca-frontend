import { NextResponse } from "next/server";
import staticCarriers from "@/lib/carriers-data.json";

export async function GET() {
  // First try core gateway on host
  const localBase = "http://127.0.0.1:8010";
  const token = process.env.NEXT_PUBLIC_API_TOKEN ?? "dd82cd5adbcbaa1ea1d95cb9c804dcbaafc1ef32dc23368452527b256ba03037";

  try {
    const res = await fetch(`${localBase}/analytics/carriers`, {
      headers: { "X-API-Token": token },
      next: { revalidate: 30 }
    });
    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(data);
    }
  } catch {
    // If local gateway container is not directly reachable from server, return static benchmark carriers
  }

  return NextResponse.json({
    success: true,
    data: {
      partners: staticCarriers,
    },
    error: null,
  });
}
