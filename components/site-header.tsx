"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Settings2Icon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { SettingsDialog } from "@/components/settings-dialog";

import { NotificationCenter } from "@/components/notification-center";

export function SiteHeader() {
  const pathname = usePathname();

  let title = "Control Tower";
  if (pathname.includes("/network")) title = "Hub Operations & Insights";
  else if (pathname.includes("/copilot")) title = "Dispatch Copilot";
  else if (pathname.includes("/shipments/new")) title = "New Dispatch Order";

  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-none group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mx-2 h-4 data-vertical:self-auto"
        />
        <h1 className="text-base font-medium">{title}</h1>
        <div className="ml-auto flex items-center gap-2">
          <NotificationCenter />
          <SettingsDialog>
            <Button size="sm" variant="outline" aria-label="Runtime settings">
              <Settings2Icon className="h-4 w-4" aria-hidden />
              Settings
            </Button>
          </SettingsDialog>
          <Link href="/shipments/new" className={buttonVariants({ size: "sm" })}>
            New shipment
          </Link>
        </div>
      </div>
    </header>
  )
}
