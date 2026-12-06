"use client";

import { applyDeviceQueryParams, deviceDashboardApiUrl } from "@/lib/device-settings";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutGrid } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { EmptyStateCard } from "@/components/layout/empty-state-card";
import { useTranslation } from "@/hooks/use-translation";

export default function HomePage() {
  const { t } = useTranslation();
  const router = useRouter();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    applyDeviceQueryParams();
    fetch(deviceDashboardApiUrl())
      .then((r) => r.json())
      .then((d) => {
        if (d?.id) {
          router.replace(`/dashboards/${d.id}`);
        } else {
          setLoading(false);
        }
      })
      .catch(() => setLoading(false));
  }, [router]);

  if (loading) {
    return (
      <AppShell activeTab="/dashboards">
        <div className="flex min-h-[calc(var(--stage-vh,1vh)*40)] items-center justify-center">
          <p className="text-sm text-gray-600 dark:text-gray-400">{t("appShell.loading")}</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell activeTab="/dashboards">
      <div className="flex min-h-[calc(var(--stage-vh,1vh)*60)] items-center justify-center px-4">
        <EmptyStateCard
          icon={LayoutGrid}
          title={t("home.welcomeTitle")}
          body={t("home.welcomeBody")}
          action={{ label: `${t("home.welcomeAction")} →`, href: "/onboarding" }}
        />
      </div>
    </AppShell>
  );
}
