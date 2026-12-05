export interface VisionSecretVars {
  CACHE?: {
    get(key: string, type: 'json'): Promise<unknown>;
    put(key: string, value: string, options?: { expirationTtl?: number }): Promise<unknown>;
  };
  VISION_PROVIDER?: string;
  OPENAI_API_KEY?: string;
  OPENAI_BASE_URL?: string;
  VISION_MODEL?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_VISION_MODEL?: string;
}

export type WorkerEnv = Omit<Env, 'VISION_PROVIDER'> & VisionSecretVars;
