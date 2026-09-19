import type { Metadata, Viewport } from "next";
<<<<<<< HEAD
import { AppSidebar } from "@/components/app-sidebar";
=======
>>>>>>> af808b6a12df7b15a8a28e9b8ab49edd8e35c3f8
import { SiteHeader } from "@/components/site-header";
import { WaybillDrawer } from "@/components/waybill/drawer";
import { FloatingCopilot } from "@/components/floating-copilot";
import { TooltipProvider } from "@/components/ui/tooltip";
import { JsonLd } from "@/components/json-ld";
import "./globals.css";

import { Toaster } from "sonner";

const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://useorca.vercel.app";

export const metadata: Metadata = {
<<<<<<< HEAD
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
=======
  title: "ORCA Dashboard | AI Open Innovation 2026",
  description: "Optimized Route and Carbon Analytics. AI-powered logistics control tower.",
  openGraph: {
    title: "ORCA Dashboard",
    description: "AI-powered logistics control tower for fleet management and carbon analytics.",
    siteName: "ORCA",
  },
>>>>>>> af808b6a12df7b15a8a28e9b8ab49edd8e35c3f8
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
<<<<<<< HEAD
  userScalable: false,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
=======
  userScalable: false, // Prevents auto-zoom on iOS when tapping inputs
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "white" },
>>>>>>> af808b6a12df7b15a8a28e9b8ab49edd8e35c3f8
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
<<<<<<< HEAD
      <head>
        <JsonLd />
      </head>
=======
>>>>>>> af808b6a12df7b15a8a28e9b8ab49edd8e35c3f8
      <body className="min-h-screen flex flex-col bg-background" suppressHydrationWarning>
        <TooltipProvider>
          <SiteHeader />
          <main className="flex flex-1 flex-col">{children}</main>
          <WaybillDrawer />
          <FloatingCopilot />
        </TooltipProvider>
        <Toaster />
      </body>
    </html>
  );
}
