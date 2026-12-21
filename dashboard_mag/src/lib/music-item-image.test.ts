import { describe, expect, it } from "vitest";
import { getItemImageRef, musicImageCandidates } from "./music-item-image";

describe("immagini della pagina Musica (QR)", () => {
  it("immagine su internet: prima diretta, poi dal server", () => {
    const list = musicImageCandidates({ image: { path: "https://cdn.example.com/a.jpg", provider: "spotify", remotely_accessible: true } });
    expect(list[0]).toBe("https://cdn.example.com/a.jpg");
    expect(list.some((u) => u.includes("/api/music-assistant-image?") && u.includes("provider=spotify"))).toBe(true);
  });

  it("immagine locale con fornitore: passa dal server con percorso e fornitore", () => {
    const list = musicImageCandidates({ image: { path: "/musica/a b.jpg", provider: "filesystem_local", remotely_accessible: false } });
    expect(list.length).toBeGreaterThanOrEqual(1);
    const u = new URL(list[0], "http://x");
    expect(u.searchParams.get("path")).toBe("/musica/a b.jpg");
    expect(u.searchParams.get("provider")).toBe("filesystem_local");
  });

  it("brano senza immagine propria: usa quella dell'album e dei dati", () => {
    const fromAlbum = getItemImageRef({ name: "x", album: { image: { path: "https://c/a.jpg", provider: "p", remotely_accessible: true } } });
    expect(fromAlbum?.path).toBe("https://c/a.jpg");
    const fromMeta = getItemImageRef({
      metadata: { images: [{ type: "fanart", path: "f", provider: "p" }, { type: "thumb", path: "t", provider: "p" }] },
    });
    expect(fromMeta?.path).toBe("t");
  });

  it("elemento della coda: usa media_item", () => {
    const ref = getItemImageRef({ queue_item_id: "1", media_item: { image: { path: "https://c/q.jpg", provider: "p", remotely_accessible: true } } });
    expect(ref?.path).toBe("https://c/q.jpg");
  });

  it("senza immagine: nessun indirizzo", () => {
    expect(musicImageCandidates({ name: "x" })).toEqual([]);
    expect(musicImageCandidates(null)).toEqual([]);
  });
});
