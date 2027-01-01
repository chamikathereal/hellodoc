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
  Check,
  ChevronRight,
  ClipboardList,
  FlaskConical,
  HeartPulse,
  Landmark,
  LayoutDashboard,
  LogOut,
  Receipt,
  Scale,
  Settings,
  Settings2,
  Stethoscope,
  Store,
  Tag,
  Users,
} from 'lucide-react';
import { HelloDocPatternOverlay } from '@/components/hellodoc-pattern-overlay';
import { DOCTOR_THEME_LIST, useDoctorTheme } from '@/features/doctor/doctor-theme';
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
  { title: 'Supplier Management', to: '/suppliers', icon: Building2 },
  { title: 'Stock Master', to: '/inventory/stock-master', icon: Boxes },
  { title: 'GRN', to: '/inventory/grns', icon: ClipboardList },
  { title: 'Stock Ledger', to: '/inventory/stock-ledger', icon: BookOpenCheck },
] as const;

const clinicLabNav = [
  { title: 'Lab Orders', to: '/lab/orders', icon: ClipboardList },
  { title: 'Lab Services', to: '/lab/services', icon: FlaskConical },
  { title: 'Lab Expenses', to: '/lab/expenses', icon: Receipt },
] as const;

const clinicFinanceNav = [
  { title: 'Daily Cash Book', to: '/finance/cash-book', icon: BookOpenCheck },
  { title: 'Cash & Banks', to: '/finance/cash-drawer', icon: Landmark },
  { title: 'Cheques', to: '/finance/cheques', icon: Receipt },
  { title: 'Outstanding', to: '/finance/outstanding', icon: Scale },
] as const;

const CASH_AND_BANKS_PATHS = [
  '/finance/cash-drawer',
  '/finance/banks',
  '/finance/ledger',
];

function isFinanceNavItemActive(pathname: string, to: string): boolean {
  if (to === '/finance/cash-drawer') {
    return CASH_AND_BANKS_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  }
  return pathname === to || pathname.startsWith(`${to}/`);
}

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

  const financeNavItems =
    user?.role === 'clinic_doctor' || user?.role === 'clinic_receptionist'
      ? ([] as const)
      : clinicFinanceNav;

  const isFinanceActive = financeNavItems.some((item) =>
    isFinanceNavItemActive(location.pathname, item.to),
  );

  const [financeOpen, setFinanceOpen] = useState(isFinanceActive);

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
    const wasFinance = prevPathRef.current.startsWith('/finance');
    const isNowFinance = location.pathname.startsWith('/finance');
    if (!wasFinance && isNowFinance) {
      setFinanceOpen(true);
    }
    const wasLab = prevPathRef.current.startsWith('/lab');
    const isNowLab = location.pathname.startsWith('/lab');
    if (!wasLab && isNowLab) {
      setLabOpen(true);
    }
    prevPathRef.current = location.pathname;
  }, [location.pathname]);

  const isDoctor = user?.role === 'clinic_doctor';
  const { themeId: doctorThemeId, theme: doctorTheme, setDoctorTheme } = useDoctorTheme();

  return (
    <Sidebar
      collapsible="icon"
      variant={isDoctor ? 'floating' : 'sidebar'}
      className={
        isDoctor
          ? '[&_[data-slot=sidebar-inner]]:rounded-3xl [&_[data-slot=sidebar-inner]]:border-white/80 [&_[data-slot=sidebar-inner]]:bg-white/60 [&_[data-slot=sidebar-inner]]:backdrop-blur-xl [&_[data-slot=sidebar-inner]]:shadow-[0_8px_32px_rgba(15,23,42,0.06)] dark:[&_[data-slot=sidebar-inner]]:border-white/15 dark:[&_[data-slot=sidebar-inner]]:bg-slate-900/55'
          : undefined
      }
    >
      <SidebarHeader
        className={
          isDoctor
            ? 'h-14 justify-center px-2'
            : 'h-14 justify-center border-b border-sidebar-border/60 px-2'
        }
      >
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" className="pointer-events-none">
              <div
                className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[var(--doctor-accent,#2563EB)] text-[var(--doctor-accent-fg,#FFFFFF)] shadow-xs transition-colors"
              >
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
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.title}
                        className={isDoctor ? 'rounded-full' : 'rounded-xl transition-all'}
                        style={
                          active
                            ? {
                                backgroundColor: doctorTheme.accent,
                                color: doctorTheme.accentForeground,
                              }
                            : undefined
                        }
                      >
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
                          const matchesItem =
                            location.pathname === item.to ||
                            location.pathname.startsWith(`${item.to}/`);
                          const hasMoreSpecificMatch = inventoryNavItems.some(
                            (other) =>
                              other.to !== item.to &&
                              other.to.startsWith(`${item.to}/`) &&
                              (location.pathname === other.to ||
                                location.pathname.startsWith(`${other.to}/`)),
                          );
                          const active = matchesItem && !hasMoreSpecificMatch;
                          return (
                            <SidebarMenuSubItem key={item.title}>
                              <SidebarMenuSubButton
                                asChild
                                isActive={active}
                                className="rounded-xl transition-all"
                                style={
                                  active
                                    ? {
                                        backgroundColor: doctorTheme.accent,
                                        color: doctorTheme.accentForeground,
                                      }
                                    : undefined
                                }
                              >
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
                              <SidebarMenuSubButton
                                asChild
                                isActive={active}
                                className="rounded-xl transition-all"
                                style={
                                  active
                                    ? {
                                        backgroundColor: doctorTheme.accent,
                                        color: doctorTheme.accentForeground,
                                      }
                                    : undefined
                                }
                              >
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

              {financeNavItems.length > 0 ? (
                <Collapsible
                  open={financeOpen}
                  onOpenChange={setFinanceOpen}
                  className="group/collapsible"
                >
                  <SidebarMenuItem>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton
                        tooltip="Finance"
                        isActive={isFinanceActive && !financeOpen}
                        className={isFinanceActive ? 'cursor-pointer font-medium' : 'cursor-pointer'}
                      >
                        <Landmark className="size-4" />
                        <span>Finance</span>
                        <ChevronRight className="ml-auto size-4 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90 group-data-[collapsible=icon]:hidden" />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub>
                        {financeNavItems.map((item) => {
                          const active = isFinanceNavItemActive(location.pathname, item.to);
                          return (
                            <SidebarMenuSubItem key={item.title}>
                              <SidebarMenuSubButton
                                asChild
                                isActive={active}
                                className="rounded-xl transition-all"
                                style={
                                  active
                                    ? {
                                        backgroundColor: doctorTheme.accent,
                                        color: doctorTheme.accentForeground,
                                      }
                                    : undefined
                                }
                              >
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
                              <SidebarMenuSubButton
                                asChild
                                isActive={active}
                                className="rounded-xl transition-all"
                                style={
                                  active
                                    ? {
                                        backgroundColor: doctorTheme.accent,
                                        color: doctorTheme.accentForeground,
                                      }
                                    : undefined
                                }
                              >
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

      <SidebarFooter className="p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  className="relative cursor-pointer overflow-hidden rounded-full border border-white/80 bg-white/65 px-2.5 shadow-2xs transition-colors hover:bg-white/90 data-[state=open]:bg-white/90 dark:border-white/15 dark:bg-white/[0.06]"
                >
                  <HelloDocPatternOverlay />
                  <Avatar className="relative z-10 size-8 rounded-full">
                    <AvatarFallback
                      className="rounded-full bg-[var(--doctor-accent,#2563EB)] font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]"
                      style={{
                        backgroundColor: doctorTheme.accent,
                        color: doctorTheme.accentForeground,
                      }}
                    >
                      {initials(user?.name ?? 'U')}
                    </AvatarFallback>
                  </Avatar>
                  <div className="relative z-10 grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{user?.name}</span>
                    <span className="truncate text-xs text-muted-foreground">{user?.email}</span>
                  </div>
                  <Settings className="relative z-10 ml-auto size-4 text-muted-foreground" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="w-[--radix-dropdown-menu-trigger-width] min-w-60 rounded-3xl border border-white/80 bg-white/85 p-2 shadow-[0_16px_44px_rgba(15,23,42,0.14)] backdrop-blur-2xl dark:border-white/15 dark:bg-slate-900/85"
                side="bottom"
                align="end"
                sideOffset={4}
              >
                <DropdownMenuLabel className="p-0 font-normal">
                  <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                    <Avatar className="size-8 rounded-full">
                      <AvatarFallback
                        className="rounded-full bg-[var(--doctor-accent,#2563EB)] font-semibold text-[var(--doctor-accent-fg,#FFFFFF)]"
                        style={{
                          backgroundColor: doctorTheme.accent,
                          color: doctorTheme.accentForeground,
                        }}
                      >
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
                <div className="px-2 py-2">
                  <div className="mb-2 flex items-center justify-between text-[11px]">
                    <span className="font-semibold uppercase tracking-wider text-muted-foreground">
                      Color Theme
                    </span>
                    <span className="font-medium text-foreground">{doctorTheme.label}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {DOCTOR_THEME_LIST.map((opt) => {
                      const selected = opt.id === doctorThemeId;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          title={opt.label}
                          aria-label={opt.label}
                          onClick={() => setDoctorTheme(opt.id)}
                          className={
                            selected
                              ? 'flex h-8 w-full cursor-pointer items-center justify-center rounded-full border border-black/15 ring-2 ring-foreground/25 ring-offset-2 ring-offset-background transition-transform dark:border-white/20 dark:ring-white/40'
                              : 'flex h-8 w-full cursor-pointer items-center justify-center rounded-full border border-black/10 opacity-85 transition-all hover:scale-105 hover:opacity-100 dark:border-white/15'
                          }
                          style={{ backgroundColor: opt.swatch }}
                        >
                          {selected ? (
                            <Check
                              className="size-3.5"
                              style={{ color: opt.accentForeground }}
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer rounded-full px-3 text-destructive focus:text-destructive"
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
