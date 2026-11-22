import {
  FILAMENT_MATERIALS,
  type ConfigStatus,
  type FilamentMaterial,
  type VisionAnalysisResult,
} from '../shared/types.js';
import { findNearestFilamentColor, normalizeHexColor } from '../shared/colors.js';

export interface VisionEnv {
  VISION_PROVIDER?: string;
  OPENAI_API_KEY?: string;
  OPENAI_BASE_URL?: string;
  VISION_MODEL?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_VISION_MODEL?: string;
}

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
    // Handle values accidentally passed in kg (e.g., 1 or 0.75)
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
  provider: 'openai' | 'anthropic',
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

export function getVisionConfigStatus(env: VisionEnv = process.env): ConfigStatus {
  const pref = (env.VISION_PROVIDER || 'auto').toLowerCase();
  const hasOpenAi = Boolean(env.OPENAI_API_KEY?.trim());
  const hasAnthropic = Boolean(env.ANTHROPIC_API_KEY?.trim());

  if (pref === 'openai' && hasOpenAi) {
    return { visionConfigured: true, visionProvider: 'openai' };
  }
  if (pref === 'anthropic' && hasAnthropic) {
    return { visionConfigured: true, visionProvider: 'anthropic' };
  }
  if (pref === 'auto') {
    if (hasOpenAi) return { visionConfigured: true, visionProvider: 'openai' };
    if (hasAnthropic) return { visionConfigured: true, visionProvider: 'anthropic' };
  }
  return { visionConfigured: false, visionProvider: 'fallback' };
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

async function callOpenAiVision(
  input: VisionAnalyzeInput,
  env: VisionEnv,
  fetchFn: typeof fetch
): Promise<VisionAnalysisResult> {
  const baseUrl = (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = env.VISION_MODEL || 'gpt-4o-mini';

  const response = await fetchFn(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.OPENAI_API_KEY}`,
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
    throw new Error(`OpenAI vision API responded with status ${response.status}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('OpenAI vision API returned empty response');
  }

  return parseVisionJsonResponse(content, 'openai', input.fallbackColorHex);
}

async function callAnthropicVision(
  input: VisionAnalyzeInput,
  env: VisionEnv,
  fetchFn: typeof fetch
): Promise<VisionAnalysisResult> {
  const model = env.ANTHROPIC_VISION_MODEL || 'claude-3-5-sonnet-latest';
  const supportedMediaType =
    input.mimeType === 'image/png' ||
    input.mimeType === 'image/webp' ||
    input.mimeType === 'image/gif'
      ? input.mimeType
      : 'image/jpeg';

  const response = await fetchFn('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY || '',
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
    throw new Error(`Anthropic vision API responded with status ${response.status}`);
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

export async function analyzeFilamentPhoto(
  input: VisionAnalyzeInput,
  env: VisionEnv = process.env,
  fetchFn: typeof fetch = fetch
): Promise<VisionAnalysisResult> {
  const status = getVisionConfigStatus(env);

  if (!status.visionConfigured) {
    return buildFallbackVisionResult(
      input,
      'AI vision API key is not configured on the server — dominant swatch color was extracted locally. Review and fill in the remaining details below.'
    );
  }

  try {
    if (status.visionProvider === 'openai') {
      return await callOpenAiVision(input, env, fetchFn);
    }
    if (status.visionProvider === 'anthropic') {
      return await callAnthropicVision(input, env, fetchFn);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Vision request failed';
    return buildFallbackVisionResult(
      input,
      `AI vision unavailable (${message}) — switched to local color extraction. Review and edit details below.`
    );
  }

  return buildFallbackVisionResult(
    input,
    'Switched to local color extraction. Review and edit details below.'
  );
}
