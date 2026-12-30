/** Saluto della Home: cambia con l'ora e, nei giorni di festa, con la data. Usa l'orologio del dispositivo. */

export type GreetingColor = "auto" | "white" | "dark";
export const GREETING_DEFAULT_WIDTH = 520;
export const GREETING_MAX_WIDTH = 1100;

/** Domenica di Pasqua (calendario gregoriano, metodo di Meeus): mese 1-12 e giorno. */
export function easterSunday(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return { month: Math.floor(n / 31), day: (n % 31) + 1 };
}

const FIXED_DAYS: Record<string, string> = {
  "1-1": "Buon anno",
  "1-6": "Buona Epifania",
  "8-15": "Buon Ferragosto",
  "12-24": "Buona Vigilia",
  "12-25": "Buon Natale",
  "12-26": "Buon Santo Stefano",
  "12-31": "Buon San Silvestro",
};

/** Saluto di festa per la data, oppure null nei giorni normali. */
export function holidayGreeting(date: Date): string | null {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const fixed = FIXED_DAYS[`${month}-${day}`];
  if (fixed) return fixed;
  const easter = easterSunday(date.getFullYear());
  if (month === easter.month && day === easter.day) return "Buona Pasqua";
  const monday = new Date(date.getFullYear(), easter.month - 1, easter.day + 1);
  if (month === monday.getMonth() + 1 && day === monday.getDate()) return "Buona Pasquetta";
  return null;
}

export function timeGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour >= 5 && hour < 13) return "Buongiorno";
  if (hour >= 13 && hour < 18) return "Buon pomeriggio";
  return "Buonasera";
}

export function greetingText(date: Date, name?: string | null): string {
  const hello = holidayGreeting(date) ?? timeGreeting(date);
  const who = name?.trim();
  return who ? `${hello}, ${who}` : hello;
}

/** Grandezza del testo: il più grande che sta su una riga nella larghezza della card. */
export function greetingFontSize(text: string, width: number): number {
  const perChar = 0.56;
  return Math.round(Math.max(16, Math.min(64, width / (Math.max(1, text.length) * perChar))));
}
