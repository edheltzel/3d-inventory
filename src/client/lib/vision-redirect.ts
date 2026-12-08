export const VISION_REDIRECT_OUTCOMES = ['connected', 'expired', 'denied', 'failed'] as const;
export type VisionRedirectOutcome = (typeof VISION_REDIRECT_OUTCOMES)[number];

export function isVisionRedirectOutcome(value: string | null): value is VisionRedirectOutcome {
  return value !== null && VISION_REDIRECT_OUTCOMES.includes(value as VisionRedirectOutcome);
}
export function consumeVisionRedirectOutcome(url: URL): VisionRedirectOutcome | null {
  const outcome = url.searchParams.get('vision');
  url.searchParams.delete('vision');
  return isVisionRedirectOutcome(outcome) ? outcome : null;
}
export function getVisionSettingsCallback(url: URL): { open: boolean; outcome: VisionRedirectOutcome | null } {
  const outcome = isVisionRedirectOutcome(url.searchParams.get('vision')) ? url.searchParams.get('vision') as VisionRedirectOutcome : null;
  return { open: outcome !== null, outcome };
}
