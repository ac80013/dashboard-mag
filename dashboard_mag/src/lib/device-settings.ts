"use client";

import { useSyncExternalStore } from "react";
import { resolveHideHaBar } from "@/lib/ha-chrome";

/**
 * Impostazioni PER DISPOSITIVO (salvate nel browser di ogni tablet, non sul server):
 * posizione della barra di navigazione, dashboard mostrata, modalità tablet e barra di Home Assistant.
 */

export type NavPosition = "left" | "right" | "top" | "bottom";
export const NAV_POSITIONS: NavPosition[] = ["left", "right", "top", "bottom"];

const KEY_NAV = "dashboard.navPosition";
const KEY_DASH = "dashboard.deviceDashboardId";
const KEY_KIOSK = "dashboard.kiosk";
const KEY_LOW3D = "dashboard.lowQuality3d";
const KEY_HABAR = "dashboard.hideHaBar";
const KEY_QRPILLS = "dashboard.qrPills";
const KEY_PRESENCE = "dashboard.presenceAlerts";
const KEY_PRESENCE_MAP = "dashboard.presenceMap";
const EVENT = "device-settings-changed";

/** Spessore riservato alla barra: laterale 5.5rem (88px), alta/bassa 5rem (80px). */
export const NAV_SIDE_INSET_PX = 88;
export const NAV_BAR_INSET_PX = 80;

function read(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** Sotto questa larghezza (telefoni) la barra va in basso, se non è stato scelto altro. */
const PHONE_MAX_WIDTH_PX = 640;

export function getNavPosition(): NavPosition {
  const v = read(KEY_NAV);
  if (v === "left" || v === "right" || v === "top" || v === "bottom") return v;
  if (typeof window !== "undefined" && window.innerWidth < PHONE_MAX_WIDTH_PX) return "bottom";
  return "left";
}

export function setNavPosition(position: NavPosition): void {
  write(KEY_NAV, position);
}

export function useNavPosition(): NavPosition {
  return useSyncExternalStore(subscribe, getNavPosition, () => "left" as NavPosition);
}

export type NavInsets = { left: number; right: number; top: number; bottom: number };

/** Spazio (px) occupato dalla barra su ciascun lato. */
export function navInsets(position: NavPosition): NavInsets {
  return {
    left: position === "left" ? NAV_SIDE_INSET_PX : 0,
    right: position === "right" ? NAV_SIDE_INSET_PX : 0,
    top: position === "top" ? NAV_BAR_INSET_PX : 0,
    bottom: position === "bottom" ? NAV_BAR_INSET_PX : 0,
  };
}

/** Dashboard scelta per questo dispositivo (null = principale). */
export function getDeviceDashboardId(): string | null {
  const v = read(KEY_DASH);
  return v && v.trim() ? v : null;
}

export function setDeviceDashboardId(id: string | null): void {
  write(KEY_DASH, id && id.trim() ? id : null);
}

export function useDeviceDashboardId(): string | null {
  return useSyncExternalStore(subscribe, getDeviceDashboardId, () => null);
}

/** Modalità tablet: nasconde il pulsante Impostazioni nella barra (si riattiva da Impostazioni o con ?kiosk=off). */
export function getKioskMode(): boolean {
  return read(KEY_KIOSK) === "1";
}

export function setKioskMode(on: boolean): void {
  write(KEY_KIOSK, on ? "1" : null);
}

export function useKioskMode(): boolean {
  return useSyncExternalStore(subscribe, getKioskMode, () => false);
}

/** Piantina 3D in qualità bassa: niente ombre né bordi levigati. Per tablet lenti. */
export function getLowQuality3D(): boolean {
  return read(KEY_LOW3D) === "1";
}

export function setLowQuality3D(on: boolean): void {
  write(KEY_LOW3D, on ? "1" : null);
}

export function useLowQuality3D(): boolean {
  return useSyncExternalStore(subscribe, getLowQuality3D, () => false);
}

/**
 * Barra di Home Assistant sopra la dashboard. Senza una scelta di questo dispositivo è nascosta dentro l'app
 * di Home Assistant (tablet e telefono) e visibile altrove; la scelta ("on"/"off") vale sempre.
 */
export function getHideHaBar(): boolean {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  return resolveHideHaBar(read(KEY_HABAR), ua);
}

export function setHideHaBar(on: boolean): void {
  write(KEY_HABAR, on ? "on" : "off");
}

/** Toglie la scelta: torna al comportamento di partenza (nascosta solo dentro l'app di Home Assistant). */
export function resetHideHaBar(): void {
  write(KEY_HABAR, null);
}

export function useHideHaBar(): boolean {
  return useSyncExternalStore(subscribe, getHideHaBar, () => false);
}

/** Pillole in alto con i QR per collegare il telefono alla musica e alle foto: accese salvo scelta contraria. */
export function getQrPills(): boolean {
  return read(KEY_QRPILLS) !== "off";
}

export function setQrPills(on: boolean): void {
  write(KEY_QRPILLS, on ? "on" : "off");
}

export function useQrPills(): boolean {
  return useSyncExternalStore(subscribe, getQrPills, () => false);
}

/** Avvisi «è rientrato / è uscito» delle persone di Home Assistant: accesi salvo scelta contraria. */
export function setPresenceAlerts(on: boolean): void {
  write(KEY_PRESENCE, on ? null : "off");
}

export function usePresenceAlerts(): boolean {
  return useSyncExternalStore(subscribe, () => read(KEY_PRESENCE) !== "off", () => false);
}

/** Mappa negli avvisi e nella scheda della persona: accesa salvo scelta contraria. */
export function setPresenceMap(on: boolean): void {
  write(KEY_PRESENCE_MAP, on ? null : "off");
}

export function usePresenceMap(): boolean {
  return useSyncExternalStore(subscribe, () => read(KEY_PRESENCE_MAP) !== "off", () => false);
}

/**
 * Parametri URL comodi per configurare un tablet con un solo link:
 *   ?dashboard=<id>   scegli la dashboard di questo dispositivo
 *   ?nav=left|right|top|bottom
 *   ?kiosk=on|off
 *   ?quality3d=low|high
 *   ?habar=hide|show|auto   barra di Home Assistant (auto = nascosta solo nell'app)
 */
export function applyDeviceQueryParams(): void {
  if (typeof window === "undefined") return;
  try {
    const params = new URLSearchParams(window.location.search);
    const dash = params.get("dashboard");
    if (dash) setDeviceDashboardId(dash);
    const nav = params.get("nav");
    if (nav === "left" || nav === "right" || nav === "top" || nav === "bottom") setNavPosition(nav);
    const kiosk = params.get("kiosk");
    if (kiosk === "on") setKioskMode(true);
    if (kiosk === "off") setKioskMode(false);
    const quality = params.get("quality3d");
    if (quality === "low") setLowQuality3D(true);
    if (quality === "high") setLowQuality3D(false);
    const haBar = params.get("habar");
    if (haBar === "hide") setHideHaBar(true);
    if (haBar === "show") setHideHaBar(false);
    if (haBar === "auto") resetHideHaBar();
  } catch {
    // ignore
  }
}

/** URL API della dashboard di questo dispositivo (con ripiego sulla principale lato server). */
export function deviceDashboardApiUrl(): string {
  const id = getDeviceDashboardId();
  return id ? `/api/dashboard?id=${encodeURIComponent(id)}` : "/api/dashboard";
}
