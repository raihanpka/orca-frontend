import type { Metadata } from "next";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { WaybillDrawer } from "@/components/waybill/drawer";
import { FloatingCopilot } from "@/components/floating-copilot";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "ORCA Dashboard | AI Open Innovation 2026",
  description: "Optimized Route and Carbon Analytics",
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
      <body className="min-h-full flex flex-col">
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
