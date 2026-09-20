import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ORCA — AI-Powered Carbon-Aware Logistics Intelligence",
    short_name: "ORCA Logistics",
    description: "Enterprise AI control tower for carbon-aware logistics, route optimization, real-time fleet telemetry, and resilient supply chain networks.",
    start_url: "/",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#09090b",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
