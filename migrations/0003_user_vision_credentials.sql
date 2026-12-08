CREATE TABLE user_vision_credentials (
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  provider TEXT NOT NULL CHECK (provider IN ('openai', 'anthropic', 'openrouter')),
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

CREATE TABLE vision_rate_limits (
  user_sub TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL
);
