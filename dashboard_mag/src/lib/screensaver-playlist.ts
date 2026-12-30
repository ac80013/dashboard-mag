/** Un file della cartella del salvaschermo, come lo elenca il server. */
export type FolderMediaItem = {
  name: string;
  version: number;
  kind: "image" | "video";
  /** Solo per i video: copia leggera pronta, in preparazione, oppure si usa l'originale. */
  light?: "ready" | "pending" | "original";
};

/**
 * File da mostrare: finché una copia leggera è in preparazione il video originale (pesante) si salta,
 * a meno che non ci sia nient'altro da mostrare.
 */
export function playableItems(items: FolderMediaItem[]): FolderMediaItem[] {
  const playable = items.filter((p) => p.light !== "pending");
  return playable.length > 0 ? playable : items;
}

export function folderMediaUrl(item: FolderMediaItem): string {
  const base = `/api/screensaver/photo?name=${encodeURIComponent(item.name)}&v=${item.version}`;
  return item.kind === "video" && item.light === "ready" ? `${base}&light=1` : base;
}
