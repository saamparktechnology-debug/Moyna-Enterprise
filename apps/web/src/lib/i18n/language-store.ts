//apps/web/src/lib/i18n/language-store.ts
import { useCallback, useSyncExternalStore } from 'react';
import { DEFAULT_LANGUAGE, isLanguageCode } from './languages';
import type { LanguageCode } from './languages';

/**
 * The chosen language. It is kept in the browser so the choice survives a reload and applies to the
 * sign-in page too, before anybody has signed in. Nothing here is sent to the server.
 */
export const LANGUAGE_STORAGE_KEY = 'erp.language';

const listeners = new Set<() => void>();
let current: LanguageCode | undefined;

function read(): LanguageCode {
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isLanguageCode(stored)) return stored;
  } catch {
    // Storage can be blocked; the default is used.
  }
  return DEFAULT_LANGUAGE;
}

export function getLanguage(): LanguageCode {
  current ??= read();
  return current;
}

export function setLanguage(code: LanguageCode): void {
  current = code;
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
  } catch {
    // The choice still applies until the page is closed.
  }
  listeners.forEach((listener) => listener());
}

/** Forgets the cached value so the next read comes from storage again. For tests. */
export function resetLanguageCache(): void {
  current = undefined;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLanguage(): {
  language: LanguageCode;
  setLanguage: (code: LanguageCode) => void;
} {
  const language = useSyncExternalStore(subscribe, getLanguage, () => DEFAULT_LANGUAGE);
  const change = useCallback((code: LanguageCode) => setLanguage(code), []);
  return { language, setLanguage: change };
}
