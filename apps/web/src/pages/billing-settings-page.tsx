import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Loader2, Pencil, Tag, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/notify';

type Settings = {
  displayName: string;
  address: string;
  contact: string;
  invoicePrefix: string;
  receiptPrefix: string;
  receiptFooter: string;
  taxRegistered: boolean;
  documentMode: string;
  accountantNote: string;
};

type Service = { id: string; code: string; name: string; price: string; active: boolean };

export function BillingSettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [services, setServices] = useState<Service[]>([]);
  const [email, setEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    const [nextSettings, nextServices] = await Promise.all([
      api<Settings>('/clinic/billing/settings'),
      api<{ items: Service[] }>('/clinic/billing/services'),
    ]);
    setSettings(nextSettings);
    setDraft(nextSettings);
    setServices(nextServices.items);
  }

  useEffect(() => {
    void reload().catch((err: unknown) => setError(err instanceof ApiError ? err.message : 'Unable to load billing'));
  }, []);

  if (!settings || !draft) {
    if (error) {
      return <p className="text-sm text-destructive">{error}</p>;
    }
    return (
      <div className="flex h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-primary" />
        <span>Loading billing settings…</span>
      </div>
    );
  }

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const saved = await api<Settings>('/clinic/billing/settings', {
        method: 'PATCH',
        toast: false,
        json: {
          displayName: draft.displayName,
          address: draft.address,
          contact: draft.contact,
          receiptFooter: draft.receiptFooter,
        },
      });
      setSettings(saved);
      setDraft(saved);
      setIsEditing(false);
      notify.success('Billing settings saved');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Settings were not saved';
      setError(msg);
      notify.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    setDraft(settings);
    setIsEditing(false);
    setError(null);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="shadow-none">
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl md:text-3xl">
            Billing settings
          </h1>
          {!isEditing && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setDraft(settings);
                setIsEditing(true);
              }}
            >
              <Pencil className="mr-1.5 size-3.5" />
              Edit
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{settings.accountantNote}</p>
          <div className="space-y-1.5">
            <Label>Display name</Label>
            <Input
              disabled={!isEditing || saving}
              value={draft.displayName}
              onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Address</Label>
            <Input
              disabled={!isEditing || saving}
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Contact</Label>
            <Input
              disabled={!isEditing || saving}
              value={draft.contact}
              onChange={(e) => setDraft({ ...draft, contact: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Receipt footer</Label>
            <Input
              disabled={!isEditing || saving}
              value={draft.receiptFooter}
              onChange={(e) => setDraft({ ...draft, receiptFooter: e.target.value })}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            Document mode: {settings.documentMode}. Currency: LKR. Tax registration:{' '}
            {settings.taxRegistered ? 'yes' : 'no'}.
          </p>
          {isEditing && (
            <div className="flex items-center gap-2 pt-1">
              <Button type="button" disabled={saving} onClick={() => void handleSave()}>
                {saving ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <Check className="mr-1.5 size-4" />
                )}
                {saving ? 'Saving...' : 'Save settings'}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={handleCancelEdit}
              >
                <X className="mr-1.5 size-4" />
                Cancel
              </Button>
            </div>
          )}
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </CardContent>
      </Card>
      <div className="space-y-4">
        <Card className="shadow-none">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <h2 className="font-semibold flex items-center gap-2">
              <Tag className="size-4 text-primary" />
              Services Catalog
            </h2>
            <Button variant="outline" size="sm" asChild>
              <Link to="/billing/services" className="gap-1.5">
                Manage Services
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              A dedicated page is available with KPI cards, multi-item table, edit, and deletion options.
            </p>
            {services.slice(0, 5).map((service) => (
              <div key={service.id} className="flex items-center justify-between text-sm py-1 border-b last:border-b-0">
                <span className="font-medium">{service.name} <span className="font-mono text-xs text-muted-foreground">({service.code})</span></span>
                <span className="font-semibold">LKR {Number(service.price).toFixed(2)}</span>
              </div>
            ))}
            {services.length > 5 && (
              <p className="text-xs text-muted-foreground pt-1">
                + {services.length - 5} more service{services.length - 5 === 1 ? '' : 's'}. View all in Services page.
              </p>
            )}
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardHeader><h2 className="font-semibold">Invite cashier</h2></CardHeader>
          <CardContent className="space-y-3">
            <Label>Email</Label>
            <Input value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button
              type="button"
              variant="outline"
              disabled={inviting || !email.trim()}
              onClick={async () => {
                setError(null);
                setInviting(true);
                try {
                  const result = await api<{ sent: boolean; email: string }>('/clinic/staff/cashier-invitations', {
                    method: 'POST',
                    toast: false,
                    json: { email },
                  });
                  setEmail('');
                  notify.success(`Invitation email sent to ${result.email}`);
                } catch (err) {
                  const msg = err instanceof ApiError ? err.message : 'Invitation was not sent';
                  setError(msg);
                  notify.error(msg);
                } finally {
                  setInviting(false);
                }
              }}
            >
              {inviting ? 'Sending…' : 'Send invitation'}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
