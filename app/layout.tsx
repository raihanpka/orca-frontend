import type { Metadata, Viewport } from "next";
import { SiteHeader } from "@/components/site-header";
import { WaybillDrawer } from "@/components/waybill/drawer";
import { FloatingCopilot } from "@/components/floating-copilot";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "ORCA Dashboard | AI Open Innovation 2026",
  description: "Optimized Route and Carbon Analytics. AI-powered logistics control tower.",
  openGraph: {
    title: "ORCA Dashboard",
    description: "AI-powered logistics control tower for fleet management and carbon analytics.",
    siteName: "ORCA",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false, // Prevents auto-zoom on iOS when tapping inputs
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "white" },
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
      style={{
        '--font-geist-sans': 'Geist',
        '--font-geist-mono': 'Geist Mono',
      } as React.CSSProperties}
      suppressHydrationWarning
    >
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
