import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { folderMediaUrl, playableItems, type FolderMediaItem } from "./screensaver-playlist";

vi.mock("@/lib/require-api-auth", () => ({ requireApiAuthOrUpload: async () => null }));

const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

let root = "";
beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "mag-light-"));
  process.env.SCREENSAVER_PHOTO_DIR = path.join(root, "in");
  process.env.SCREENSAVER_LIGHT_DIR = path.join(root, "light");
  execFileSync("mkdir", ["-p", path.join(root, "in")]);
  vi.resetModules();
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  delete process.env.SCREENSAVER_PHOTO_DIR;
  delete process.env.SCREENSAVER_LIGHT_DIR;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("scelta dei file da mostrare", () => {
  const image: FolderMediaItem = { name: "a.jpg", version: 1, kind: "image" };
  const ready: FolderMediaItem = { name: "b.mov", version: 2, kind: "video", light: "ready" };
  const pending: FolderMediaItem = { name: "c.mov", version: 3, kind: "video", light: "pending" };

  it("salta i video ancora in preparazione, se c'è altro", () => {
    expect(playableItems([image, ready, pending])).toEqual([image, ready]);
    expect(playableItems([pending])).toEqual([pending]);
  });

  it("chiede la copia leggera solo quando è pronta", () => {
    expect(folderMediaUrl(ready)).toBe("/api/screensaver/photo?name=b.mov&v=2&light=1");
    expect(folderMediaUrl(pending)).not.toContain("light");
    expect(folderMediaUrl(image)).not.toContain("light");
  });
});

async function list() {
  const { GET } = await import("@/app/api/screensaver/photos/route");
  const res = await GET(new Request("http://x/api/screensaver/photos"));
  return ((await res.json()) as { photos: FolderMediaItem[] }).photos;
}

describe.skipIf(!hasFfmpeg)("copie leggere", () => {
  it("prepara la copia, la serve a intervalli con ETag, non tocca l'originale e cancella le copie orfane", async () => {
    const source = path.join(root, "in", "clip.mov");
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=1920x1080:r=60:d=1", "-b:v", "20M", source]);
    const originalSize = statSync(source).size;
    writeFileSync(path.join(root, "in", "rotto.mov"), "non è un video");

    expect((await list()).map((p) => p.light)).toEqual(["pending", "pending"]);
    await vi.waitFor(
      async () => expect(Object.fromEntries((await list()).map((p) => [p.name, p.light]))).toEqual({ "clip.mov": "ready", "rotto.mov": "original" }),
      { timeout: 30_000, interval: 200 }
    );
    expect(statSync(source).size).toBe(originalSize);

    const clip = (await list()).find((p) => p.name === "clip.mov") as FolderMediaItem;
    const { GET } = await import("@/app/api/screensaver/photo/route");
    const res = await GET(new Request(`http://x${folderMediaUrl(clip)}`, { headers: { range: "bytes=0-99" } }));
    expect(res.status).toBe(206);
    expect(res.headers.get("content-type")).toBe("video/mp4");
    expect(res.headers.get("etag")).toMatch(/^".+"$/);
    expect((await res.arrayBuffer()).byteLength).toBe(100);

    const [file] = readdirSync(path.join(root, "light"));
    const size = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,width,height,r_frame_rate", "-of", "csv=p=0", path.join(root, "light", file)]).toString().trim();
    expect(size).toBe("h264,1280,720,30/1");

    rmSync(source);
    await list();
    expect(existsSync(path.join(root, "light", file))).toBe(false);
  }, 40_000);

  it("senza ffmpeg usa gli originali", async () => {
    writeFileSync(path.join(root, "in", "clip.mov"), "x");
    vi.stubEnv("PATH", "/nessuno");
    await list();
    await vi.waitFor(async () => expect((await list())[0].light).toBe("original"), { timeout: 5000 });
  });
});
