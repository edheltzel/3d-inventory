export interface VisionSecretVars {
  CACHE?: {
    get(key: string, type: 'json'): Promise<unknown>;
    put(key: string, value: string, options?: { expirationTtl?: number }): Promise<unknown>;
    delete(key: string): Promise<unknown>;
  };
  VISION_PROVIDER?: string;
  OPENAI_API_KEY?: string;
  OPENAI_BASE_URL?: string;
  VISION_MODEL?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_VISION_MODEL?: string;
  CREDENTIALS_KEK?: string;
}

export interface AccessVars {
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  ACCESS_ALLOWED_EMAIL?: string;
  ACCESS_DEV_USER?: string;
  SERVER_VISION_WITHOUT_ACCESS?: string;
}

export type WorkerEnv = Omit<Env, 'VISION_PROVIDER'> & VisionSecretVars & AccessVars;
