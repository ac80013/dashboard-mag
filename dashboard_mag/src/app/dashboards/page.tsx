"use client";

import { applyDeviceQueryParams, deviceDashboardApiUrl } from "@/lib/device-settings";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { useTranslation } from "@/hooks/use-translation";

export default function DashboardsPage() {
  const { t } = useTranslation();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        applyDeviceQueryParams();
        const r = await fetch(deviceDashboardApiUrl());
        const d = r.ok ? await r.json() : null;
        if (cancelled) return;
        if (d?.id) {
          router.replace(`/dashboards/${d.id}`);
        } else if (!r.ok) {
          router.replace("/");
        } else {
          router.replace("/onboarding/start");
        }
      } catch {
        if (!cancelled) router.replace("/");
      }
    })();
    return () => { cancelled = true; };
  }, [router]);

  return (
    <AppShell activeTab="/dashboards">
      <div className="flex min-h-[calc(var(--stage-vh,1vh)*40)] items-center justify-center">
        <p className="text-sm text-gray-500">{t("appShell.loading")}</p>
      </div>
    </AppShell>
  );
}
