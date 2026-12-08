export const THEMES = ['corbel', 'blueprint'] as const;

export type ThemeName = (typeof THEMES)[number];

export const DEFAULT_THEME: ThemeName = 'corbel';

const STORAGE_KEY = 'workshop-theme';

export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value);
}

export function applyTheme(name: ThemeName, root: HTMLElement = document.documentElement): void {
  if (name === DEFAULT_THEME) delete root.dataset.theme;
  else root.dataset.theme = name;
  try {
    window.localStorage.setItem(STORAGE_KEY, name);
  } catch {
    return;
  }
}

export function storedTheme(): ThemeName {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return isThemeName(value) ? value : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function initTheme(search: string = window.location.search): ThemeName {
  const requested = new URLSearchParams(search).get('theme');
  const name = isThemeName(requested) ? requested : storedTheme();
  applyTheme(name);
  return name;
}

export type ToasterTheme = 'light' | 'dark';

export function toasterTheme(colorScheme: string): ToasterTheme {
  const schemes = colorScheme.split(/\s+/);
  return schemes.includes('dark') && !schemes.includes('light') ? 'dark' : 'light';
}

export function activeToasterTheme(root: HTMLElement = document.documentElement): ToasterTheme {
  return toasterTheme(getComputedStyle(root).colorScheme);
}

export function subscribeTheme(onChange: () => void, root: HTMLElement = document.documentElement): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(root, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
  return () => observer.disconnect();
}

