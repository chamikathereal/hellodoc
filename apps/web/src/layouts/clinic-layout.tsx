import { useEffect, useLayoutEffect, useState, type CSSProperties } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AppSidebar } from '@/components/app-sidebar';
import { ModeToggle } from '@/components/mode-toggle';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { useDoctorTheme } from '@/features/doctor/doctor-theme';
import { api } from '@/lib/api';
import { useClinicAuth } from '@/lib/auth';

type Crumb = { label: string; to?: string };

function buildBreadcrumbs(pathname: string, title?: string): Crumb[] {
  if (pathname.startsWith('/doctors/new')) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Doctors', to: '/doctors' },
      { label: 'New' },
    ];
  }
  if (/^\/doctors\/[^/]+\/edit/.test(pathname)) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Doctors', to: '/doctors' },
      { label: 'Edit' },
    ];
  }
  if (/^\/doctors\/[^/]+/.test(pathname)) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Doctors', to: '/doctors' },
      { label: 'Profile' },
    ];
  }
  if (pathname.startsWith('/doctors')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Doctors' }];
  }

  if (pathname.startsWith('/sessions/new')) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Sessions', to: '/sessions' },
      { label: 'New' },
    ];
  }
  if (/^\/sessions\/[^/]+\/queue/.test(pathname)) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Sessions', to: '/sessions' },
      { label: 'Queue' },
    ];
  }
  if (/^\/sessions\/[^/]+/.test(pathname)) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Sessions', to: '/sessions' },
      { label: 'Detail' },
    ];
  }
  if (pathname.startsWith('/sessions')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Sessions' }];
  }

  if (pathname.startsWith('/patients/new')) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Patients', to: '/patients' },
      { label: 'New' },
    ];
  }
  if (/^\/patients\/[^/]+\/edit/.test(pathname)) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Patients', to: '/patients' },
      { label: 'Edit' },
    ];
  }
  if (/^\/patients\/[^/]+/.test(pathname)) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Patients', to: '/patients' },
      { label: 'Detail' },
    ];
  }
  if (pathname.startsWith('/patients')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Patients' }];
  }

  if (pathname.startsWith('/appointments/new')) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Appointments', to: '/appointments' },
      { label: 'New' },
    ];
  }
  if (/^\/appointments\/[^/]+/.test(pathname)) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Appointments', to: '/appointments' },
      { label: 'Detail' },
    ];
  }
  if (pathname.startsWith('/appointments')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Appointments' }];
  }

  if (pathname.startsWith('/doctor/worklist')) {
    return [{ label: 'Doctor', to: '/doctor/worklist' }, { label: 'Worklist' }];
  }
  if (pathname.startsWith('/doctor/calendar')) {
    return [{ label: 'Doctor', to: '/doctor/worklist' }, { label: 'Calendar' }];
  }
  if (pathname.startsWith('/consultations/')) {
    return [{ label: 'Doctor', to: '/doctor/worklist' }, { label: 'Consultation' }];
  }

  if (pathname.startsWith('/pos')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Pharmacy & Lab POS' }];
  }
  if (pathname.startsWith('/billing/invoices/new')) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Invoices', to: '/billing/invoices' },
      { label: 'New' },
    ];
  }
  if (/^\/billing\/invoices\/[^/]+/.test(pathname)) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Invoices', to: '/billing/invoices' },
      { label: 'Detail' },
    ];
  }
  if (pathname.startsWith('/billing/invoices')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Invoices' }];
  }
  if (pathname.startsWith('/billing/services')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Services' }];
  }
  if (pathname.startsWith('/billing/payments')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Payments' }];
  }
  if (pathname.startsWith('/billing/reports')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Billing reports' }];
  }
  if (pathname.startsWith('/finance/cash-drawer')) {
    return [{ label: 'Finance', to: '/finance/cash-drawer' }, { label: 'Cash Drawer' }];
  }
  if (pathname.startsWith('/finance/banks')) {
    return [{ label: 'Finance', to: '/finance/cash-drawer' }, { label: 'Banks' }];
  }
  if (pathname.startsWith('/finance/ledger')) {
    return [{ label: 'Finance', to: '/finance/cash-drawer' }, { label: 'Money Ledger' }];
  }
  if (pathname.startsWith('/finance/cheques')) {
    return [{ label: 'Finance', to: '/finance/cash-drawer' }, { label: 'Cheques' }];
  }
  if (pathname.startsWith('/finance/outstanding')) {
    return [{ label: 'Finance', to: '/finance/cash-drawer' }, { label: 'Outstanding' }];
  }
  if (pathname.startsWith('/settings/billing')) {
    return [{ label: 'Settings', to: '/settings/notifications' }, { label: 'Billing' }];
  }
  if (pathname.startsWith('/notifications')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'SMS History' }];
  }
  if (pathname.startsWith('/settings/notifications')) {
    return [{ label: 'Settings', to: '/settings/notifications' }, { label: 'Notifications' }];
  }
  if (pathname.startsWith('/change-password')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Change password' }];
  }
  if (pathname.startsWith('/dashboard')) {
    return [{ label: 'Clinic' }, { label: 'Dashboard' }];
  }

  if (pathname.startsWith('/suppliers/cashbook')) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Supplier Management', to: '/suppliers' },
      { label: 'Cash Book' },
    ];
  }
  if (/^\/suppliers\/[^/]+/.test(pathname)) {
    return [
      { label: 'Clinic', to: '/dashboard' },
      { label: 'Supplier Management', to: '/suppliers' },
      { label: 'Profile' },
    ];
  }
  if (pathname.startsWith('/suppliers')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Supplier Management' }];
  }
  if (pathname.startsWith('/inventory/stock-master')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Stock Master' }];
  }
  if (pathname.startsWith('/inventory/grns')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'GRN' }];
  }
  if (pathname.startsWith('/inventory/stock-ledger')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Stock Ledger' }];
  }
  if (pathname.startsWith('/lab/orders')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Lab Orders' }];
  }
  if (pathname.startsWith('/lab/services')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Lab Services' }];
  }
  if (pathname.startsWith('/lab/expenses')) {
    return [{ label: 'Clinic', to: '/dashboard' }, { label: 'Lab Expenses' }];
  }

  return [{ label: 'HelloDoc', to: '/dashboard' }, { label: title ?? 'Clinic' }];
}

export function ClinicLayout({ title }: { title?: string }) {
  const { user, loading } = useClinicAuth();
  const { theme: doctorTheme } = useDoctorTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [clinicName, setClinicName] = useState<string | null>(null);
  const isFinanceRoute = location.pathname.startsWith('/finance');
  const crumbs = buildBreadcrumbs(location.pathname, title);
  const historyIdx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
  const fallbackParent = [...crumbs].reverse().find((c) => Boolean(c.to))?.to;
  const showBack = historyIdx > 0 || crumbs.length > 2;

  const handleBack = () => {
    if (historyIdx > 0) {
      navigate(-1);
    } else if (fallbackParent) {
      navigate(fallbackParent);
    }
  };

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.add('clinic-theme');
    return () => {
      root.classList.remove('clinic-theme');
    };
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const vars: Array<[string, string]> = [
      ['--doctor-accent', doctorTheme.accent],
      ['--doctor-accent-hover', doctorTheme.accentHover],
      ['--doctor-accent-fg', doctorTheme.accentForeground],
      ['--doctor-accent-soft', doctorTheme.accentSoft],
      ['--doctor-accent-text-light', doctorTheme.accentText],
      ['--doctor-accent-text-dark', doctorTheme.accentTextDark],
      ['--doctor-accent-2', doctorTheme.accentSecondary],
      ['--doctor-accent-2-text-light', doctorTheme.accentSecondaryText],
      ['--doctor-accent-2-text-dark', doctorTheme.accentSecondaryTextDark],
      ['--doctor-accent-3', doctorTheme.accentTertiary],
      ['--doctor-hover-light', doctorTheme.hoverLight],
      ['--doctor-hover-dark', doctorTheme.hoverDark],
      ['--doctor-hero-bg', doctorTheme.heroGradient],
      ['--doctor-hero-fg', doctorTheme.heroForeground],
      ['--doctor-hero-shadow', doctorTheme.heroShadow],
      ['--doctor-hero-soft-bg', doctorTheme.softHeroGradient],
      ['--doctor-hero-soft-border', doctorTheme.softHeroBorder],
      ['--doctor-hero-soft-shadow', doctorTheme.softHeroShadow],
      ['--primary', doctorTheme.accent],
      ['--primary-foreground', doctorTheme.accentForeground],
      ['--ring', doctorTheme.accent],
      ['--sidebar-primary', doctorTheme.accent],
      ['--sidebar-primary-foreground', doctorTheme.accentForeground],
      ['--sidebar-ring', doctorTheme.accent],
    ];
    if (isFinanceRoute) {
      for (const [k] of vars) {
        root.style.removeProperty(k);
      }
      return;
    }
    for (const [k, v] of vars) {
      root.style.setProperty(k, v);
    }
    return () => {
      for (const [k] of vars) {
        root.style.removeProperty(k);
      }
    };
  }, [doctorTheme, isFinanceRoute]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    api<{ clinicName: string }>('/clinic/me', { toast: false })
      .then((me) => {
        if (!cancelled) setClinicName(me.clinicName);
      })
      .catch(() => {
        if (!cancelled) setClinicName(user.clinicName);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Verifying session…
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }

  const doctorStyle: CSSProperties = {
    '--doctor-accent': doctorTheme.accent,
    '--doctor-accent-hover': doctorTheme.accentHover,
    '--doctor-accent-fg': doctorTheme.accentForeground,
    '--doctor-accent-soft': doctorTheme.accentSoft,
    '--doctor-accent-2': doctorTheme.accentSecondary,
    '--doctor-accent-3': doctorTheme.accentTertiary,
    '--doctor-hero-bg': doctorTheme.heroGradient,
    '--doctor-hero-fg': doctorTheme.heroForeground,
    '--doctor-hero-shadow': doctorTheme.heroShadow,
    '--doctor-hero-soft-bg': doctorTheme.softHeroGradient,
    '--doctor-hero-soft-border': doctorTheme.softHeroBorder,
    '--doctor-hero-soft-shadow': doctorTheme.softHeroShadow,
  } as CSSProperties;

  return (
    <div style={isFinanceRoute ? undefined : doctorStyle} className="contents">
    <SidebarProvider>
      <AppSidebar clinicName={clinicName} />
      {/* min-w-0: wide tables scroll inside their own container instead of widening the page on tablets. */}
      <SidebarInset className="relative min-w-0 bg-background">
        {location.pathname === '/dashboard' ||
        location.pathname === '/doctors' ||
        location.pathname.startsWith('/doctors/') ||
        location.pathname === '/sessions' ||
        location.pathname.startsWith('/sessions/') ||
        location.pathname === '/patients' ||
        location.pathname.startsWith('/patients/') ||
        location.pathname === '/appointments' ||
        location.pathname.startsWith('/appointments/') ||
        location.pathname === '/pos' ||
        location.pathname.startsWith('/billing/invoices') ||
        location.pathname.startsWith('/suppliers') ||
        location.pathname.startsWith('/inventory/') ||
        location.pathname === '/notifications' ||
        location.pathname === '/billing/services' ||
        location.pathname === '/billing/reports' ||
        location.pathname.startsWith('/lab/') ||
        location.pathname.startsWith('/settings') ||
        location.pathname === '/doctor/worklist' ||
        location.pathname === '/doctor/calendar' ||
        location.pathname.startsWith('/consultations/') ? (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 hidden overflow-hidden dark:block"
          >
            <div
              className="absolute -top-20 -right-20 h-[540px] w-[540px] rounded-full blur-3xl transition-colors duration-300"
              style={{
                backgroundColor: doctorTheme.glowTopRight,
              }}
            />
            <div
              className="absolute -right-16 -bottom-24 h-[620px] w-[660px] rounded-full blur-3xl transition-colors duration-300"
              style={{
                backgroundColor: doctorTheme.glowBottomRight,
              }}
            />
            <div
              className="absolute top-1/3 right-[12%] h-[420px] w-[420px] rounded-full blur-3xl transition-colors duration-300"
              style={{
                backgroundColor: doctorTheme.glowMid,
              }}
            />
            <div
              className="absolute -bottom-24 -left-20 h-[360px] w-[380px] rounded-full blur-3xl transition-colors duration-300"
              style={{
                backgroundColor: doctorTheme.glowBottomLeft,
              }}
            />
          </div>
        ) : null}
        <header
          className={
            user?.role === 'clinic_doctor'
              ? 'sticky top-3 z-20 mx-4 mt-2.5 flex h-13 shrink-0 items-center gap-2 rounded-full border border-white/80 bg-white/60 px-4 shadow-[0_8px_28px_rgba(15,23,42,0.05)] backdrop-blur-xl md:mx-6 lg:mx-8 dark:border-white/15 dark:bg-slate-900/55'
              : 'sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b border-white/75 bg-white/52 px-4 backdrop-blur-xl md:px-6 dark:border-white/12 dark:bg-slate-900/45'
          }
        >
          <SidebarTrigger className="-ml-1" />
          {showBack ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleBack}
              aria-label="Go back"
              title="Back"
              className="size-8 cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-4" />
            </Button>
          ) : null}
          {user?.role !== 'clinic_doctor' ? (
            <Separator orientation="vertical" className="mr-1 h-4" />
          ) : null}
          <Breadcrumb className="min-w-0">
            <BreadcrumbList className="flex-nowrap">
              {crumbs.map((crumb, idx) => {
                const isLast = idx === crumbs.length - 1;
                return (
                  <span key={`${crumb.label}-${idx}`} className="inline-flex items-center gap-1.5">
                    {idx > 0 ? <BreadcrumbSeparator className="hidden md:block" /> : null}
                    <BreadcrumbItem className={isLast ? 'min-w-0' : 'hidden md:block'}>
                      {isLast || !crumb.to ? (
                        <BreadcrumbPage className="truncate text-xs font-semibold tracking-[0.14em] text-foreground uppercase">
                          {crumb.label}
                        </BreadcrumbPage>
                      ) : (
                        <BreadcrumbLink asChild>
                          <Link
                            to={crumb.to}
                            className="text-xs font-semibold tracking-[0.14em] text-primary uppercase hover:underline"
                          >
                            {crumb.label}
                          </Link>
                        </BreadcrumbLink>
                      )}
                    </BreadcrumbItem>
                  </span>
                );
              })}
            </BreadcrumbList>
          </Breadcrumb>
          <div className="ml-auto flex items-center gap-2">
            {clinicName ? (
              <span className="hidden rounded-full border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-muted-foreground sm:inline-flex">
                {clinicName}
              </span>
            ) : null}
            <ModeToggle />
          </div>
        </header>
        <main className="relative z-10 flex flex-1 flex-col bg-transparent px-4 py-3 md:px-6 md:py-4 lg:px-8 lg:py-4">
          <div
            key={location.pathname}
            className="animate-page-enter mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6"
          >
            <Outlet context={{ clinicName }} />
          </div>
        </main>
      </SidebarInset>
    </SidebarProvider>
    </div>
  );
}
