"use client";

import { Flame, MoreVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/hooks/use-translation";
import { useEntityStateStore } from "@/stores/entity-state-store";
import {
  guessHeatingKind,
  heatingCurrentTemp,
  heatingStatus,
  heatingSummary,
  heatingTargetTemp,
  isHeatingActive,
  normalizeHeatingKind,
  normalizeHeatingTileSize,
  type HeatingKind,
  type HeatingStatus,
  type HeatingTileSize,
} from "@/lib/heating-card";

/** Colori per stato: principale (tubi, aria), chiaro (sfondo) e alone. */
const ACCENT: Record<HeatingStatus, { main: string; hot: string; soft: string; glow: string }> = {
  heating: { main: "#f97316", hot: "#fdba74", soft: "rgba(249,115,22,0.16)", glow: "rgba(249,115,22,0.55)" },
  cooling: { main: "#0ea5e9", hot: "#7dd3fc", soft: "rgba(14,165,233,0.16)", glow: "rgba(14,165,233,0.5)" },
  running: { main: "#14b8a6", hot: "#5eead4", soft: "rgba(20,184,166,0.16)", glow: "rgba(20,184,166,0.5)" },
  idle: { main: "#94a3b8", hot: "#cbd5e1", soft: "rgba(148,163,184,0.12)", glow: "rgba(148,163,184,0)" },
  off: { main: "#94a3b8", hot: "#cbd5e1", soft: "rgba(148,163,184,0.08)", glow: "rgba(148,163,184,0)" },
  unavailable: { main: "#94a3b8", hot: "#cbd5e1", soft: "rgba(148,163,184,0.05)", glow: "rgba(148,163,184,0)" },
};

/** Misure per grandezza scelta: larghezza minima della tessera, altezza del disegno e testi. */
const SIZES: Record<HeatingTileSize, { min: number; art: string; name: string; meta: string; temp: string }> = {
  small: { min: 110, art: "h-16", name: "text-[0.8rem]", meta: "text-[0.7rem]", temp: "text-base" },
  medium: { min: 150, art: "h-24", name: "text-sm", meta: "text-xs", temp: "text-xl" },
  large: { min: 210, art: "h-36", name: "text-base", meta: "text-sm", temp: "text-2xl" },
};

const HEATING_CSS = `
.hc-svg .hc-metal-a{stop-color:#f4f6f9}
.hc-svg .hc-metal-b{stop-color:#c5ccd6}
.hc-svg .hc-metal-edge{stroke:#aab2bf}
.hc-svg .hc-dark{fill:#9aa3b0}
.hc-svg .hc-pipe{stroke:#b3bac6}
.hc-svg .hc-pipe-hi{stroke:#e3e7ed}
.hc-svg .hc-screed{fill:#cbd1da}
.hc-svg .hc-floor{fill:#e5e7eb}
.hc-svg .hc-line{stroke:#aeb6c2}
.hc-svg .hc-screed-edge{stroke:#c3cad5}
.hc-svg .hc-speck{fill:#b9c0cb}
.dark .hc-svg .hc-metal-a{stop-color:#5b6677}
.dark .hc-svg .hc-metal-b{stop-color:#38414f}
.dark .hc-svg .hc-metal-edge{stroke:#2b323d}
.dark .hc-svg .hc-dark{fill:#4b5565}
.dark .hc-svg .hc-pipe{stroke:#566174}
.dark .hc-svg .hc-pipe-hi{stroke:#6b7789}
.dark .hc-svg .hc-screed{fill:#2c333e}
.dark .hc-svg .hc-floor{fill:#3b4350}
.dark .hc-svg .hc-line{stroke:#4b5563}
.dark .hc-svg .hc-screed-edge{stroke:#262c36}
.dark .hc-svg .hc-speck{fill:#4a5464}
.hc-wave{opacity:.6;fill:none;stroke-linecap:round}
.hc-anim-rise{animation:hc-rise 2.8s ease-in infinite}
.hc-anim-flow{animation:hc-flow 1.6s linear infinite}
.hc-anim-sheen{animation:hc-sheen 4s linear infinite}
.hc-anim-pulse{animation:hc-pulse 2.4s ease-in-out infinite}
@keyframes hc-rise{0%{transform:translateY(6px);opacity:0}30%{opacity:.95}100%{transform:translateY(-14px);opacity:0}}
@keyframes hc-flow{to{stroke-dashoffset:-20}}
@keyframes hc-sheen{to{stroke-dashoffset:-60}}
@keyframes hc-pulse{0%,100%{opacity:.55}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){
  .hc-anim-rise,.hc-anim-flow,.hc-anim-sheen,.hc-anim-pulse{animation:none!important}
}
`;

function delay(seconds: number) {
  return { animationDelay: `${seconds}s` } as const;
}

/** Calore che sale: righe ondulate che si alzano e svaniscono. */
function Waves({ xs, y, color, width = 2.2, step = 0.5 }: { xs: number[]; y: number; color: string; width?: number; step?: number }) {
  return (
    <>
      {xs.map((x, i) => (
        <path
          key={x}
          d={`M${x} ${y} q3.5 -3.5 0 -7 t0 -7 t0 -7`}
          stroke={color}
          strokeWidth={width}
          className="hc-wave hc-anim-rise"
          style={delay(i * step)}
        />
      ))}
    </>
  );
}

/** Termosifone: radiatore a colonne con valvola e tubi; da acceso si scalda e manda su aria calda. */
function RadiatorArt({ status }: { status: HeatingStatus }) {
  const active = isHeatingActive(status);
  const accent = ACCENT[status];
  const cols = Array.from({ length: 8 }, (_, i) => 16 + i * 11);
  const body = `hc-rad-body-${status}`;
  const blur = `hc-rad-blur-${status}`;
  return (
    <svg viewBox="0 0 120 80" className="hc-svg h-full w-full" aria-hidden>
      <defs>
        <linearGradient id={body} x1="0" y1="0" x2="1" y2="0">
          {active ? (
            <>
              <stop offset="0" stopColor={accent.main} />
              <stop offset="0.45" stopColor={accent.hot} />
              <stop offset="1" stopColor={accent.main} />
            </>
          ) : (
            <>
              <stop offset="0" className="hc-metal-b" />
              <stop offset="0.45" className="hc-metal-a" />
              <stop offset="1" className="hc-metal-b" />
            </>
          )}
        </linearGradient>
        <filter id={blur} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      {active ? <rect x="8" y="16" width="104" height="52" rx="10" fill={accent.glow} filter={`url(#${blur})`} className="hc-anim-pulse" /> : null}
      {/* ombra sul muro */}
      <ellipse cx="60" cy="70" rx="46" ry="3" fill="#000" opacity="0.08" />
      {/* staffe */}
      <rect x="22" y="14" width="5" height="10" rx="1.5" className="hc-dark" />
      <rect x="93" y="14" width="5" height="10" rx="1.5" className="hc-dark" />
      {/* collettore alto con griglia */}
      <rect x="10" y="14" width="100" height="8" rx="4" fill={active ? accent.main : undefined} className={active ? undefined : "hc-dark"} />
      {Array.from({ length: 14 }, (_, i) => (
        <rect key={i} x={16 + i * 6.8} y="16.4" width="3.6" height="3.2" rx="1.2" fill="#000" opacity="0.22" />
      ))}
      {/* colonne */}
      {cols.map((x) => (
        <g key={x}>
          <rect x={x} y="21" width="9" height="42" rx="4.5" fill={`url(#${body})`} stroke={active ? "none" : undefined} className={active ? undefined : "hc-metal-edge"} strokeWidth="0.6" />
          <rect x={x + 1.8} y="24" width="1.6" height="35" rx="0.8" fill="#fff" opacity={active ? 0.45 : 0.7} />
        </g>
      ))}
      {/* collettore basso */}
      <rect x="10" y="60" width="100" height="8" rx="4" fill={active ? accent.main : undefined} className={active ? undefined : "hc-dark"} />
      {/* tubi a pavimento e valvole */}
      <rect x="21" y="68" width="5" height="10" rx="1.5" className="hc-dark" />
      <rect x="94" y="68" width="5" height="10" rx="1.5" className="hc-dark" />
      <rect x="17" y="70" width="13" height="5" rx="2.5" fill={active ? accent.main : undefined} className={active ? undefined : "hc-dark"} />
      <rect x="92" y="70" width="13" height="5" rx="2.5" className="hc-dark" />
      {active ? <Waves xs={[26, 48, 70, 92]} y={12} color={accent.main} /> : null}
    </svg>
  );
}

/** Riscaldamento a pavimento: sezione del pavimento con la serpentina dei tubi e il calore che sale. */
function FloorArt({ status }: { status: HeatingStatus }) {
  const active = isHeatingActive(status);
  const accent = ACCENT[status];
  const pipe = "M10 50 H78 q8 0 8 -5 t-8 -5 H18 q-8 0 -8 -5 t8 -5 H78";
  return (
    <svg viewBox="0 0 96 64" className="hc-svg h-full w-full" aria-hidden>
      <defs>
        <linearGradient id={`hc-floor-heat-${status}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={accent.main} stopOpacity="0.55" />
          <stop offset="1" stopColor={accent.main} stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* massetto e piastrelle */}
      <rect x="4" y="28" width="88" height="30" rx="4" className="hc-screed" />
      <rect x="4" y="24" width="88" height="6" rx="2" className="hc-floor" />
      {[16, 30, 44, 58, 72, 86].map((x) => (
        <line key={x} x1={x} y1="24" x2={x} y2="30" strokeWidth="1" className="hc-line" />
      ))}
      {active ? <rect x="4" y="12" width="88" height="14" fill={`url(#hc-floor-heat-${status})`} className="hc-anim-pulse" /> : null}
      {/* tubo a serpentina */}
      <path d={pipe} fill="none" strokeWidth="3.4" strokeLinecap="round" className="hc-line" />
      {active ? (
        <path d={pipe} fill="none" stroke={accent.main} strokeWidth="3.4" strokeLinecap="round" strokeDasharray="6 4" className="hc-anim-flow" />
      ) : null}
      {active ? <Waves xs={[16, 34, 52, 70]} y={22} color={accent.main} /> : null}
    </svg>
  );
}

function HeatingArt({ kind, status }: { kind: HeatingKind; status: HeatingStatus }) {
  return kind === "floor" ? <FloorArt status={status} /> : <RadiatorArt status={status} />;
}

function formatTemp(value: number | null): string | null {
  if (value === null) return null;
  const rounded = Math.round(value * 10) / 10;
  return `${String(rounded).replace(".", ",")}°`;
}

export function HeatingCardWidget({
  title,
  device_entity_ids = [],
  device_names,
  heating_kinds,
  temp_sensor_ids,
  show_zone_status = true,
  tile_size,
  embedded = false,
  className,
  onMoreClick,
}: {
  title?: string;
  device_entity_ids?: string[];
  device_names?: Record<string, string>;
  heating_kinds?: Record<string, string>;
  /** Sensore di temperatura della stanza per entity_id. */
  temp_sensor_ids?: Record<string, string>;
  /** Mostra testo di stato e temperature sotto ogni zona. */
  show_zone_status?: boolean;
  tile_size?: string;
  /** Dentro la card flottante, che ha già lo sfondo: niente secondo strato di vetro. */
  embedded?: boolean;
  className?: string;
  onMoreClick?: () => void;
}) {
  const { t } = useTranslation();
  const states = useEntityStateStore((s) => s.states);
  const size = SIZES[normalizeHeatingTileSize(tile_size)];

  const items = device_entity_ids.map((entityId) => {
    const entity = states[entityId];
    const friendly = typeof entity?.attributes?.friendly_name === "string" ? entity.attributes.friendly_name : undefined;
    const name = device_names?.[entityId]?.trim() || friendly || entityId;
    const kind = normalizeHeatingKind(heating_kinds?.[entityId]) ?? guessHeatingKind(entityId, friendly);
    const status = heatingStatus(entity);
    const sensorId = temp_sensor_ids?.[entityId];
    const sensorValue = sensorId ? Number(String(states[sensorId]?.state ?? "").replace(",", ".")) : NaN;
    const current = formatTemp(Number.isFinite(sensorValue) && states[sensorId as string]?.state !== "" ? sensorValue : heatingCurrentTemp(entity));
    const target = formatTemp(heatingTargetTemp(entity));
    return { entityId, name, kind, status, current, target, isClimate: entityId.startsWith("climate.") };
  });
  const { active, total } = heatingSummary(items.map((i) => i.status));

  return (
    <div
      className={cn(
        "flex w-full flex-col overflow-hidden rounded-2xl text-gray-900 dark:text-white",
        !embedded && "glass-surface shadow-xl",
        className
      )}
    >
      <style>{HEATING_CSS}</style>
      <div className="flex items-center justify-between gap-2 border-b border-gray-200 px-4 py-3 dark:border-white/10">
        <p className="min-w-0 truncate text-[1.2rem] font-semibold tracking-tight">{title || t("cardType.heating_card")}</p>
        <div className="flex shrink-0 items-center gap-1">
          {total > 0 ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
                active > 0
                  ? "bg-orange-500/15 text-orange-600 dark:text-orange-300"
                  : "bg-gray-200 text-gray-500 dark:bg-white/10 dark:text-gray-400"
              )}
            >
              <Flame className="h-3.5 w-3.5" aria-hidden />
              {t("heating.activeCount").replace("{active}", String(active)).replace("{total}", String(total))}
            </span>
          ) : null}
          {onMoreClick ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMoreClick();
              }}
              className="tile-kebab-hit rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10"
              aria-label={t("common.options")}
            >
              <MoreVertical className="h-5 w-5" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="p-3">
        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">{t("heating.configurePrompt")}</p>
        ) : (
          <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${size.min}px, 1fr))` }}>
            {items.map((item) => {
              const accent = ACCENT[item.status];
              const on = isHeatingActive(item.status);
              return (
                <div
                  key={item.entityId}
                  data-heating-status={item.status}
                  data-heating-kind={item.kind}
                  className={cn(
                    "flex min-w-0 flex-col rounded-xl border px-2 pb-2 pt-1.5 transition-colors",
                    on ? "border-transparent" : "border-gray-200 dark:border-white/10",
                    item.status === "unavailable" && "opacity-60"
                  )}
                  style={{ background: on ? accent.soft : undefined }}
                >
                  <div className={cn("w-full", size.art)}>
                    <HeatingArt kind={item.kind} status={item.status} />
                  </div>
                  <p
                    className={cn("mt-1 break-words font-semibold leading-tight", size.name)}
                    style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
                    title={item.entityId}
                  >
                    {item.name}
                  </p>
                  {show_zone_status || item.current ? (
                    <div className="mt-0.5 flex items-baseline justify-between gap-2">
                      {show_zone_status ? (
                        <p className={cn("min-w-0 truncate leading-tight", size.meta)} style={{ color: on ? accent.main : undefined }}>
                          <span className={cn(!on && "text-gray-500 dark:text-gray-400")}>{t(`heating.status.${item.status}`)}</span>
                        </p>
                      ) : (
                        <span />
                      )}
                      {item.current ? (
                        <p
                          className={cn("shrink-0 font-semibold tabular-nums leading-none", size.temp)}
                          data-heating-room-temp
                          title={t("heating.roomTemp")}
                        >
                          {item.current}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  {show_zone_status && item.target ? (
                    <p className={cn("truncate tabular-nums leading-tight text-gray-500 dark:text-gray-400", size.meta)}>
                      {t("heating.setTo").replace("{temp}", item.target)}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
