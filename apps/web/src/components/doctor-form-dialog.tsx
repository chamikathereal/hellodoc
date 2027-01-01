import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { CatalogCombobox } from '@/components/catalog-combobox';
import { PasswordField } from '@/components/password-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/use-mobile';
import { api, ApiError } from '@/lib/api';
import {
  isSriLankanMobile,
  sanitizePhoneInput,
  SRI_LANKA_MOBILE_HINT,
  SRI_LANKA_MOBILE_MESSAGE,
} from '@/lib/phone';
import { notify } from '@/lib/notify';
import type { Doctor } from '@/lib/clinic-types';

const DOCTOR_NAME_REGEX = /^(?=.*\p{L})[\p{L}\s.'’-]+$/u;

const schema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(120, 'Full name must be 120 characters or fewer')
    .regex(DOCTOR_NAME_REGEX, 'Full name cannot contain numbers or special characters'),
  displayName: z
    .string()
    .trim()
    .max(120, 'Display name must be 120 characters or fewer')
    .refine(
      (v) => v === '' || DOCTOR_NAME_REGEX.test(v),
      'Display name cannot contain numbers or special characters',
    )
    .optional(),
  specializationId: z.string().uuid('Select a specialization'),
  qualificationId: z.string().uuid('Select a qualification'),
  contactNumber: z
    .string()
    .trim()
    .refine((v) => v === '' || isSriLankanMobile(v), SRI_LANKA_MOBILE_MESSAGE)
    .optional(),
  email: z.string().trim().email('Enter a valid email address').optional().or(z.literal('')),
  confirmDuplicate: z.boolean().optional(),
});

/** Phone is required when registering a doctor; older profiles without one can still be edited. */
const createSchema = schema.extend({
  contactNumber: z
    .string()
    .trim()
    .min(1, 'Phone number is required')
    .refine((v) => v === '' || isSriLankanMobile(v), SRI_LANKA_MOBILE_MESSAGE),
});

type FormValues = z.infer<typeof schema>;

function buildDisplayNameSuggestions(fullName: string): string[] {
  const trimmed = fullName.trim().replace(/\s+/g, ' ');
  if (!trimmed) return [];
  const base = trimmed.replace(/^(dr\.?|prof\.?)\s+/i, '').trim();
  if (!base) return [];
  const parts = base.split(' ').filter(Boolean);
  const candidates = [
    `Dr. ${base}`,
    parts.length > 2 ? `Dr. ${parts[0]} ${parts[parts.length - 1]}` : '',
    parts.length > 1 ? `Dr. ${parts[0]}` : '',
    base,
  ].filter(Boolean);
  return Array.from(new Set(candidates));
}

export function DoctorFormDialog({
  open,
  onOpenChange,
  doctorId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doctorId?: string | null;
  onSaved?: (doctor: Doctor) => void;
}) {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const isEdit = Boolean(doctorId);
  const [version, setVersion] = useState<number | null>(null);
  const [registrationNumber, setRegistrationNumber] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [duplicatePrompt, setDuplicatePrompt] = useState(false);
  const [specName, setSpecName] = useState('');
  const [qualName, setQualName] = useState('');
  const [loadingDoctor, setLoadingDoctor] = useState(false);
  const [hasInitialEmail, setHasInitialEmail] = useState(false);
  const [hasLogin, setHasLogin] = useState(false);
  const [duplicateEmail, setDuplicateEmail] = useState(false);
  const [createLogin, setCreateLogin] = useState(false);
  const [loginPassword, setLoginPassword] = useState('DoctorPass123!');
  const [loginPasswordError, setLoginPasswordError] = useState<string | null>(null);
  const [displayNameEdited, setDisplayNameEdited] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(isEdit ? schema : createSchema),
    mode: 'onChange',
    defaultValues: {
      fullName: '',
      displayName: '',
      specializationId: '',
      qualificationId: '',
      contactNumber: '',
      email: '',
      confirmDuplicate: false,
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    setDuplicatePrompt(false);
    setHasInitialEmail(false);
    setHasLogin(false);
    setDuplicateEmail(false);
    setCreateLogin(false);
    setLoginPassword('DoctorPass123!');
    setLoginPasswordError(null);
    setDisplayNameEdited(Boolean(doctorId));

    if (!doctorId) {
      setVersion(null);
      setRegistrationNumber(null);
      setSpecName('');
      setQualName('');
      form.reset({
        fullName: '',
        displayName: '',
        specializationId: '',
        qualificationId: '',
        contactNumber: '',
        email: '',
        confirmDuplicate: false,
      });
      return;
    }

    setLoadingDoctor(true);
    api<Doctor>(`/clinic/doctors/${doctorId}`)
      .then((doctor) => {
        setVersion(doctor.version);
        setRegistrationNumber(doctor.registrationNumber);
        setSpecName(doctor.specialization ?? '');
        setQualName(doctor.qualifications ?? '');
        setHasInitialEmail(Boolean(doctor.email?.trim()));
        setHasLogin(Boolean(doctor.hasLogin));
        form.reset({
          fullName: doctor.fullName,
          displayName: doctor.displayName,
          specializationId: doctor.specializationId ?? '',
          qualificationId: doctor.qualificationId ?? '',
          contactNumber: doctor.contactNumber ?? '',
          email: doctor.email ?? '',
          confirmDuplicate: false,
        });
      })
      .catch((err) =>
        setServerError(err instanceof ApiError ? err.message : 'Doctor not found'),
      )
      .finally(() => setLoadingDoctor(false));
  }, [open, doctorId, form]);

  const emailLocked = isEdit && hasInitialEmail;
  const watchedEmail = form.watch('email');

  useEffect(() => {
    if (!open || loadingDoctor || emailLocked) return;
    const trimmed = (watchedEmail ?? '').trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setDuplicateEmail(false);
      if (form.formState.errors.email?.type === 'manual') {
        form.clearErrors('email');
      }
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ email: trimmed });
      if (doctorId) params.set('excludeId', doctorId);
      api<{ available: boolean }>(`/clinic/doctors/check-email?${params}`, { toast: false })
        .then((res) => {
          if (cancelled) return;
          if (!res.available) {
            setDuplicateEmail(true);
            form.setError('email', { type: 'manual', message: 'Email already registered' });
          } else {
            setDuplicateEmail(false);
            if (form.formState.errors.email?.type === 'manual') {
              form.clearErrors('email');
            }
          }
        })
        .catch(() => {});
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, loadingDoctor, watchedEmail, doctorId, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    if (duplicateEmail) {
      form.setError('email', { type: 'manual', message: 'Email already registered' });
      return;
    }
    if (createLogin && (!isEdit || !hasLogin)) {
      const trimmedEmail = (values.email ?? '').trim();
      if (!trimmedEmail) {
        form.setError('email', { type: 'manual', message: 'Email is required for login access' });
        return;
      }
      if (loginPassword.length < 10) {
        setLoginPasswordError('Password must be at least 10 characters long');
        return;
      }
    }
    setLoginPasswordError(null);
    setServerError(null);
    const payload = {
      ...values,
      displayName: values.displayName || values.fullName,
      email: values.email || undefined,
      contactNumber: values.contactNumber || undefined,
      confirmDuplicate: values.confirmDuplicate || duplicatePrompt,
    };
    try {
      let saved: Doctor;
      if (isEdit) {
        if (version == null) throw new Error('Missing version');
        if (!values.specializationId || !values.qualificationId) {
          const message = 'Specialization and qualification are required';
          setServerError(message);
          notify.validation(message);
          return;
        }
        // confirmDuplicate is create-only; existing email cannot be changed once set.
        const { confirmDuplicate: _confirmDuplicate, ...editable } = payload;
        if (emailLocked) {
          delete editable.email;
        }
        saved = await api<Doctor>(`/clinic/doctors/${doctorId}`, {
          method: 'PATCH',
          json: { ...editable, version },
        });
        if (createLogin && !hasLogin && values.email) {
          const inv = await api<{ acceptUrl: string }>(`/clinic/doctors/${saved.id}/invitations`, {
            method: 'POST',
            json: { email: values.email.trim() },
          });
          const token = new URL(inv.acceptUrl).searchParams.get('token');
          if (!token) throw new Error('Failed to retrieve invite token');
          await api('/doctor/invitations/accept', {
            method: 'POST',
            json: {
              token,
              name: saved.displayName || saved.fullName,
              password: loginPassword,
            },
          });
          notify.success('Doctor profile updated and portal login created.');
        }
      } else {
        saved = await api<Doctor>('/clinic/doctors', { method: 'POST', json: payload });
        if (createLogin && values.email) {
          const inv = await api<{ acceptUrl: string }>(`/clinic/doctors/${saved.id}/invitations`, {
            method: 'POST',
            json: { email: values.email.trim() },
          });
          const token = new URL(inv.acceptUrl).searchParams.get('token');
          if (!token) throw new Error('Failed to retrieve invite token');
          await api('/doctor/invitations/accept', {
            method: 'POST',
            json: {
              token,
              name: saved.displayName || saved.fullName,
              password: loginPassword,
            },
          });
          notify.success('Doctor registered with portal login credentials.');
        }
      }
      onOpenChange(false);
      onSaved?.(saved);
      navigate(`/doctors/${saved.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.message.toLowerCase().includes('similar doctor')) {
        setDuplicatePrompt(true);
        form.setValue('confirmDuplicate', true);
      }
      if (err instanceof ApiError && err.message.toLowerCase().includes('email')) {
        setDuplicateEmail(true);
        form.setError('email', { type: 'manual', message: 'Email already registered' });
        return;
      }
      setServerError(err instanceof ApiError ? err.message : 'Save failed');
    }
  }, (errors) => notify.formErrors(errors));

  const formBody = (
    <form id="doctor-form-dialog" className="space-y-4" onSubmit={onSubmit} noValidate>
      {loadingDoctor ? (
        <p className="text-sm text-muted-foreground">Loading doctor…</p>
      ) : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="doctor-fullName">Full name</Label>
            <Input
              id="doctor-fullName"
              className="h-9 rounded-full border-white/80 bg-white/70 px-3.5 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
              aria-invalid={Boolean(form.formState.errors.fullName)}
              {...form.register('fullName', {
                onChange: (e) => {
                  if (!isEdit && !displayNameEdited) {
                    const nextSuggestions = buildDisplayNameSuggestions(e.target.value);
                    form.setValue('displayName', nextSuggestions[0] ?? '', { shouldValidate: true });
                  }
                },
              })}
            />
            {form.formState.errors.fullName ? (
              <p className="text-xs text-destructive">{form.formState.errors.fullName.message}</p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doctor-displayName">Display name</Label>
            <Input
              id="doctor-displayName"
              placeholder="e.g. Dr. Kasun Perera"
              className="h-9 rounded-full border-white/80 bg-white/70 px-3.5 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
              aria-invalid={Boolean(form.formState.errors.displayName)}
              {...form.register('displayName', {
                onChange: (e) => {
                  setDisplayNameEdited(e.target.value.trim().length > 0);
                },
              })}
            />
            {(() => {
              const suggestions = buildDisplayNameSuggestions(form.watch('fullName') ?? '');
              const currentDisplay = (form.watch('displayName') ?? '').trim();
              if (suggestions.length === 0) return null;
              return (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] text-muted-foreground">Suggestions:</span>
                  {suggestions.map((suggestion) => {
                    const selected = currentDisplay === suggestion;
                    return (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => {
                          setDisplayNameEdited(true);
                          form.setValue('displayName', suggestion, { shouldValidate: true });
                        }}
                        className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                          selected
                            ? 'border-[var(--doctor-accent,#2563EB)]/40 bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] font-semibold text-[var(--doctor-accent-text,#2563EB)]'
                            : 'border-white/80 bg-white/60 text-muted-foreground hover:border-[var(--doctor-accent,#2563EB)]/40 hover:text-foreground dark:border-white/12 dark:bg-white/[0.05]'
                        }`}
                      >
                        {suggestion}
                      </button>
                    );
                  })}
                </div>
              );
            })()}
            {form.formState.errors.displayName ? (
              <p className="text-xs text-destructive">{form.formState.errors.displayName.message}</p>
            ) : null}
          </div>
          {isEdit ? (
            <div className="space-y-1.5">
              <Label>Registration number</Label>
              <Input
                value={registrationNumber ?? ''}
                readOnly
                disabled
                className="h-9 rounded-full border-white/80 bg-white/50 px-3.5 dark:border-white/15 dark:bg-slate-900/40"
              />
            </div>
          ) : null}
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <CatalogCombobox
              label="Specialization"
              kind="specializations"
              value={form.watch('specializationId')}
              selectedName={specName}
              onChange={(idValue, name) => {
                form.setValue('specializationId', idValue, { shouldValidate: true });
                setSpecName(name);
              }}
              error={form.formState.errors.specializationId?.message}
            />
            <CatalogCombobox
              label="Qualifications"
              kind="qualifications"
              value={form.watch('qualificationId')}
              selectedName={qualName}
              onChange={(idValue, name) => {
                form.setValue('qualificationId', idValue, { shouldValidate: true });
                setQualName(name);
              }}
              error={form.formState.errors.qualificationId?.message}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="doctor-phone">
                Phone number{isEdit ? null : <span className="text-destructive"> *</span>}
              </Label>
              <Input
                id="doctor-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder={SRI_LANKA_MOBILE_HINT}
                className="h-9 rounded-full border-white/80 bg-white/70 px-3.5 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55"
                aria-invalid={Boolean(form.formState.errors.contactNumber)}
                {...form.register('contactNumber', {
                  onChange: (e) => {
                    e.target.value = sanitizePhoneInput(e.target.value);
                  },
                })}
              />
              {form.formState.errors.contactNumber ? (
                <p className="text-xs text-destructive">{form.formState.errors.contactNumber.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doctor-email">
                Email{createLogin && (!isEdit || !hasLogin) ? <span className="text-destructive"> *</span> : null}
              </Label>
              <Input
                id="doctor-email"
                type="email"
                readOnly={emailLocked}
                disabled={emailLocked}
                aria-invalid={Boolean(form.formState.errors.email)}
                className={
                  emailLocked
                    ? 'h-9 cursor-not-allowed rounded-full border-white/80 bg-white/50 px-3.5 dark:border-white/15 dark:bg-slate-900/40'
                    : 'h-9 rounded-full border-white/80 bg-white/70 px-3.5 shadow-2xs backdrop-blur-sm dark:border-white/15 dark:bg-slate-900/55'
                }
                {...form.register('email')}
              />
              {form.formState.errors.email ? (
                <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
              ) : null}
            </div>
          </div>
          {!isEdit || !hasLogin ? (
            <div className="space-y-3 rounded-2xl border border-white/70 bg-white/50 p-3.5 backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--doctor-accent-soft,rgba(37,99,235,0.12))] text-[var(--doctor-accent-text,#2563EB)]">
                    <KeyRound className="size-4" />
                  </div>
                  <div>
                    <Label htmlFor="doctor-create-login" className="text-sm font-semibold cursor-pointer">
                      Doctor Portal Login Credentials
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Optional — create sign-in access together with this doctor profile.
                    </p>
                  </div>
                </div>
                <Switch
                  id="doctor-create-login"
                  checked={createLogin}
                  onCheckedChange={(checked) => {
                    setCreateLogin(checked);
                    setLoginPasswordError(null);
                    if (!checked && form.formState.errors.email?.type === 'manual' && !duplicateEmail) {
                      form.clearErrors('email');
                    }
                  }}
                />
              </div>

              {createLogin ? (
                <div className="space-y-2 border-t border-border/60 pt-3">
                  <PasswordField
                    id="doctor-login-password"
                    label="Initial Password"
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      if (loginPasswordError) setLoginPasswordError(null);
                    }}
                    placeholder="At least 10 characters, uppercase, number & symbol"
                  />
                  {loginPasswordError ? (
                    <p className="text-xs text-destructive">{loginPasswordError}</p>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      Minimum 10 characters (e.g. <code>DoctorPass123!</code>). The doctor can sign in using their email and this password.
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              <KeyRound className="size-3.5 shrink-0" />
              <span>Doctor portal login is already active for this account.</span>
            </div>
          )}
          {duplicatePrompt ? (
            <p className="rounded-2xl border border-amber-200/80 bg-amber-50/90 px-3.5 py-2.5 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              A similar doctor may already exist. Click Save again to confirm creating another
              record.
            </p>
          ) : null}
          {serverError ? <p className="text-sm text-destructive">{serverError}</p> : null}
        </>
      )}
    </form>
  );

  const actions = (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-9 cursor-pointer rounded-full border-white/80 bg-white/70 px-4 text-xs font-semibold backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.06]"
        onClick={() => onOpenChange(false)}
      >
        Cancel
      </Button>
      <Button
        type="submit"
        form="doctor-form-dialog"
        className="h-9 cursor-pointer rounded-full bg-[var(--doctor-accent,#2563EB)] px-4 text-xs font-semibold text-[var(--doctor-accent-fg,#FFFFFF)] shadow-sm transition-colors hover:bg-[var(--doctor-accent-hover,#1D4ED8)]"
        disabled={form.formState.isSubmitting || loadingDoctor}
      >
        {form.formState.isSubmitting ? 'Saving…' : 'Save Doctor'}
      </Button>
    </>
  );

  const title = isEdit ? 'Edit doctor' : 'Add doctor';
  const description =
    'Registration numbers are generated automatically. Specialization and qualifications come from the global HelloDoc catalog.';

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="flex max-h-[92vh] flex-col gap-0 p-0">
          <SheetHeader className="px-5 py-4 text-left">
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{formBody}</div>
          <SheetFooter className="px-5 py-4 sm:flex-row">
            {actions}
          </SheetFooter>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-full max-w-xl flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="px-6 pt-6 pb-2 text-left">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-2">{formBody}</div>
        <DialogFooter className="px-6 pt-2 pb-6">{actions}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
