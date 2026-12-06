"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { HousePlanEditor, type PlanEntity } from "@/components/energy/overview/house-plan-editor";
import { HousePlanView } from "@/components/energy/overview/house-plan-view";
import { useHousePlan } from "@/components/energy/overview/use-house-plan";
import { SettingsGroup, SettingsToggle } from "@/components/settings/settings-panel";
import { MAX_PLAN_SCALE, MIN_PLAN_SCALE, clampScale, starterPlan, type HousePlan } from "@/lib/house-plan";
import { useThemeStore } from "@/stores/theme-store";

const btn =
  "inline-flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:bg-white/10 dark:text-gray-100";

/**
 * Piantina 3D della casa: si imposta solo da qui (Impostazioni → Energia),
 * così la pagina Energia resta com'è e nessuno la può cambiare.
 */
export function HousePlanSettings({ entities }: { entities: PlanEntity[] }) {
  const { plan, update } = useHousePlan();
  const theme = useThemeStore((s) => s.resolved);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedFurnitureId, setSelectedFurnitureId] = useState<string | null>(null);
  const [pendingCam, setPendingCam] = useState<{ az: number; el: number } | null>(null);
  const dark = theme === "dark";

  if (!plan) return null;
  const selected = plan.rooms.find((r) => r.id === selectedId) ?? null;
  const change = (next: HousePlan) => update(next);
  const percent = Math.round(plan.scale * 100);
  const setScale = (value: number) => change({ ...plan, scale: clampScale(value) });

  return (
    <SettingsGroup
      title="Piantina 3D della casa"
      description="Mostra nella pagina Energia una piantina isometrica a un piano al posto della villa. Si modifica solo da qui."
    >
      <SettingsToggle
        checked={plan.enabled}
        onChange={(on) => {
          if (on && plan.rooms.length === 0) change(starterPlan());
          else change({ ...plan, enabled: on });
        }}
        label="Mostra la piantina 3D al posto della villa"
      />

      {plan.enabled ? (
        <div className="space-y-4 px-5 pb-4 pt-2">
          <div>
            <p className="mb-1 text-xs font-medium text-gray-600 dark:text-gray-300">Dimensione della piantina: {percent}%</p>
            <div className="flex items-center gap-2">
              <button type="button" className={btn} aria-label="Più piccola" onClick={() => setScale(plan.scale - 0.1)}>
                <Minus className="h-4 w-4" aria-hidden />
              </button>
              <input
                type="range"
                aria-label="Dimensione della piantina"
                min={Math.round(MIN_PLAN_SCALE * 100)}
                max={Math.round(MAX_PLAN_SCALE * 100)}
                step={5}
                value={percent}
                onChange={(e) => setScale(Number(e.target.value) / 100)}
                className="h-10 min-w-0 flex-1 accent-[#4700B5]"
              />
              <button type="button" className={btn} aria-label="Più grande" onClick={() => setScale(plan.scale + 0.1)}>
                <Plus className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" className="h-10 rounded-xl border border-gray-200 px-3 text-sm dark:border-white/10 dark:text-gray-100" onClick={() => setScale(1)}>
                100%
              </button>
            </div>
          </div>

          <div
            data-house-plan-preview
            className="overflow-hidden rounded-2xl border border-gray-200 bg-white/60 dark:border-white/10 dark:bg-white/5"
            style={{ height: 480 }}
          >
            <HousePlanView
              plan={plan}
              dark={dark}
              editing
              selectedId={selectedId}
              selectedFurnitureId={selectedFurnitureId}
              onSelect={(id) => {
                setSelectedId(id);
                if (id !== selectedId) setSelectedFurnitureId(null);
              }}
              onSelectFurniture={(roomId, furnitureId) => {
                setSelectedId(roomId);
                setSelectedFurnitureId(furnitureId);
              }}
              onChange={change}
              onCameraChange={setPendingCam}
            />
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Trascina una stanza o un mobile per spostarlo. Trascina lo sfondo per girare la vista, pizzica o usa la rotella per ingrandire.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!pendingCam}
              className="h-10 rounded-xl bg-[#4700B5] px-4 text-sm font-semibold text-white disabled:opacity-40"
              onClick={() => pendingCam && change({ ...plan, cam: pendingCam })}
            >
              Usa questa vista nella pagina Energia
            </button>
            {plan.cam ? (
              <button
                type="button"
                className="h-10 rounded-xl border border-gray-200 px-3 text-sm dark:border-white/10 dark:text-gray-100"
                onClick={() => {
                  const { cam: _cam, ...rest } = plan;
                  void _cam;
                  setPendingCam(null);
                  change(rest);
                }}
              >
                Vista standard
              </button>
            ) : null}
          </div>

          <HousePlanEditor
            plan={plan}
            selected={selected}
            selectedFurnitureId={selectedFurnitureId}
            entities={entities}
            onChange={change}
            onSelect={(id) => {
              setSelectedId(id);
              setSelectedFurnitureId(null);
            }}
            onSelectFurniture={(roomId, furnitureId) => {
              setSelectedId(roomId);
              setSelectedFurnitureId(furnitureId);
            }}
          />
        </div>
      ) : null}
    </SettingsGroup>
  );
}
