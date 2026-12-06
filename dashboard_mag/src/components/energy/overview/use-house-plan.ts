"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_PLAN, sanitizePlan, type HousePlan } from "@/lib/house-plan";

/** Legge e salva la piantina della casa (salvataggio ritardato di mezzo secondo). */
export function useHousePlan() {
  const [plan, setPlanState] = useState<HousePlan | null>(null);
  const timer = useRef<number | null>(null);
  const latest = useRef<HousePlan | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/house-plan", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        const next = data ? sanitizePlan(data) : { ...DEFAULT_PLAN, rooms: [] };
        latest.current = next;
        setPlanState(next);
      })
      .catch(() => {
        if (!cancelled) {
          const next = { ...DEFAULT_PLAN, rooms: [] };
          latest.current = next;
          setPlanState(next);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const flush = useCallback(() => {
    if (timer.current != null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    const body = latest.current;
    if (!body) return;
    void fetch("/api/house-plan", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => undefined);
  }, []);

  const update = useCallback(
    (next: HousePlan | ((current: HousePlan) => HousePlan)) => {
      const base = latest.current ?? { ...DEFAULT_PLAN, rooms: [] };
      const value = typeof next === "function" ? next(base) : next;
      latest.current = value;
      setPlanState(value);
      if (timer.current != null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, 500);
    },
    [flush]
  );

  useEffect(() => () => {
    if (timer.current != null) flush();
  }, [flush]);

  return { plan, update };
}
