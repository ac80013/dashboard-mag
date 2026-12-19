"use client";

import { useEffect, useState } from "react";
import qrcode from "qrcode-generator";
import { withBasePath } from "@/lib/base-path";

export type PhoneQrTarget = "carica" | "musica";
export type PhoneQrState = "loading" | "ok" | "away" | "error";

/** Indirizzo di casa (rete locale): IP privato, nome .local o nome senza punti. */
export function isHomeHost(host: string): boolean {
  if (/^(10|127)\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (/^\[?[0-9a-f:]+\]?$/i.test(host) && host.includes(":")) return true;
  return host.endsWith(".local") || !host.includes(".");
}

/**
 * QR per collegare il telefono alla pagina «Carica» (foto e video) o «Musica»: niente da scrivere, solo rete di casa.
 * L'indirizzo è corto (`http://IP:3000/carica`): dalla porta 3000 ci pensa nginx a portarlo alla pagina giusta.
 */
export function usePhoneQr(
  target: PhoneQrTarget,
  extra: Record<string, string> = {},
  enabled = true,
  linkQuery = ""
) {
  const [svg, setSvg] = useState("");
  const [address, setAddress] = useState("");
  const [state, setState] = useState<PhoneQrState>("loading");
  const extraKey = JSON.stringify(extra);
  const linkKey = linkQuery;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const host = window.location.hostname;
    if (!isHomeHost(host)) {
      setState("away");
      return;
    }
    setState("loading");
    void (async () => {
      try {
        const res = await fetch(withBasePath(`/api/${target}/link${linkKey}`), { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const { token } = (await res.json()) as { token: string };
        const hostPart = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
        const base = `http://${hostPart}:3000/${target}`;
        const params = new URLSearchParams({ k: token, ...(JSON.parse(extraKey) as Record<string, string>) });
        const qr = qrcode(0, "M");
        qr.addData(`${base}?${params.toString()}`);
        qr.make();
        if (cancelled) return;
        setSvg(qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true }));
        setAddress(base);
        setState("ok");
      } catch {
        if (!cancelled) setState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [target, extraKey, enabled, linkKey]);

  return { svg, address, state };
}
