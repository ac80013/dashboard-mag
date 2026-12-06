import { create } from "zustand";
import { persist } from "zustand/middleware";
import { applyCardStyle, DEFAULT_CARD_STYLE, getCardStyleOrDefault, type CardStyle } from "@/lib/card-style";

type CardStyleStore = {
  style: CardStyle;
  setStyle: (style: CardStyle) => void;
};

export const useCardStyleStore = create<CardStyleStore>()(
  persist(
    (set) => ({
      style: DEFAULT_CARD_STYLE,
      setStyle: (style) => {
        const next = getCardStyleOrDefault(style);
        applyCardStyle(next);
        set({ style: next });
      },
    }),
    {
      name: "dashboard-card-style",
      partialize: (state) => ({ style: state.style }),
      onRehydrateStorage: () => (state) => {
        if (state) applyCardStyle(getCardStyleOrDefault(state.style));
      },
    }
  )
);

/** Applica subito appena il modulo viene caricato (prima dell'idratazione, quando possibile). */
if (typeof window !== "undefined") {
  try {
    const raw = localStorage.getItem("dashboard-card-style");
    const parsed = raw ? (JSON.parse(raw) as { state?: { style?: unknown } }) : null;
    applyCardStyle(getCardStyleOrDefault(parsed?.state?.style));
  } catch {
    applyCardStyle(DEFAULT_CARD_STYLE);
  }
}
