import { CircleUserRound, LogIn, LogOut, X } from 'lucide-react';
import type { AccountStatus } from '../../shared/types';
import { api } from '../lib/api';
import { Badge } from './ui/badge';
import { Button, LinkButton } from './ui/button';
import { Sheet, SheetDescription, SheetHeader, SheetTitle } from './ui/sheet';

interface AccountSheetProps {
  account: AccountStatus | null;
  loadError: boolean;
  onClose: () => void;
}

export function accountInitial(account: AccountStatus | null): string | null {
  const letter = account?.email?.trim().charAt(0);
  return letter ? letter.toUpperCase() : null;
}

function Identity({ account }: { account: AccountStatus | null }) {
  const initial = accountInitial(account);
  const signedIn = Boolean(account?.signedIn);
  return (
    <div className="flex items-center gap-3 rounded-xl bg-well p-3">
      <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-full text-base font-semibold ${signedIn ? 'bg-ink text-subtle' : 'bg-surface text-faint'}`}>
        {initial ?? <CircleUserRound size={22} />}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-sm font-semibold">{signedIn ? account?.email ?? 'Signed in' : 'Not signed in'}</p>
        {account?.via === 'access' && <Badge variant="outline">Cloudflare Access</Badge>}
        {account?.via === 'local-dev' && <Badge variant="secondary">Local dev user</Badge>}
        {!signedIn && <p className="text-xs text-muted-foreground">Sign in to save your own AI keys.</p>}
      </div>
    </div>
  );
}

export function AccountSheet({ account, loadError, onClose }: AccountSheetProps) {
  return (
    <Sheet label="Account" className="max-w-md" onClose={onClose}>
      <SheetHeader>
        <div className="space-y-1">
          <SheetTitle>Account</SheetTitle>
          <SheetDescription>Who is signed in to Layerhouse on this browser.</SheetDescription>
        </div>
        <Button onPress={onClose} variant="ghost" size="icon" aria-label="Close account"><X aria-hidden="true" /></Button>
      </SheetHeader>
      <div className="safe-bottom space-y-4 overflow-y-auto px-5 pt-4 pb-5">
        {loadError && (
          <section className="space-y-2">
            <p role="alert" className="rounded-xl bg-down-soft px-3 py-2 text-sm text-down">Could not check who is signed in. Your session may have ended.</p>
            <LinkButton href={api.signInUrl()} className="w-full"><LogIn aria-hidden="true" /> Sign in again</LinkButton>
          </section>
        )}
        {!account && !loadError && <p role="status" className="text-sm text-muted-foreground">Checking sign-in…</p>}
        {account && (
          <>
            <Identity account={account} />
            {account.via === 'access' && (
              <section className="space-y-2">
                <LinkButton href={api.signOutUrl()} variant="outline" className="w-full"><LogOut aria-hidden="true" /> Sign out</LinkButton>
                <p className="text-xs text-muted-foreground">Ends your Cloudflare Access session on this browser.</p>
              </section>
            )}
            {account.via === 'local-dev' && (
              <p className="rounded-xl border border-line px-3 py-2.5 text-xs text-muted-foreground">
                Signed in by <code className="font-mono text-ink">ACCESS_DEV_USER</code> in <code className="font-mono text-ink">.dev.vars</code>. Remove it and restart the dev server to sign out.
              </p>
            )}
            {!account.signedIn && (account.localHost ? (
              <p className="rounded-xl border border-line px-3 py-2.5 text-xs text-muted-foreground">
                Local dev: add <code className="font-mono text-ink">ACCESS_DEV_USER=you@example.com</code> to <code className="font-mono text-ink">.dev.vars</code> and restart the dev server to sign in.
              </p>
            ) : !account.signInAvailable ? (
              <p className="rounded-xl border border-line px-3 py-2.5 text-xs text-muted-foreground">
                This Layerhouse has no Cloudflare Access login yet. Whoever runs it can add one by setting <code className="font-mono text-ink">ACCESS_TEAM_DOMAIN</code> and <code className="font-mono text-ink">ACCESS_AUD</code> (see the README).
              </p>
            ) : (
              <section className="space-y-2">
                <LinkButton href={api.signInUrl()} className="w-full"><LogIn aria-hidden="true" /> Sign in</LinkButton>
                <p className="text-xs text-muted-foreground">Signs in through Cloudflare Access, then brings you back here.</p>
              </section>
            ))}
          </>
        )}
      </div>
    </Sheet>
  );
}
