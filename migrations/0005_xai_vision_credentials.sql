CREATE TABLE user_vision_credentials_next (
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  provider TEXT NOT NULL CHECK (provider IN ('openai', 'anthropic', 'openrouter', 'xai')),
  source TEXT NOT NULL CHECK (source IN ('byok', 'openrouter_oauth')),
  model TEXT,
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  key_version INTEGER NOT NULL DEFAULT 1,
  key_hint TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  last_error TEXT,
  UNIQUE (user_sub, provider)
);

INSERT INTO user_vision_credentials_next
  (id, user_sub, user_email, provider, source, model, ciphertext, iv, key_version, key_hint, enabled, created_at, last_used_at, last_error)
SELECT id, user_sub, user_email, provider, source, model, ciphertext, iv, key_version, key_hint, enabled, created_at, last_used_at, last_error
FROM user_vision_credentials
ORDER BY rowid;

DROP TABLE user_vision_credentials;

ALTER TABLE user_vision_credentials_next RENAME TO user_vision_credentials;
