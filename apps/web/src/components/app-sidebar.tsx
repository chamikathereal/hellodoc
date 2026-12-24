import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpenCheck,
  Boxes,
  Building2,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  ChevronsUpDown,
  ClipboardList,
  FlaskConical,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Receipt,
  Settings,
  Settings2,
  Stethoscope,
  Store,
  Tag,
  Users,
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from '@/components/ui/sidebar';
import { useClinicAuth } from '@/lib/auth';

const managerNav = [
  { title: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, enabled: true },
  { title: 'Doctors', to: '/doctors', icon: Stethoscope, enabled: true },
  { title: 'Sessions', to: '/sessions', icon: CalendarClock, enabled: true },
  { title: 'Patients', to: '/patients', icon: Users, enabled: true },
  { title: 'Appointments', to: '/appointments', icon: CalendarCheck2, enabled: true },
  { title: 'SMS History', to: '/notifications', icon: Bell, enabled: true },
  { title: 'POS', to: '/pos', icon: Store, enabled: true },
  { title: 'Invoices', to: '/billing/invoices', icon: Receipt, enabled: true },
  { title: 'Services', to: '/billing/services', icon: Tag, enabled: true },
  { title: 'Billing reports', to: '/billing/reports', icon: Receipt, enabled: true },
] as const;

const doctorNav = [
  { title: 'Worklist', to: '/doctor/worklist', icon: Stethoscope, enabled: true },
  { title: 'Calendar', to: '/doctor/calendar', icon: CalendarDays, enabled: true },
] as const;

const receptionistNav = [
  { title: 'Patients', to: '/patients', icon: Users, enabled: true },
  { title: 'Appointments', to: '/appointments', icon: CalendarCheck2, enabled: true },
  { title: 'Sessions', to: '/sessions', icon: CalendarClock, enabled: true },
] as const;

const cashierNav = [
  { title: 'POS', to: '/pos', icon: Store, enabled: true },
  { title: 'Invoices', to: '/billing/invoices', icon: Receipt, enabled: true },
  { title: 'Services', to: '/billing/services', icon: Tag, enabled: true },
  { title: 'Billing reports', to: '/billing/reports', icon: Receipt, enabled: true },
] as const;

const clinicInventoryNav = [
  { title: 'Suppliers', to: '/suppliers', icon: Building2 },
  { title: 'Stock Master', to: '/inventory/stock-master', icon: Boxes },
  { title: 'GRN', to: '/inventory/grns', icon: ClipboardList },
  { title: 'Stock Ledger', to: '/inventory/stock-ledger', icon: BookOpenCheck },
] as const;

const clinicLabNav = [
  { title: 'Lab Orders', to: '/lab/orders', icon: ClipboardList },
  { title: 'Lab Services', to: '/lab/services', icon: FlaskConical },
  { title: 'Lab Expenses', to: '/lab/expenses', icon: Receipt },
] as const;

const managerSettingsNav = [
  { title: 'SMS Settings', to: '/settings/notifications', icon: Settings2 },
  { title: 'Billing settings', to: '/settings/billing', icon: Settings2 },
] as const;

const staffSettingsNav: readonly { title: string; to: string; icon: typeof Settings2 }[] = [];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function AppSidebar({ clinicName }: { clinicName?: string | null }) {
  const { user, logout } = useClinicAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const displayClinic = clinicName || user?.clinicName || 'Clinic workspace';
  const navItems =
    user?.role === 'clinic_doctor'
      ? doctorNav
      : user?.role === 'clinic_cashier'
        ? cashierNav
        : user?.role === 'clinic_receptionist'
          ? receptionistNav
          : managerNav;

  const inventoryNavItems =
    user?.role === 'clinic_doctor' || user?.role === 'clinic_receptionist'
      ? ([] as const)
      : clinicInventoryNav;

  const isInventoryActive = inventoryNavItems.some(
    (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
  );

  const [inventoryOpen, setInventoryOpen] = useState(isInventoryActive);

  const labNavItems =
    user?.role === 'clinic_doctor' || user?.role === 'clinic_receptionist'
      ? ([] as const)
      : clinicLabNav;

  const isLabActive = labNavItems.some(
    (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
  );

  const [labOpen, setLabOpen] = useState(isLabActive);

  const settingsNavItems =
    user?.role === 'clinic_doctor' ||
    user?.role === 'clinic_cashier' ||
    user?.role === 'clinic_receptionist'
      ? staffSettingsNav
      : managerSettingsNav;

  const isSettingsActive = settingsNavItems.some(
    (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
  );

  const [settingsOpen, setSettingsOpen] = useState(isSettingsActive);
  const prevPathRef = useRef(location.pathname);

  useEffect(() => {
    const wasSettings = prevPathRef.current.startsWith('/settings');
    const isNowSettings = location.pathname.startsWith('/settings');
    if (!wasSettings && isNowSettings) {
      setSettingsOpen(true);
    }
    const wasInventory =
      prevPathRef.current.startsWith('/inventory') || prevPathRef.current.startsWith('/suppliers');
    const isNowInventory =
      location.pathname.startsWith('/inventory') || location.pathname.startsWith('/suppliers');
    if (!wasInventory && isNowInventory) {
      setInventoryOpen(true);
    }
    const wasLab = prevPathRef.current.startsWith('/lab');
    const isNowLab = location.pathname.startsWith('/lab');
    if (!wasLab && isNowLab) {
      setLabOpen(true);
    }
    prevPathRef.current = location.pathname;
  }, [location.pathname]);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-14 justify-center border-b border-sidebar-border/60 px-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" className="pointer-events-none">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
                <HeartPulse className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold tracking-tight">HelloDoc</span>
                <span className="truncate text-xs text-muted-foreground">{displayClinic}</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="py-2">
        <SidebarGroup>
          <SidebarGroupLabel className="text-[11px] font-semibold tracking-wider uppercase text-muted-foreground/80">
            Clinic
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {navItems.map((item) => {
                const active =
                  item.enabled &&
                  (location.pathname === item.to || location.pathname.startsWith(`${item.to}/`));
                return (
                  <SidebarMenuItem key={item.title}>
                    {item.enabled ? (
                      <SidebarMenuButton asChild isActive={active} tooltip={item.title}>
                        <Link to={item.to}>
                          <item.icon />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    ) : (
                      <SidebarMenuButton disabled tooltip={`${item.title} (coming soon)`}>
                        <item.icon />
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                    )}
                  </SidebarMenuItem>
                );
              })}

              {inventoryNavItems.length > 0 ? (
                <Collapsible
                  open={inventoryOpen}
                  onOpenChange={setInventoryOpen}
                  className="group/collapsible"
                >
                  <SidebarMenuItem>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton
                        tooltip="Inventory"
                        isActive={isInventoryActive && !inventoryOpen}
                        className={isInventoryActive ? 'cursor-pointer font-medium' : 'cursor-pointer'}
                      >
                        <Boxes className="size-4" />
                        <span>Inventory</span>
                        <ChevronRight className="ml-auto size-4 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90 group-data-[collapsible=icon]:hidden" />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub>
                        {inventoryNavItems.map((item) => {
                          const active =
                            location.pathname === item.to ||
                            location.pathname.startsWith(`${item.to}/`);
                          return (
                            <SidebarMenuSubItem key={item.title}>
                              <SidebarMenuSubButton asChild isActive={active}>
                                <Link to={item.to}>
                                  <item.icon className="size-4" />
                                  <span>{item.title}</span>
                                </Link>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          );
                        })}
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </SidebarMenuItem>
                </Collapsible>
              ) : null}

              {labNavItems.length > 0 ? (
                <Collapsible
                  open={labOpen}
                  onOpenChange={setLabOpen}
                  className="group/collapsible"
                >
                  <SidebarMenuItem>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton
                        tooltip="Laboratory"
                        isActive={isLabActive && !labOpen}
                        className={isLabActive ? 'cursor-pointer font-medium' : 'cursor-pointer'}
                      >
                        <FlaskConical className="size-4" />
                        <span>Laboratory</span>
                        <ChevronRight className="ml-auto size-4 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90 group-data-[collapsible=icon]:hidden" />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub>
                        {labNavItems.map((item) => {
                          const active =
                            location.pathname === item.to ||
                            location.pathname.startsWith(`${item.to}/`);
                          return (
                            <SidebarMenuSubItem key={item.title}>
                              <SidebarMenuSubButton asChild isActive={active}>
                                <Link to={item.to}>
                                  <item.icon className="size-4" />
                                  <span>{item.title}</span>
                                </Link>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          );
                        })}
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </SidebarMenuItem>
                </Collapsible>
              ) : null}

              {settingsNavItems.length > 0 ? (
                <Collapsible
                  open={settingsOpen}
                  onOpenChange={setSettingsOpen}
                  className="group/collapsible"
                >
                  <SidebarMenuItem>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton
                        tooltip="Settings"
                        isActive={isSettingsActive && !settingsOpen}
                        className={isSettingsActive ? 'cursor-pointer font-medium' : 'cursor-pointer'}
                      >
                        <Settings className="size-4" />
                        <span>Settings</span>
                        <ChevronRight className="ml-auto size-4 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90 group-data-[collapsible=icon]:hidden" />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub>
                        {settingsNavItems.map((item) => {
                          const active =
                            location.pathname === item.to ||
                            location.pathname.startsWith(`${item.to}/`);
                          return (
                            <SidebarMenuSubItem key={item.title}>
                              <SidebarMenuSubButton asChild isActive={active}>
                                <Link to={item.to}>
                                  <item.icon className="size-4" />
                                  <span>{item.title}</span>
                                </Link>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          );
                        })}
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </SidebarMenuItem>
                </Collapsible>
              ) : null}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border/60 p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                >
                  <Avatar className="size-8 rounded-lg">
                    <AvatarFallback className="rounded-lg bg-primary/12 font-semibold text-primary">
                      {initials(user?.name ?? 'U')}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{user?.name}</span>
                    <span className="truncate text-xs text-muted-foreground">{user?.email}</span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-lg"
                side="bottom"
                align="end"
                sideOffset={4}
              >
                <DropdownMenuLabel className="p-0 font-normal">
                  <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                    <Avatar className="size-8 rounded-lg">
                      <AvatarFallback className="rounded-lg bg-primary/12 font-semibold text-primary">
                        {initials(user?.name ?? 'U')}
                      </AvatarFallback>
                    </Avatar>
                    <div className="grid flex-1 text-left text-sm leading-tight">
                      <span className="truncate font-medium">{user?.name}</span>
                      <span className="truncate text-xs text-muted-foreground">{user?.email}</span>
                    </div>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={async () => {
                    await logout();
                    navigate('/login', { replace: true });
                  }}
                >
                  <LogOut />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
