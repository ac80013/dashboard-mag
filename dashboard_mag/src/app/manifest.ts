import type { MetadataRoute } from "next";
import { withBasePath } from "@/lib/base-path";

/** Ingress-safe PWA manifest (paths include addon basePath when set). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dashboard MAG",
    short_name: "MAG",
    description: "Dashboard touch per Home Assistant, di MAG Smart Home",
    start_url: withBasePath("/"),
    display: "standalone",
    background_color: "#0E0D0E",
    theme_color: "#0E0D0E",
    orientation: "any",
    scope: withBasePath("/"),
    icons: [
      {
        src: withBasePath("/mag-icon-192.png"),
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: withBasePath("/mag-icon-512.png"),
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
