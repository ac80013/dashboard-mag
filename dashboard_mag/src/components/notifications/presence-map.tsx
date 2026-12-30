"use client";

import { cn } from "@/lib/utils";
import { withBasePath } from "@/lib/base-path";
import { mapTiles, TILE_SIZE } from "@/lib/presence";
import { PersonAvatar } from "./person-avatar";

/** Mappa ferma e leggera (solo immagini) con la persona al centro. */
export function PresenceMap({
  lat,
  lon,
  zoom = 15,
  width,
  height,
  entityId,
  name,
  className,
}: {
  lat: number;
  lon: number;
  zoom?: number;
  width: number;
  height: number;
  entityId: string;
  name: string;
  className?: string;
}) {
  return (
    <div className={cn("relative shrink-0 overflow-hidden bg-[#e8e4dc] dark:bg-[#20232b]", className)} style={{ width, height }} data-presence-map>
      <div className="absolute inset-0 dark:[filter:invert(1)_hue-rotate(180deg)_brightness(1.25)_contrast(0.85)]" aria-hidden>
        {mapTiles(lat, lon, zoom, width, height).map((tile) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={tile.key}
            src={withBasePath(`/api/map-tile?z=${zoom}&x=${tile.x}&y=${tile.y}`)}
            alt=""
            draggable={false}
            className="absolute max-w-none"
            style={{ left: tile.left, top: tile.top, width: TILE_SIZE, height: TILE_SIZE }}
            onError={(e) => {
              e.currentTarget.style.visibility = "hidden";
            }}
          />
        ))}
      </div>
      <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-[calc(100%+2px)] flex-col items-center">
        <PersonAvatar entityId={entityId} name={name} className="h-11 w-11 rounded-2xl border-[3px] border-white shadow-lg" />
        <span className="-mt-px h-0 w-0 border-x-[7px] border-t-[8px] border-x-transparent border-t-white" aria-hidden />
      </div>
      <span className="absolute bottom-1.5 right-2.5 rounded-md bg-white/75 px-1.5 py-0.5 text-[9px] leading-none text-gray-700">© OpenStreetMap</span>
    </div>
  );
}
