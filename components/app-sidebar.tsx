"use client"

import * as React from "react"
import Link from "next/link"

import { NavMain } from "@/components/nav-main"
import { NavSecondary } from "@/components/nav-secondary"
import { NavUser } from "@/components/nav-user"
import { SettingsDialog } from "@/components/settings-dialog"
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
  LayoutDashboardIcon,
  MapIcon,
  CommandIcon,
  CircleHelpIcon,
  SearchIcon,
} from "lucide-react"

const data = {
  user: {
    name: "Raihan Putra Kirana",
    email: "me@raihanpk.com",
    avatar: "",
  },
  navMain: [
    {
      title: "Situation Room",
      url: "/",
      icon: <LayoutDashboardIcon />,
    },
    {
      title: "Network Atlas",
      url: "/network",
      icon: <MapIcon />,
    },
    {
      title: "Ops Copilot",
      url: "/copilot",
      icon: <CommandIcon />,
    },
  ],
  navSecondary: [
    {
      title: "Get Help",
      url: "#",
      icon: <CircleHelpIcon />,
    },
    {
      title: "Search",
      url: "#",
      icon: <SearchIcon />,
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
                <img src="/orca-brand.svg" alt="Orca Logo" className="h-12 w-auto" />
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
