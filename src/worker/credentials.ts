import type {
  VisionCredentialProvider,
  VisionCredentialSource,
  VisionCredentialSummary,
} from '../shared/types';
import { decodeBase64ToBytes, encodeBytesToBase64 } from './photos';

export interface SealedSecret {
  ciphertext: string;
  iv: string;
}

export interface StoredVisionCredential {
  provider: VisionCredentialProvider;
  source: VisionCredentialSource;
  model: string | null;
  keyHint: string;
  connectedAt: string;
  lastUsedAt: string | null;
  lastError: string | null;
  enabled: boolean;
  sealed: SealedSecret;
}

interface CredentialRow {
  provider: VisionCredentialProvider;
  source: VisionCredentialSource;
  model: string | null;
  key_hint: string | null;
  created_at: string;
  last_used_at: string | null;
  last_error: string | null;
  enabled: number;
  ciphertext: string;
  iv: string;
}

const KEY_VERSION = 1;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export async function importCredentialKek(secret: string): Promise<CryptoKey> {
  const raw = new Uint8Array(decodeBase64ToBytes(secret.trim()));
  if (raw.byteLength !== 32) {
    throw new Error('CREDENTIALS_KEK must be 32 random bytes, base64 encoded');
  }
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export function credentialAad(userSub: string, provider: VisionCredentialProvider): Uint8Array<ArrayBuffer> {
  return new Uint8Array(encoder.encode(`${userSub}|${provider}`));
}

function oauthVerifierAad(state: string, userSub: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array(encoder.encode(`oauth|${state}|${userSub}`));
}

export async function sealSecret(kek: CryptoKey, plaintext: string, aad: Uint8Array<ArrayBuffer>): Promise<SealedSecret> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad },
    kek,
    encoder.encode(plaintext)
  );
  return { ciphertext: encodeBytesToBase64(new Uint8Array(ciphertext)), iv: encodeBytesToBase64(iv) };
}

export async function openSecret(kek: CryptoKey, sealed: SealedSecret, aad: Uint8Array<ArrayBuffer>): Promise<string> {
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(decodeBase64ToBytes(sealed.iv)), additionalData: aad },
    kek,
    new Uint8Array(decodeBase64ToBytes(sealed.ciphertext))
  );
  return decoder.decode(plaintext);
}

export function keyHint(apiKey: string): string {
  const trimmed = apiKey.trim();
  return trimmed.length > 12 ? `••••${trimmed.slice(-4)}` : '••••';
}

function toStored(row: CredentialRow): StoredVisionCredential {
  return {
    provider: row.provider,
    source: row.source,
    model: row.model,
    keyHint: row.key_hint ?? '••••',
    connectedAt: row.created_at,
    lastUsedAt: row.last_used_at,
    lastError: row.last_error,
    enabled: row.enabled === 1,
    sealed: { ciphertext: row.ciphertext, iv: row.iv },
  };
}

export function summarizeCredential(
  credential: StoredVisionCredential,
  active: boolean
): VisionCredentialSummary {
  return {
    provider: credential.provider,
    source: credential.source,
    model: credential.model,
    keyHint: credential.keyHint,
    connectedAt: credential.connectedAt,
    lastUsedAt: credential.lastUsedAt,
    lastError: credential.lastError,
    active,
  };
}

const SELECT_COLUMNS =
  'provider, source, model, key_hint, created_at, last_used_at, last_error, enabled, ciphertext, iv';

export class VisionCredentialStore {
  constructor(private readonly db: D1Database) {}

  async list(userSub: string): Promise<StoredVisionCredential[]> {
    const { results } = await this.db
      .prepare(
        `SELECT ${SELECT_COLUMNS} FROM user_vision_credentials WHERE user_sub = ? ORDER BY created_at DESC, rowid DESC`
      )
      .bind(userSub)
      .all<CredentialRow>();
    return results.map(toStored);
  }

  async active(userSub: string): Promise<StoredVisionCredential | null> {
    const row = await this.db
      .prepare(
        `SELECT ${SELECT_COLUMNS} FROM user_vision_credentials WHERE user_sub = ? AND enabled = 1 ORDER BY created_at DESC, rowid DESC LIMIT 1`
      )
      .bind(userSub)
      .first<CredentialRow>();
    return row ? toStored(row) : null;
  }

  async save(input: {
    userSub: string;
    userEmail: string | null;
    provider: VisionCredentialProvider;
    source: VisionCredentialSource;
    model: string | null;
    apiKey: string;
    kek: CryptoKey;
  }): Promise<StoredVisionCredential> {
    const sealed = await sealSecret(input.kek, input.apiKey, credentialAad(input.userSub, input.provider));
    const now = new Date().toISOString();
    await this.db
      .prepare(
        `INSERT INTO user_vision_credentials
          (id, user_sub, user_email, provider, source, model, ciphertext, iv, key_version, key_hint, enabled, created_at, last_used_at, last_error)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, NULL, NULL)
        ON CONFLICT (user_sub, provider) DO UPDATE SET
          user_email = excluded.user_email,
          source = excluded.source,
          model = excluded.model,
          ciphertext = excluded.ciphertext,
          iv = excluded.iv,
          key_version = excluded.key_version,
          key_hint = excluded.key_hint,
          enabled = 1,
          created_at = excluded.created_at,
          last_used_at = NULL,
          last_error = NULL`
      )
      .bind(
        crypto.randomUUID(),
        input.userSub,
        input.userEmail,
        input.provider,
        input.source,
        input.model,
        sealed.ciphertext,
        sealed.iv,
        KEY_VERSION,
        keyHint(input.apiKey),
        now
      )
      .run();
    return {
      provider: input.provider,
      source: input.source,
      model: input.model,
      keyHint: keyHint(input.apiKey),
      connectedAt: now,
      lastUsedAt: null,
      lastError: null,
      enabled: true,
      sealed,
    };
  }

  async remove(userSub: string, provider: VisionCredentialProvider): Promise<boolean> {
    const result = await this.db
      .prepare('DELETE FROM user_vision_credentials WHERE user_sub = ? AND provider = ?')
      .bind(userSub, provider)
      .run();
    return (result.meta.changes ?? 0) > 0;
  }

  async allowAnalysis(userSub: string): Promise<boolean> {
    const window = Math.floor(Date.now() / 60_000);
    const row = await this.db.prepare(
      `INSERT INTO vision_rate_limits (user_sub, window_start, request_count) VALUES (?, ?, 1)
       ON CONFLICT (user_sub) DO UPDATE SET
         request_count = CASE WHEN window_start = excluded.window_start THEN request_count + 1 ELSE 1 END,
         window_start = excluded.window_start
       WHERE window_start != excluded.window_start OR request_count < 12
       RETURNING request_count`
    ).bind(userSub, window).first<number>('request_count');
    return row !== null;
  }

  async recordUse(userSub: string, credential: StoredVisionCredential, error: string | null): Promise<void> {
    await this.db
      .prepare(
        'UPDATE user_vision_credentials SET last_used_at = ?, last_error = ? WHERE user_sub = ? AND provider = ? AND iv = ?'
      )
      .bind(new Date().toISOString(), error, userSub, credential.provider, credential.sealed.iv)
      .run();
  }

  async beginOAuth(state: string, userSub: string, verifier: string, ttlSeconds: number, kek: CryptoKey): Promise<void> {
    const now = Date.now();
    const sealed = await sealSecret(kek, verifier, oauthVerifierAad(state, userSub));
    await this.db.batch([
      this.sweepOAuth(now),
      this.db
        .prepare(
          'INSERT INTO vision_oauth_attempts (state, user_sub, verifier_ciphertext, verifier_iv, expires_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind(state, userSub, sealed.ciphertext, sealed.iv, now + ttlSeconds * 1000),
    ]);
  }

  async oauthOwner(state: string): Promise<string | null> {
    return this.db
      .prepare('SELECT user_sub FROM vision_oauth_attempts WHERE state = ? AND expires_at > ?')
      .bind(state, Date.now())
      .first<string>('user_sub');
  }

  async claimOAuth(state: string, userSub: string, kek: CryptoKey): Promise<string | null> {
    const now = Date.now();
    const sealed = await this.db
      .prepare(
        `DELETE FROM vision_oauth_attempts WHERE state = ? AND user_sub = ? AND expires_at > ?
         RETURNING verifier_ciphertext AS ciphertext, verifier_iv AS iv`
      )
      .bind(state, userSub, now)
      .first<SealedSecret>();
    await this.sweepOAuth(now).run();
    if (!sealed) return null;
    try {
      return await openSecret(kek, sealed, oauthVerifierAad(state, userSub));
    } catch {
      return null;
    }
  }

  private sweepOAuth(now: number): D1PreparedStatement {
    return this.db.prepare('DELETE FROM vision_oauth_attempts WHERE expires_at <= ?').bind(now);
  }
}
