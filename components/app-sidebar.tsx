"use client"

import * as React from "react"
import Link from "next/link"

import { NavMain } from "@/components/nav-main"
import { NavUser } from "@/components/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import {
  RadioIcon,
  WarehouseIcon,
  BotIcon,
} from "lucide-react"

const data = {
  user: {
    name: "Raihan Putra Kirana",
    email: "me@raihanpk.com",
    avatar: "",
  },
  navMain: [
    {
      title: "Control Tower",
      url: "/",
      icon: <RadioIcon />,
    },
    {
      title: "Hub Operations & Insights",
      url: "/network",
      icon: <WarehouseIcon />,
    },
    {
      title: "Dispatch Copilot",
      url: "/copilot",
      icon: <BotIcon />,
    },
  ],
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <Link href="/" className="contents">
              <SidebarMenuButton
                className="data-[slot=sidebar-menu-button]:p-2! h-14"
                render={<div />}
              >
                <span className="text-lg font-bold tracking-tight">ORCA</span>
              </SidebarMenuButton>
            </Link>
          </SidebarMenuItem>
          <div className="px-2 pb-2 mt-1 text-[12px] leading-tight text-slate-500 font-medium">
            AI-Powered Carbon-Aware Logistics Intelligence for Resilient and Sustainable Delivery Networks
          </div>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={data.navMain} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={data.user} />
      </SidebarFooter>
    </Sidebar>
  )
}
