import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "ORCA — AI-Powered Carbon-Aware Logistics Intelligence";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          justifyContent: "space-between",
          backgroundColor: "#09090b",
          backgroundImage:
            "radial-gradient(circle at 15% 20%, rgba(16, 185, 129, 0.22), transparent 45%), radial-gradient(circle at 85% 80%, rgba(6, 182, 212, 0.22), transparent 45%)",
          padding: "56px 64px",
          fontFamily: "sans-serif",
          color: "#ffffff",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Subtle grid pattern background */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />

        {/* Top Header Section */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            zIndex: 10,
          }}
        >
          {/* Logo Brand */}
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "14px",
                background: "linear-gradient(135deg, #10b981 0%, #06b6d4 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: "900",
                fontSize: "28px",
                color: "#09090b",
                boxShadow: "0 0 30px rgba(16, 185, 129, 0.45)",
              }}
            >
              O
            </div>
            <span
              style={{
                fontSize: "40px",
                fontWeight: "900",
                letterSpacing: "-0.04em",
                color: "#ffffff",
              }}
            >
              ORCA
            </span>
          </div>

          {/* Badge Lomba */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 20px",
              borderRadius: "9999px",
              backgroundColor: "rgba(16, 185, 129, 0.15)",
              border: "1px solid rgba(16, 185, 129, 0.4)",
              color: "#34d399",
              fontSize: "13px",
              fontWeight: "800",
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            <div
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                backgroundColor: "#10b981",
                boxShadow: "0 0 12px #10b981",
              }}
            />
            AI Open Innovation Challenge
          </div>
        </div>

        {/* Main Content Body */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "16px",
            maxWidth: "1020px",
            zIndex: 10,
          }}
        >
          <h1
            style={{
              fontSize: "48px",
              fontWeight: "900",
              lineHeight: 1.18,
              letterSpacing: "-0.03em",
              margin: 0,
              background: "linear-gradient(to right, #ffffff, #cbd5e1)",
              backgroundClip: "text",
              color: "transparent",
            }}
          >
            AI-Powered Carbon-Aware Logistics Intelligence for Resilient &amp; Sustainable Delivery Networks
          </h1>
        </div>

        {/* Bottom Section: Team Creator & Tagline */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            paddingTop: "20px",
            borderTop: "1px solid rgba(255, 255, 255, 0.1)",
            zIndex: 10,
          }}
        >
          {/* Creator Team Name */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              color: "#38bdf8",
              fontSize: "16px",
              fontWeight: "700",
            }}
          >
            <span style={{ color: "#94a3b8", fontWeight: "500" }}>Team:</span>
            <span>Tim Manusia yang tak pakai AI akan kalah</span>
          </div>

          {/* Website Link */}
          <div
            style={{
              fontSize: "15px",
              fontWeight: "600",
              color: "#94a3b8",
            }}
          >
            https://useorca.vercel.app
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
