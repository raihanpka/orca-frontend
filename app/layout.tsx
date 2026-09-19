import type { Metadata, Viewport } from "next";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { WaybillDrawer } from "@/components/waybill/drawer";
import { FloatingCopilot } from "@/components/floating-copilot";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { JsonLd } from "@/components/json-ld";
import "./globals.css";

import { Toaster } from "sonner";

const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://useorca.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "ORCA — AI-Powered Carbon-Aware Logistics Intelligence | AI Open Innovation Challenge",
    template: "%s | ORCA Logistics",
  },
  description:
    "AI-Powered Carbon-Aware Logistics Intelligence for Resilient & Sustainable Delivery Networks.",
  keywords: [
    "AI Logistics",
    "Carbon-Aware Routing",
    "Supply Chain Control Tower",
    "Green Logistics",
    "Fleet Telemetry",
    "Scope 3 Reduction",
    "Logistics Intelligence",
    "Optimized Route Analytics",
    "ORCA Dashboard",
    "Sustainable Delivery Networks",
    "AI Open Innovation Challenge",
  ],
  authors: [{ name: "Tim Manusia yang tak pakai AI akan kalah", url: appUrl }],
  creator: "Tim Manusia yang tak pakai AI akan kalah",
  publisher: "AI Open Innovation Challenge",
  category: "Logistics Software",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  alternates: {
    canonical: appUrl,
  },
  openGraph: {
    title: "ORCA — AI-Powered Carbon-Aware Logistics Intelligence",
    description:
      "AI-Powered Carbon-Aware Logistics Intelligence for Resilient & Sustainable Delivery Networks.",
    url: appUrl,
    siteName: "ORCA Logistics — AI Open Innovation Challenge",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: `${appUrl}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: "ORCA — AI-Powered Carbon-Aware Logistics Intelligence for Resilient & Sustainable Delivery Networks",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "ORCA — AI-Powered Carbon-Aware Logistics Intelligence",
    description:
      "AI-Powered Carbon-Aware Logistics Intelligence for Resilient & Sustainable Delivery Networks.",
    creator: "Tim Manusia yang tak pakai AI akan kalah",
    site: "@useorca",
    images: [`${appUrl}/opengraph-image`],
  },
  robots: {
    index: true,
    follow: true,
    nocache: false,
    googleBot: {
      index: true,
      follow: true,
      noimageindex: false,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    shortcut: ["/icon.svg"],
    apple: [
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
  },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`font-sans antialiased`}
      style={
        {
          "--font-geist-sans": "Geist",
          "--font-geist-mono": "Geist Mono",
        } as React.CSSProperties
      }
      suppressHydrationWarning
    >
      <head>
        <JsonLd />
      </head>
      <body className="min-h-screen flex flex-col bg-background" suppressHydrationWarning>
        <TooltipProvider>
          <SidebarProvider
            style={
              {
                "--sidebar-width": "calc(var(--spacing) * 72)",
                "--header-height": "calc(var(--spacing) * 12)",
              } as React.CSSProperties
            }
          >
            <AppSidebar variant="inset" />
            <SidebarInset>
              <SiteHeader />
              <main className="flex flex-1 flex-col">{children}</main>
            </SidebarInset>
            <WaybillDrawer />
            <FloatingCopilot />
          </SidebarProvider>
        </TooltipProvider>
        <Toaster />
      </body>
    </html>
  );
}
