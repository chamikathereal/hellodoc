import { type ReactNode, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BellRing, CheckCircle2, Loader2, MessageSquare, Minus, Plus, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '@/features/dashboard/glass';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';
import { cn } from '@/lib/utils';

type Settings = {
  enabled: boolean;
  bookingConfirmationEnabled: boolean;
  cancellationEnabled: boolean;
  rescheduleEnabled: boolean;
  approachingTurnEnabled: boolean;
  delayAlertEnabled: boolean;
  invoiceCompletedEnabled: boolean;
  approachingThreshold: number;
  approvedSenderId: string | null;
  language: string;
};

function SettingSwitchRow({
  id,
  title,
  description,
  checked,
  onCheckedChange,
  children,
}: {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children?: ReactNode;
}) {
  return (
    <div className="py-3.5 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-0.5">
          <Label htmlFor={id} className="cursor-pointer text-sm font-medium text-foreground">
            {title}
          </Label>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} className="mt-0.5" />
      </div>
      {children}
    </div>
  );
}

export function NotificationSettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [savedSettings, setSavedSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const data = await api<Settings>('/clinic/notification-settings');
        setSettings(data);
        setSavedSettings(data);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Failed to load settings');
      }
    })();
  }, []);

  if (error && !settings) {
    return <p className="text-sm text-destructive">{error}</p>;
  }
  if (!settings || !savedSettings) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-9 w-64" />
        <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
          <Skeleton className="h-96 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  const isDirty =
    settings.enabled !== savedSettings.enabled ||
    settings.bookingConfirmationEnabled !== savedSettings.bookingConfirmationEnabled ||
    settings.cancellationEnabled !== savedSettings.cancellationEnabled ||
    settings.rescheduleEnabled !== savedSettings.rescheduleEnabled ||
    settings.approachingTurnEnabled !== savedSettings.approachingTurnEnabled ||
    settings.delayAlertEnabled !== savedSettings.delayAlertEnabled ||
    settings.invoiceCompletedEnabled !== savedSettings.invoiceCompletedEnabled ||
    settings.approachingThreshold !== savedSettings.approachingThreshold;

  const activeEventsCount = [
    settings.bookingConfirmationEnabled,
    settings.cancellationEnabled,
    settings.rescheduleEnabled,
    settings.approachingTurnEnabled,
    settings.delayAlertEnabled,
    settings.invoiceCompletedEnabled,
  ].filter(Boolean).length;

  const setField = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleSave = async () => {
    setBusy(true);
    setError(null);
    try {
      const updated = await api<Settings>('/clinic/notification-settings', {
        method: 'PATCH',
        json: {
          enabled: settings.enabled,
          bookingConfirmationEnabled: settings.bookingConfirmationEnabled,
          cancellationEnabled: settings.cancellationEnabled,
          rescheduleEnabled: settings.rescheduleEnabled,
          approachingTurnEnabled: settings.approachingTurnEnabled,
          delayAlertEnabled: settings.delayAlertEnabled,
          invoiceCompletedEnabled: settings.invoiceCompletedEnabled,
          approachingThreshold: settings.approachingThreshold,
        },
      });
      setSettings(updated);
      setSavedSettings(updated);
      notify.success('Settings saved');
    } catch (err) {
      const message = notify.error(err, 'Save failed');
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl md:text-3xl">
            SMS notifications
          </h1>
          <p className="mt-0.5 hidden text-sm text-muted-foreground sm:block">
            Control which appointment events send SMS. Gateway credentials are managed by the platform.
          </p>
        </div>
        {isDirty ? (
          <Badge tone="pending" className="gap-1.5 rounded-full px-3 py-1 font-medium">
            <span className="size-1.5 rounded-full bg-amber-500" />
            Unsaved changes
          </Badge>
        ) : (
          <Badge
            tone={settings.enabled ? 'active' : 'suspended'}
            className="gap-1.5 rounded-full px-3 py-1 font-medium"
          >
            <span
              className={
                settings.enabled
                  ? 'size-1.5 rounded-full bg-emerald-500'
                  : 'size-1.5 rounded-full bg-slate-400'
              }
            />
            {settings.enabled ? 'SMS Active' : 'SMS Paused'}
          </Badge>
        )}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Card className={cn(LIQUID_GLASS_CARD, 'overflow-hidden')}>
          <CardHeader className="border-b border-white/60 pb-4 dark:border-white/10">
            <div className="flex items-center gap-3">
              <div className={GLASS_ICON_CIRCLE}>
                <MessageSquare className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
              </div>
              <div>
                <CardTitle className="text-base font-semibold">Appointment events</CardTitle>
                <CardDescription className="text-xs">
                  Choose which appointment lifecycle events trigger an SMS to the patient.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent
            className={cn(
              'divide-y divide-white/50 pt-5 transition-opacity dark:divide-white/10',
              !settings.enabled && 'opacity-60',
            )}
          >
            <SettingSwitchRow
              id="booking-confirmation"
              title="Booking confirmation"
              description="Send an SMS when a new appointment is booked."
              checked={settings.bookingConfirmationEnabled}
              onCheckedChange={(checked) => setField('bookingConfirmationEnabled', checked)}
            />
            <SettingSwitchRow
              id="cancellation"
              title="Cancellation"
              description="Notify the patient when an appointment is cancelled."
              checked={settings.cancellationEnabled}
              onCheckedChange={(checked) => setField('cancellationEnabled', checked)}
            />
            <SettingSwitchRow
              id="reschedule"
              title="Reschedule"
              description="Send updated time and token details when rescheduled."
              checked={settings.rescheduleEnabled}
              onCheckedChange={(checked) => setField('rescheduleEnabled', checked)}
            />
            <SettingSwitchRow
              id="approaching-turn"
              title="Approaching-turn alerts"
              description="Alert the patient when their turn in the queue is coming up."
              checked={settings.approachingTurnEnabled}
              onCheckedChange={(checked) => setField('approachingTurnEnabled', checked)}
            >
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--doctor-accent,#2563EB)]/[0.05] px-4 py-3 dark:bg-sky-400/[0.06]">
                <div className="space-y-0.5">
                  <Label htmlFor="threshold" className="text-xs font-semibold text-foreground">
                    Approaching threshold (patients ahead)
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Trigger alert when this many patients remain ahead (1–20).
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 rounded-full border border-white/80 bg-white/80 p-1 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-950/60">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Decrease threshold"
                    disabled={settings.approachingThreshold <= 1}
                    onClick={() =>
                      setField('approachingThreshold', Math.max(1, settings.approachingThreshold - 1))
                    }
                    className="size-7 cursor-pointer rounded-full text-muted-foreground hover:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] hover:text-[var(--doctor-accent-text,#2563EB)]"
                  >
                    <Minus className="size-3.5" />
                  </Button>
                  <input
                    id="threshold"
                    type="text"
                    inputMode="numeric"
                    aria-label="Approaching threshold"
                    value={settings.approachingThreshold}
                    onChange={(e) => {
                      const num = Number(e.target.value.replace(/\D/g, ''));
                      if (!Number.isNaN(num)) {
                        setField('approachingThreshold', Math.min(20, Math.max(1, num || 1)));
                      }
                    }}
                    className="w-8 bg-transparent text-center text-sm font-semibold text-foreground tabular-nums focus:outline-hidden"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Increase threshold"
                    disabled={settings.approachingThreshold >= 20}
                    onClick={() =>
                      setField('approachingThreshold', Math.min(20, settings.approachingThreshold + 1))
                    }
                    className="size-7 cursor-pointer rounded-full text-muted-foreground hover:bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] hover:text-[var(--doctor-accent-text,#2563EB)]"
                  >
                    <Plus className="size-3.5" />
                  </Button>
                </div>
              </div>
            </SettingSwitchRow>
            <SettingSwitchRow
              id="delay-alerts"
              title="Session delay alerts"
              description="Notify waiting patients if the doctor's session is delayed."
              checked={settings.delayAlertEnabled}
              onCheckedChange={(checked) => setField('delayAlertEnabled', checked)}
            />
            <SettingSwitchRow
              id="invoice-completed"
              title="Invoice completed"
              description="Send an SMS when a patient invoice is paid in full (skipped for walk-in customers)."
              checked={settings.invoiceCompletedEnabled}
              onCheckedChange={(checked) => setField('invoiceCompletedEnabled', checked)}
            />
          </CardContent>

          <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-white/60 bg-white/40 py-3.5 dark:border-white/10 dark:bg-white/[0.02]">
            <div className="text-xs">
              {error ? (
                <p className="font-medium text-destructive">{error}</p>
              ) : isDirty ? (
                <span className="inline-flex items-center gap-2 font-medium text-amber-600 dark:text-amber-400">
                  <span className="size-2 rounded-full bg-amber-500" />
                  You have unsaved changes
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                  All changes saved
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isDirty ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 dark:border-white/15 dark:bg-white/[0.06]"
                  disabled={busy}
                  onClick={() => {
                    setSettings(savedSettings);
                    setError(null);
                  }}
                >
                  Discard
                </Button>
              ) : null}
              <Button
                type="button"
                disabled={busy || !isDirty}
                onClick={handleSave}
                className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-5 font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
              >
                {busy ? (
                  <>
                    <Loader2 className="mr-1.5 size-4 animate-spin" />
                    Saving…
                  </>
                ) : (
                  'Save settings'
                )}
              </Button>
            </div>
          </CardFooter>
        </Card>

        <div className="space-y-5">
          <Card className={LIQUID_GLASS_CARD}>
            <CardHeader className="border-b border-white/60 pb-4 dark:border-white/10">
              <div className="flex items-center gap-3">
                <div className={GLASS_ICON_CIRCLE}>
                  <ShieldCheck className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                </div>
                <div>
                  <CardTitle className="text-base font-semibold">Delivery</CardTitle>
                  <CardDescription className="text-xs">
                    Master switch and platform-managed sender identity.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-5">
              <SettingSwitchRow
                id="sms-enabled"
                title="SMS notifications enabled"
                description="Master toggle for all automated patient SMS notifications."
                checked={settings.enabled}
                onCheckedChange={(checked) => setField('enabled', checked)}
              />
              <Separator className="bg-white/50 dark:bg-white/10" />
              <div className="space-y-2">
                <Label htmlFor="sender-id" className="flex items-center gap-1.5 text-xs font-semibold">
                  Approved sender ID
                </Label>
                <Input
                  id="sender-id"
                  value={settings.approvedSenderId ?? 'Platform managed'}
                  disabled
                  className="h-9 rounded-full border-white/80 bg-white/55 dark:border-white/15 dark:bg-white/[0.04]"
                />
                <p className="text-xs text-muted-foreground">
                  Provisioned and verified by the platform gateway.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className={LIQUID_GLASS_CARD}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-white/60 pb-4 dark:border-white/10">
              <div className="flex items-center gap-3">
                <div className={GLASS_ICON_CIRCLE}>
                  <BellRing className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
                </div>
                <div>
                  <CardTitle className="text-base font-semibold">Delivery overview</CardTitle>
                  <CardDescription className="text-xs">
                    Current clinic SMS configuration summary.
                  </CardDescription>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                asChild
                className="h-8 shrink-0 cursor-pointer rounded-full border-white/80 bg-white/70 px-3 text-xs backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
              >
                <Link to="/notifications" className="gap-1.5">
                  SMS History
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-1 pt-4 text-sm">
              <div className="flex items-center justify-between border-b border-white/50 py-2 dark:border-white/10">
                <span className="text-muted-foreground">Gateway status</span>
                <span className="font-medium text-foreground">
                  {settings.enabled ? 'Enabled' : 'Paused'}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-white/50 py-2 dark:border-white/10">
                <span className="text-muted-foreground">Active event triggers</span>
                <span className="font-medium text-foreground tabular-nums">{activeEventsCount} of 6</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-muted-foreground">Queue alert threshold</span>
                <span className="font-medium text-foreground tabular-nums">
                  {settings.approachingThreshold} patient{settings.approachingThreshold === 1 ? '' : 's'} ahead
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
