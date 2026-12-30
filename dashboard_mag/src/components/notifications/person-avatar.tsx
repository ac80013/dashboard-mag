"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { withBasePath } from "@/lib/base-path";
import { useEntityStateStore } from "@/stores/entity-state-store";

/** Foto della persona di Home Assistant, o l'iniziale se non c'è. */
export function PersonAvatar({ entityId, name, className }: { entityId: string; name: string; className?: string }) {
  const picture = useEntityStateStore((s) => s.states[entityId]?.attributes?.entity_picture as string | undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [picture]);
  return (
    <span
      aria-hidden
      className={cn("flex shrink-0 items-center justify-center overflow-hidden bg-white font-semibold text-gray-600", className)}
    >
      {picture && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={withBasePath(`/api/ha/media-image?entity_id=${encodeURIComponent(entityId)}&t=${encodeURIComponent(picture)}`)}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        (name.trim()[0] ?? "?").toUpperCase()
      )}
    </span>
  );
}
