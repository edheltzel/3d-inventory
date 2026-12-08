CREATE TABLE vision_oauth_attempts (
  state TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  verifier_ciphertext TEXT NOT NULL,
  verifier_iv TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX vision_oauth_attempts_expires_at ON vision_oauth_attempts (expires_at);
