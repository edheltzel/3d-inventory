import { useEffect, useId, useState, type FormEvent } from 'react';
import { ExternalLink, KeyRound, X } from 'lucide-react';
import type { ConfigStatus, VisionCredentialProvider, VisionSettings, VisionSource } from '../../shared/types';
import { api } from '../lib/api';
import { IS_DEMO } from '../lib/demo-mode';
import { Badge } from './ui/badge';
import { Button, LinkButton } from './ui/button';
import { Field, FieldLabel } from './ui/field';
import { Input } from './ui/input';
import { NativeSelect, NativeSelectOption } from './ui/native-select';
import { Sheet, SheetDescription, SheetHeader, SheetTitle } from './ui/sheet';
import { isVisionRedirectOutcome, type VisionRedirectOutcome } from "../lib/vision-redirect";

export const visionSettingsEnabled = !IS_DEMO;

const sourceLabels: Record<VisionSource, string> = {
  user: 'Your own key',
  server: 'Server key',
  fallback: 'Color only',
};

const providerLabels: Record<VisionCredentialProvider, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  openrouter: 'OpenRouter',
  xai: 'Grok (xAI)',
};

const keyPlaceholders: Record<VisionCredentialProvider, string> = {
  openai: 'sk-…',
  anthropic: 'sk-ant-…',
  openrouter: 'sk-or-v1-…',
  xai: 'xai-…',
};

function isProvider(value: string): value is VisionCredentialProvider {
  return value in providerLabels;
}

const redirectMessages: Record<VisionRedirectOutcome, string> = {
  connected: 'OpenRouter is connected. Photo analysis uses your OpenRouter credits.',
  expired: 'The connection expired or this is a different browser. Try connecting again.',
  denied: 'OpenRouter was not connected.',
  failed: 'Could not connect OpenRouter. Try again from this browser. To revoke a Layerhouse key OpenRouter already created, visit OpenRouter.',
};

interface VisionSettingsSheetProps {
  redirectOutcome: VisionRedirectOutcome | null;
  onClose: () => void;
  onConfigChange: (status: ConfigStatus) => void;
}

export function VisionSettingsSheet({ redirectOutcome, onClose, onConfigChange }: VisionSettingsSheetProps) {
  const providerId = useId();
  const keyId = useId();
  const [settings, setSettings] = useState<VisionSettings | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [provider, setProvider] = useState<VisionCredentialProvider>('openai');
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState(() => isVisionRedirectOutcome(redirectOutcome) ? redirectMessages[redirectOutcome] : null);

  const applySettings = (data: VisionSettings, status: ConfigStatus) => {
    setSettings(data);
    onConfigChange(status);
  };

  useEffect(() => {
    let stale = false;
    void Promise.all([api.getVisionSettings(), api.getConfigStatus()]).then(([data, status]) => {
      if (!stale) applySettings(data, status);
    }).catch(() => {
      if (!stale) setLoadError(true);
    });
    return () => { stale = true; };
  }, []);

  async function changeSettings(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await action();
      setApiKey('');
      setMessage(success);
      const [data, status] = await Promise.all([api.getVisionSettings(), api.getConfigStatus()]);
      applySettings(data, status);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update photo AI settings.');
    } finally {
      setBusy(false);
    }
  }

  function saveKey(event: FormEvent) {
    event.preventDefault();
    void changeSettings(() => api.saveVisionCredential({ provider, apiKey }), `${providerLabels[provider]} key saved.`);
  }

  return (
    <Sheet label="AI vision" className="max-w-md" onClose={() => { if (!busy) onClose(); }}>
      <SheetHeader>
        <div className="space-y-1">
          <SheetTitle>AI vision</SheetTitle>
          <SheetDescription>Choose how Layerhouse reads spool labels from photos.</SheetDescription>
        </div>
        <Button isDisabled={busy} onPress={onClose} variant="ghost" size="icon" aria-label="Close AI vision settings"><X aria-hidden="true" /></Button>
      </SheetHeader>
      <div className="safe-bottom space-y-5 overflow-y-auto px-5 pt-4 pb-5">
        {message && <p role="status" className="rounded-xl bg-well px-3 py-2 text-sm text-ink">{message}</p>}
        {error && <p role="alert" className="rounded-xl bg-down-soft px-3 py-2 text-sm text-down">{error}</p>}
        {loadError && <p role="alert" className="text-sm text-down">Could not load photo AI settings. Close and reopen to try again.</p>}
        {!settings && !loadError && <p role="status" className="text-sm text-muted-foreground">Loading settings…</p>}
        {settings && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-well px-3 py-2.5">
              <span className="text-sm font-semibold">Photo analysis uses</span>
              <Badge variant="outline">{sourceLabels[settings.visionSource]}</Badge>
            </div>
            {settings.credentials.length > 0 && (
              <ul aria-label="Saved keys" className="divide-y divide-line rounded-xl border border-line">
                {settings.credentials.map(({ provider: savedProvider, keyHint, active, lastError }) => (
                  <li key={savedProvider} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 p-3">
                    <div className="min-w-0 space-y-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                        {providerLabels[savedProvider]} <span className="text-xs font-normal text-faint">{keyHint}</span>
                        {active && <Badge variant="secondary">Active</Badge>}
                      </p>
                      {lastError && <p className="text-xs text-down">{lastError}</p>}
                    </div>
                    <Button variant="outline" isDisabled={busy} aria-label={`Remove ${providerLabels[savedProvider]}`}
                      onPress={() => void changeSettings(() => api.removeVisionCredential(savedProvider),
                        savedProvider === 'openrouter' ? 'Removed from Layerhouse. To revoke the key, visit OpenRouter.' : 'Key removed.')}>Remove</Button>
                  </li>
                ))}
              </ul>
            )}
            {(settings.credentials.some(({ provider }) => provider === 'openrouter') || message?.includes('To revoke')) && (
              <LinkButton href="https://openrouter.ai/settings/keys" target="_blank" rel="noopener noreferrer" variant="link">
                Manage or revoke keys on OpenRouter <ExternalLink aria-hidden="true" />
              </LinkButton>
            )}
            {!settings.signedIn ? (
              <p className="text-sm text-muted-foreground">Sign in through Cloudflare Access to use your own key.</p>
            ) : !settings.storageReady ? (
              <p className="text-sm text-muted-foreground">Personal key storage is not set up on this server.</p>
            ) : (
              <>
                <section className="space-y-2">
                  <LinkButton href={api.openRouterConnectUrl()} isDisabled={busy} className="w-full">Connect OpenRouter</LinkButton>
                  <p className="text-xs text-muted-foreground">OpenRouter bills your own credits. Review the spending cap when you connect.</p>
                </section>
                <form onSubmit={saveKey} className="space-y-3 border-t border-line pt-4">
                  <h3 className="flex items-center gap-2 text-sm font-semibold"><KeyRound size={16} aria-hidden="true" /> Use my own API key</h3>
                  <Field>
                    <FieldLabel htmlFor={providerId}>Provider</FieldLabel>
                    <NativeSelect id={providerId} value={provider} disabled={busy} onChange={(event) => {
                      if (isProvider(event.target.value)) setProvider(event.target.value);
                      setApiKey('');
                    }}>
                      <NativeSelectOption value="openai">OpenAI</NativeSelectOption>
                      <NativeSelectOption value="anthropic">Anthropic</NativeSelectOption>
                      <NativeSelectOption value="openrouter">OpenRouter</NativeSelectOption>
                      <NativeSelectOption value="xai">Grok (xAI)</NativeSelectOption>
                    </NativeSelect>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={keyId}>API key</FieldLabel>
                    <Input id={keyId} type="password" autoComplete="off" spellCheck={false} maxLength={400} placeholder={keyPlaceholders[provider]}
                      disabled={busy} value={apiKey} onChange={(event) => setApiKey(event.target.value)} />
                  </Field>
                  <Button type="submit" isPending={busy} isDisabled={apiKey.trim().length < 8} className="w-full">Save key</Button>
                  <p className="text-xs text-muted-foreground">Your newest saved key takes priority. If it fails, the photo uses color only.</p>
                </form>
              </>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
