/**
 * L'interfaccia è solo in italiano. Il cookie resta per compatibilità con il resto del codice.
 */

export type Language = "it";

export const LANGUAGE_COOKIE = "dashboard-language";
/** One year; the choice is renewed on every change. */
const LANGUAGE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function parseLanguage(value: unknown): Language | null {
  if (typeof value !== "string") return null;
  return value.trim().toLowerCase() === "it" ? "it" : null;
}

export function resolveLanguage(cookieValue: string | null | undefined, envDefault: string | null | undefined): Language {
  return parseLanguage(cookieValue) ?? parseLanguage(envDefault) ?? "it";
}

export function languageCookie(language: Language): string {
  return `${LANGUAGE_COOKIE}=${language}; Path=/; Max-Age=${LANGUAGE_COOKIE_MAX_AGE}; SameSite=Lax`;
}

export function readPersistedLanguage(raw: string | null | undefined): Language | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { state?: { language?: unknown } };
    return parseLanguage(parsed?.state?.language);
  } catch {
    return null;
  }
}
