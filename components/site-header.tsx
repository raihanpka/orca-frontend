"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { RadioIcon, WarehouseIcon, Settings2Icon, PlusIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { SettingsDialog } from "@/components/settings-dialog";
import { NotificationCenter } from "@/components/notification-center";
import { cn } from "@/lib/utils";

export function SiteHeader() {
  const pathname = usePathname();

  const isControlTower = pathname === "/";
  const isNetwork = pathname.startsWith("/network");

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex h-14 w-full items-center px-4 lg:px-6">
        {/* Brand Logo & Multi-line Enterprise Tagline */}
        <div className="flex h-full items-center pr-4 sm:pr-5 mr-2 sm:mr-3 border-r border-border shrink-0">
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3 transition-opacity hover:opacity-90 group">
            <Image
              src="/orca-brand.svg"
              alt="ORCA"
              width={82}
              height={30}
              priority
              style={{ width: "auto" }}
              className="h-[30px] w-auto object-contain shrink-0"
            />
            {/* Multi-line Tagline Container (configurable lines & styling) */}
            <div className="hidden sm:flex flex-col justify-center border-l border-border pl-2.5 py-0.5 select-none">
              <span className="text-[8.5px] font-bold tracking-tight text-primary uppercase leading-[11px]">
                AI-Powered Carbon-Aware
              </span>
              <span className="text-[7.5px] font-medium text-foreground/80 leading-[10px]">
                Logistics Intelligence for Resilient
              </span>
              <span className="text-[7.5px] font-medium text-muted-foreground leading-[10px]">
                &amp; Sustainable Delivery Networks
              </span>
            </div>
          </Link>
        </div>

        {/* Primary Navigation Tabs */}
        <nav className="flex items-center gap-1 sm:ml-2">
          <Link
            href="/"
            className={cn(
              "flex items-center gap-2 px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-all active:scale-[0.97]",
              isControlTower
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-primary hover:bg-primary/5"
            )}
          >
            <RadioIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">Control Tower</span>
          </Link>
          <Link
            href="/network"
            className={cn(
              "flex items-center gap-2 px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-all active:scale-[0.97]",
              isNetwork
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-primary hover:bg-primary/5"
            )}
          >
            <WarehouseIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">Hub Operations &amp; Insights</span>
          </Link>
        </nav>

        {/* Right Cluster: Exact match preserved as user preferred */}
        <div className="ml-auto flex items-center gap-2">
          <NotificationCenter />
          <SettingsDialog>
            <Button size="sm" variant="outline" aria-label="Runtime settings" className="border-primary/30 text-primary hover:bg-primary/10 hover:text-primary transition-all active:scale-95">
              <Settings2Icon className="h-4 w-4" aria-hidden />
              <span className="hidden sm:inline">Settings</span>
            </Button>
          </SettingsDialog>
          <Link href="/shipments/new" className={cn(buttonVariants({ size: "sm" }), "px-2 sm:px-3")}>
            <PlusIcon className="h-4 w-4 sm:hidden" />
            <span className="hidden sm:inline">New shipment</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
