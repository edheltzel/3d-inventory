import {
  FILAMENT_MATERIALS,
  type ConfigStatus,
  type FilamentMaterial,
  type VisionCredentialProvider,
  type VisionAnalysisResult,
} from '../shared/types';
import { findNearestFilamentColor, normalizeHexColor } from '../shared/colors';
import type { VisionSecretVars } from './env';

export type VisionEnv = VisionSecretVars;

export interface VisionAnalyzeInput {
  imageBase64: string;
  mimeType: string;
  fallbackColorHex?: string;
  fallbackColorName?: string;
}

const MATERIAL_ALIAS_MAP: Record<string, FilamentMaterial> = {
  pla: 'PLA',
  'polylactic acid': 'PLA',
  'pla basic': 'PLA',
  'pla matte': 'PLA',
  'pla silk': 'PLA',
  'pla-cf': 'PLA',
  'pla+': 'PLA+',
  'pla plus': 'PLA+',
  'pla pro': 'PLA+',
  petg: 'PETG',
  'pet-g': 'PETG',
  'petg-hf': 'PETG',
  'petg-cf': 'PETG',
  abs: 'ABS',
  'abs+': 'ABS',
  asa: 'ASA',
  tpu: 'TPU',
  'tpu 95a': 'TPU',
  tpe: 'TPU',
  flex: 'TPU',
  nylon: 'Nylon',
  pa: 'Nylon',
  pa6: 'Nylon',
  pa12: 'Nylon',
  'pa-cf': 'Nylon',
  pc: 'PC',
  polycarbonate: 'PC',
  pva: 'PVA',
  hips: 'HIPS',
};

export function normalizeMaterial(raw: unknown): FilamentMaterial {
  if (typeof raw !== 'string') return 'PLA';
  const cleaned = raw.trim();
  if (!cleaned) return 'PLA';

  const exact = FILAMENT_MATERIALS.find(
    (m) => m.toLowerCase() === cleaned.toLowerCase()
  );
  if (exact) return exact;

  const lower = cleaned.toLowerCase();
  if (MATERIAL_ALIAS_MAP[lower]) {
    return MATERIAL_ALIAS_MAP[lower];
  }

  for (const [alias, canonical] of Object.entries(MATERIAL_ALIAS_MAP)) {
    if (lower.includes(alias)) {
      return canonical;
    }
  }

  return 'Other';
}

export function parseWeightGrams(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    if (raw <= 10) return Math.round(raw * 1000);
    return Math.round(raw);
  }
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  const kgMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*kg/);
  if (kgMatch && kgMatch[1]) {
    const val = parseFloat(kgMatch[1]);
    return Number.isFinite(val) && val > 0 ? Math.round(val * 1000) : null;
  }
  const gMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*(?:g|grams?)\b/);
  if (gMatch && gMatch[1]) {
    const val = parseFloat(gMatch[1]);
    return Number.isFinite(val) && val > 0 ? Math.round(val) : null;
  }
  const bareNumber = cleaned.match(/^(\d+(?:\.\d+)?)$/);
  if (bareNumber && bareNumber[1]) {
    const val = parseFloat(bareNumber[1]);
    if (!Number.isFinite(val) || val <= 0) return null;
    return val <= 10 ? Math.round(val * 1000) : Math.round(val);
  }
  return null;
}

export function parseDiameterMm(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw >= 1.5 && raw <= 3.2) return Number(raw.toFixed(2));
    return null;
  }
  if (typeof raw !== 'string') return null;
  const match = raw.trim().toLowerCase().match(/(\d+(?:\.\d+)?)\s*(?:mm)?/);
  if (match && match[1]) {
    const val = parseFloat(match[1]);
    if (Number.isFinite(val) && val >= 1.5 && val <= 3.2) {
      return Number(val.toFixed(2));
    }
  }
  return null;
}

export function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  const candidates: string[] = [trimmed];

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    candidates.unshift(fenced[1].trim());
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try next extraction strategy
    }
  }
  return null;
}

export function parseVisionJsonResponse(
  rawText: string,
  provider: VisionCredentialProvider,
  fallbackColorHex?: string
): VisionAnalysisResult {
  const parsed = extractJsonObject(rawText);
  if (!parsed) {
    throw new Error('Vision model returned non-JSON content');
  }

  const fallbackHex = normalizeHexColor(fallbackColorHex, '#6B7280');
  const rawHex = typeof parsed.colorHex === 'string'
    ? parsed.colorHex
    : typeof parsed.color_hex === 'string'
      ? parsed.color_hex
      : undefined;
  const colorHex = normalizeHexColor(rawHex, fallbackHex);

  const rawColorName =
    typeof parsed.colorName === 'string' && parsed.colorName.trim()
      ? parsed.colorName.trim()
      : typeof parsed.color_name === 'string' && parsed.color_name.trim()
        ? parsed.color_name.trim()
        : findNearestFilamentColor(colorHex).name;

  const brand =
    typeof parsed.brand === 'string'
      ? parsed.brand.trim()
      : typeof parsed.manufacturer === 'string'
        ? parsed.manufacturer.trim()
        : '';

  const material = normalizeMaterial(parsed.material ?? parsed.filamentType ?? parsed.type);
  const weightGrams = parseWeightGrams(parsed.weightGrams ?? parsed.weight_g ?? parsed.weight);
  const diameterMm = parseDiameterMm(parsed.diameterMm ?? parsed.diameter_mm ?? parsed.diameter);

  const rawConfidence = typeof parsed.confidence === 'string' ? parsed.confidence.toLowerCase() : '';
  const confidence: 'high' | 'medium' | 'low' =
    rawConfidence === 'high' || rawConfidence === 'medium' || rawConfidence === 'low'
      ? rawConfidence
      : brand
        ? 'medium'
        : 'low';

  const notes = typeof parsed.notes === 'string' ? parsed.notes.trim() : '';

  return {
    mode: 'ai',
    provider,
    notice: null,
    confidence,
    detected: {
      brand,
      colorName: rawColorName,
      colorHex,
      material,
      weightGrams,
      diameterMm,
      notes,
    },
  };
}

export function buildFallbackVisionResult(
  input: Pick<VisionAnalyzeInput, 'fallbackColorHex' | 'fallbackColorName'>,
  notice: string
): VisionAnalysisResult {
  const colorHex = normalizeHexColor(input.fallbackColorHex, '#EA580C');
  const nearest = findNearestFilamentColor(colorHex);
  const colorName = input.fallbackColorName?.trim() || nearest.name;

  return {
    mode: 'fallback',
    provider: 'local_color',
    visionSource: 'fallback',
    notice,
    confidence: 'low',
    detected: {
      brand: '',
      colorName,
      colorHex,
      material: 'PLA',
      weightGrams: 1000,
      diameterMm: 1.75,
      notes: '',
    },
  };
}

export interface VisionCredential {
  provider: VisionCredentialProvider;
  apiKey: string;
  model: string | null;
  source: 'user' | 'server';
}

export const DEFAULT_OPENAI_VISION_MODEL = 'gpt-4o-mini';
export const DEFAULT_ANTHROPIC_VISION_MODEL = 'claude-haiku-4-5';
export const DEFAULT_OPENROUTER_VISION_MODEL = 'openai/gpt-4o-mini';
export const DEFAULT_XAI_VISION_MODEL = 'grok-4.7';
const OPENAI_BASE_URL = 'https://api.openai.com/v1';
const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const XAI_BASE_URL = 'https://api.x.ai/v1';

class VisionUpstreamError extends Error {}

function serverVisionProvider(env: VisionEnv): 'openai' | 'anthropic' | null {
  const pref = (env.VISION_PROVIDER || 'auto').toLowerCase();
  const hasOpenAi = Boolean(env.OPENAI_API_KEY?.trim());
  const hasAnthropic = Boolean(env.ANTHROPIC_API_KEY?.trim());

  if (pref === 'openai' && hasOpenAi) return 'openai';
  if (pref === 'anthropic' && hasAnthropic) return 'anthropic';
  if (pref === 'auto') {
    if (hasOpenAi) return 'openai';
    if (hasAnthropic) return 'anthropic';
  }
  return null;
}

export function serverVisionCredential(env: VisionEnv): VisionCredential | null {
  const provider = serverVisionProvider(env);
  if (provider === 'openai') {
    return { provider, apiKey: env.OPENAI_API_KEY ?? '', model: env.VISION_MODEL || null, source: 'server' };
  }
  if (provider === 'anthropic') {
    return { provider, apiKey: env.ANTHROPIC_API_KEY ?? '', model: env.ANTHROPIC_VISION_MODEL || null, source: 'server' };
  }
  return null;
}

export function getVisionConfigStatus(
  env: VisionEnv = {},
  userProvider: VisionCredentialProvider | null = null
): ConfigStatus {
  if (userProvider) {
    return { visionConfigured: true, visionProvider: userProvider, visionSource: 'user' };
  }
  const provider = serverVisionProvider(env);
  if (provider) {
    return { visionConfigured: true, visionProvider: provider, visionSource: 'server' };
  }
  return { visionConfigured: false, visionProvider: 'fallback', visionSource: 'fallback' };
}

const VISION_SYSTEM_PROMPT = `You identify 3D printing filament spools from photos.
Return ONLY a JSON object with these keys:
- "brand": string (manufacturer name visible on spool/label, or "" if not visible)
- "colorName": string (human-friendly filament color name, e.g. "Matte Terracotta", "Galaxy Black", "Signal Orange")
- "colorHex": string (6-digit hex color "#RRGGBB" matching the filament strand color, not the cardboard spool)
- "material": one of "PLA", "PLA+", "PETG", "ABS", "ASA", "TPU", "Nylon", "PC", "PVA", "HIPS", "Other"
- "weightGrams": number or null (net filament weight in grams if visible, e.g. 1000, 750, 500, 250)
- "diameterMm": number or null (filament diameter in mm if visible, typically 1.75 or 2.85)
- "confidence": "high" | "medium" | "low"
- "notes": string (short note on finish like matte/silk/CF or visible print temp, or "")`;

async function callOpenAiCompatibleVision(
  input: VisionAnalyzeInput,
  credential: VisionCredential,
  env: VisionEnv,
  fetchFn: typeof fetch
): Promise<VisionAnalysisResult> {
  const openRouter = credential.provider === 'openrouter';
  const baseUrl = openRouter
    ? OPENROUTER_BASE_URL
    : credential.source === 'server'
      ? (env.OPENAI_BASE_URL || OPENAI_BASE_URL).replace(/\/$/, '')
      : OPENAI_BASE_URL;
  const model = credential.model || (openRouter ? DEFAULT_OPENROUTER_VISION_MODEL : DEFAULT_OPENAI_VISION_MODEL);
  const label = openRouter ? 'OpenRouter' : 'OpenAI';

  const response = await fetchFn(`${baseUrl}/chat/completions`, {
    method: 'POST',
    redirect: credential.source === 'server' ? 'follow' : 'manual',
    signal: AbortSignal.timeout(30_000),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${credential.apiKey}`,
      ...(openRouter ? { 'X-Title': 'Layerhouse' } : {}),
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: 350,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: VISION_SYSTEM_PROMPT },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Analyze this 3D printer filament spool photo and extract brand, color, material, weight, and diameter.',
            },
            {
              type: 'image_url',
              image_url: {
                url: `data:${input.mimeType};base64,${input.imageBase64}`,
              },
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new VisionUpstreamError(`${label} vision API responded with status ${response.status}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error(`${label} vision API returned empty response`);
  }

  return parseVisionJsonResponse(content, credential.provider, input.fallbackColorHex);
}

async function callAnthropicVision(
  input: VisionAnalyzeInput,
  credential: VisionCredential,
  fetchFn: typeof fetch
): Promise<VisionAnalysisResult> {
  const model = credential.model || DEFAULT_ANTHROPIC_VISION_MODEL;
  const supportedMediaType =
    input.mimeType === 'image/png' ||
    input.mimeType === 'image/webp' ||
    input.mimeType === 'image/gif'
      ? input.mimeType
      : 'image/jpeg';

  const response = await fetchFn('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(30_000),
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': credential.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: 350,
      system: VISION_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: supportedMediaType,
                data: input.imageBase64,
              },
            },
            {
              type: 'text',
              text: 'Analyze this 3D printer filament spool photo and return only the JSON object.',
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new VisionUpstreamError(`Anthropic vision API responded with status ${response.status}`);
  }

  const data = (await response.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const textBlock = data.content?.find((c) => c.type === 'text')?.text;
  if (!textBlock) {
    throw new Error('Anthropic vision API returned empty response');
  }

  return parseVisionJsonResponse(textBlock, 'anthropic', input.fallbackColorHex);
}

async function callXaiVision(
  input: VisionAnalyzeInput,
  credential: VisionCredential,
  fetchFn: typeof fetch
): Promise<VisionAnalysisResult> {
  const response = await fetchFn(`${XAI_BASE_URL}/responses`, {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(30_000),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${credential.apiKey}`,
    },
    body: JSON.stringify({
      model: credential.model || DEFAULT_XAI_VISION_MODEL,
      instructions: VISION_SYSTEM_PROMPT,
      store: false,
      reasoning: { effort: 'low' },
      max_output_tokens: 350,
      input: [
        {
          role: 'user',
          content: [
            {
              type: 'input_image',
              image_url: `data:${input.mimeType};base64,${input.imageBase64}`,
              detail: 'high',
            },
            {
              type: 'input_text',
              text: 'Analyze this 3D printer filament spool photo and return only the JSON object.',
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new VisionUpstreamError(`xAI vision API responded with status ${response.status}`);
  }

  const data = (await response.json()) as {
    output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
  };
  const text = data.output
    ?.flatMap((item) => (item.type === 'message' ? item.content ?? [] : []))
    .find((part) => part.type === 'output_text')?.text;
  if (!text) {
    throw new Error('xAI vision API returned empty response');
  }

  return parseVisionJsonResponse(text, 'xai', input.fallbackColorHex);
}

export async function analyzeFilamentPhoto(
  input: VisionAnalyzeInput,
  env: VisionEnv = {},
  fetchFn: typeof fetch = fetch,
  userCredential: VisionCredential | null = null
): Promise<VisionAnalysisResult> {
  const credential = userCredential ?? serverVisionCredential(env);

  if (!credential) {
    return {
      ...buildFallbackVisionResult(
        input,
        'AI vision API key is not configured on the server. The dominant swatch color was extracted locally. Review and fill in the remaining details below.'
      ),
      visionSource: 'fallback',
    };
  }

  try {
    const result =
      credential.provider === 'anthropic'
        ? await callAnthropicVision(input, credential, fetchFn)
        : credential.provider === 'xai'
          ? await callXaiVision(input, credential, fetchFn)
          : await callOpenAiCompatibleVision(input, credential, env, fetchFn);
    return { ...result, visionSource: credential.source };
  } catch (err) {
    const message = err instanceof VisionUpstreamError ? err.message : 'Vision request failed';
    const whose = credential.source === 'user' ? 'Your own AI key failed' : 'AI vision unavailable';
    return {
      ...buildFallbackVisionResult(
        input,
        `${whose} (${message}). Switched to local color extraction. Review and edit details below.`
      ),
      visionSource: 'fallback',
    };
  }
}
