"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { HousePlan3D } from "@/components/energy/overview/house-plan-3d";
import type { HousePlanGLProps } from "@/components/energy/overview/house-plan-gl";

const HousePlanGL = dynamic(() => import("@/components/energy/overview/house-plan-gl"), { ssr: false, loading: () => null });

function webglOk(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Piantina 3D vera (WebGL). Se il dispositivo non supporta WebGL usa il disegno isometrico semplice. */
export function HousePlanView(props: HousePlanGLProps) {
  const [mode, setMode] = useState<"gl" | "svg" | null>(null);
  useEffect(() => {
    setMode(webglOk() ? "gl" : "svg");
  }, []);
  if (mode === null) return null;
  if (mode === "svg") {
    return (
      <HousePlan3D
        plan={props.plan}
        dark={props.dark}
        editing={props.editing}
        selectedId={props.selectedId}
        onSelect={props.onSelect}
        onChange={props.onChange}
        onOpenRoom={props.onOpenRoom}
      />
    );
  }
  return <HousePlanGL {...props} onUnsupported={() => setMode("svg")} />;
}
