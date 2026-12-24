import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { ModuleSwitcher } from "@/components/ModuleSwitcher";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  Calendar,
  Users,
  GraduationCap,
  FileUp,
  CalendarDays,
  CalendarRange,
  BarChart3,
  Shield,
  LogOut,
  KeyRound,
  QrCode,
  BookOpen,
  HeartHandshake,
  MessageSquare,
  DoorOpen,
} from "lucide-react";

const menuItems = [
  { title: "Panou principal", icon: LayoutDashboard, path: "/admin" },
  { title: "Sesiuni program", icon: Calendar, path: "/admin/sessions" },
  { title: "Clase", icon: GraduationCap, path: "/admin/classes" },
  { title: "Orarul curent", icon: CalendarRange, path: "/admin/schedules" },
  { title: "Materii", icon: BookOpen, path: "/admin/subjects" },
  { title: "Săli", icon: DoorOpen, path: "/admin/rooms" },
  { title: "Import CSV", icon: FileUp, path: "/admin/import" },
  { title: "Evenimente", icon: CalendarDays, path: "/admin/events" },
  { title: "Cluburi & Voluntariat", icon: HeartHandshake, path: "/admin/clubs" },
  { title: "Feedback", icon: MessageSquare, path: "/admin/feedback" },
  { title: "Scanare bilete", icon: QrCode, path: "/admin/scan" },
  { title: "Utilizatori", icon: Users, path: "/admin/users" },
  { title: "Rapoarte", icon: BarChart3, path: "/admin/reports" },
  { title: "Raport sesiune", icon: BarChart3, path: "/admin/session-report" },
  { title: "Jurnal audit", icon: Shield, path: "/admin/audit" },
  { title: "Credențiale PDF", icon: KeyRound, path: "/admin/credentials" },
];

export default function AdminLayout() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="border-b border-sidebar-border p-4">
          <button
            type="button"
            onClick={() => navigate("/app")}
            className="flex items-center gap-2 hover:opacity-80 transition-opacity text-left"
            aria-label="Toate modulele"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sidebar-primary">
              <GraduationCap className="h-5 w-5 text-sidebar-primary-foreground" />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-sidebar-foreground">CNCV Admin</span>
              <span className="text-xs text-sidebar-foreground/60">2025-2026</span>
            </div>
          </button>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Administrare</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {menuItems.map((item) => (
                  <SidebarMenuItem key={item.path}>
                    <SidebarMenuButton
                      isActive={location.pathname === item.path}
                      onClick={() => navigate(item.path)}
                      tooltip={item.title}
                    >
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter
          className="border-t border-sidebar-border p-3"
          style={{ paddingBottom: "max(var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)), 0.75rem)" }}
        >
          <div className="flex items-center justify-between">
            <span className="truncate text-xs text-sidebar-foreground/70">
              {profile?.display_name}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-sidebar-foreground/70 hover:text-sidebar-foreground"
              onClick={signOut}
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header className="header-safe sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:px-4">
          <SidebarTrigger />
          <span className="truncate text-sm font-medium text-foreground/80 sm:hidden">
            {menuItems.find((m) => m.path === location.pathname)?.title ?? "Admin"}
          </span>
          <div className="ml-auto">
            <ModuleSwitcher variant="labeled" />
          </div>
        </header>
        <main className="flex-1 overflow-auto p-3 pb-safe sm:p-4 md:p-6">
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
