const STORAGE_KEY = "scribe-font-size";
const DEFAULT_SIZE = 16;
const MIN_SIZE = 12;
const MAX_SIZE = 24;
const STEP = 2;

export function readFontSize(): number {
  const stored = Number.parseInt(localStorage.getItem(STORAGE_KEY) ?? "", 10);
  if (!Number.isFinite(stored)) return DEFAULT_SIZE;
  return clamp(stored);
}

export function applyFontSize(size: number): number {
  const next = clamp(size);
  document.documentElement.style.fontSize = `${next}px`;
  localStorage.setItem(STORAGE_KEY, String(next));
  return next;
}

export function bumpFontSize(current: number, direction: 1 | -1): number {
  return applyFontSize(current + direction * STEP);
}

export function canDecreaseFontSize(size: number): boolean {
  return size > MIN_SIZE;
}

export function canIncreaseFontSize(size: number): boolean {
  return size < MAX_SIZE;
}

function clamp(size: number): number {
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, size));
}
