/** Card Pulsante: lancia script, pulsanti e scene di Home Assistant. */

export const BUTTON_CARD_DOMAINS = ["script", "button", "input_button", "scene"] as const;
export type ButtonCardDomain = (typeof BUTTON_CARD_DOMAINS)[number];

export function buttonCardDomain(entityId: string): ButtonCardDomain | null {
  const domain = entityId.split(".")[0];
  return (BUTTON_CARD_DOMAINS as readonly string[]).includes(domain) ? (domain as ButtonCardDomain) : null;
}

export function isButtonCardEntityId(entityId: string): boolean {
  return buttonCardDomain(entityId) != null;
}

/** Servizio da chiamare per "premere" l'entità. */
export function buttonCardService(entityId: string): { domain: string; service: string } | null {
  const domain = buttonCardDomain(entityId);
  if (!domain) return null;
  if (domain === "button" || domain === "input_button") return { domain, service: "press" };
  return { domain, service: "turn_on" };
}
