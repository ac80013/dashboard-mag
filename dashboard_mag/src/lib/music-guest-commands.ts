/**
 * Comandi di Music Assistant che il telefono collegato dal QR può dare (/api/musica/cmd).
 * Solo musica: cercare e sfogliare (preferiti, radio, playlist), avviare, aggiungere alla coda, vedere la coda e
 * togliere un brano o svuotarla, casuale/ripeti, spostarsi nel brano, volume e muto, preferiti (aggiungere e togliere),
 * scelta e raggruppamento degli altoparlanti. Niente configurazione.
 */
export const MUSIC_GUEST_COMMANDS = [
  "players/all",
  "player_queues/all",
  "player_queues/get",
  "music/search",
  "music/playlists/library_items",
  "music/recently_played_items",
  "music/radios/library_items",
  "music/albums/library_items",
  "music/artists/library_items",
  "music/tracks/library_items",
  "music/favorites/add_item",
  "music/favorites/remove_item",
  "player_queues/play_media",
  "player_queues/play",
  "player_queues/pause",
  "player_queues/next",
  "player_queues/previous",
  "player_queues/items",
  "player_queues/delete_item",
  "player_queues/clear",
  "player_queues/play_index",
  "player_queues/shuffle",
  "player_queues/repeat",
  "player_queues/seek",
  "players/cmd/volume_set",
  "players/cmd/volume_mute",
  "players/cmd/group_volume",
  "players/cmd/set_members",
  "players/cmd/group",
  "players/cmd/ungroup",
] as const;

const SET: ReadonlySet<string> = new Set(MUSIC_GUEST_COMMANDS);

export function isMusicGuestCommand(command: unknown): command is (typeof MUSIC_GUEST_COMMANDS)[number] {
  return typeof command === "string" && SET.has(command);
}

function ids(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.filter((x): x is string => typeof x === "string");
  return [];
}

/** Altoparlanti che un comando nomina (coda, altoparlante, capogruppo, membri da aggiungere o togliere). */
export function speakerIdsInArgs(args: Record<string, unknown>): string[] {
  return [
    ...ids(args.queue_id),
    ...ids(args.player_id),
    ...ids(args.target_player),
    ...ids(args.player_ids_to_add),
    ...ids(args.player_ids_to_remove),
  ];
}

/** Solo gli altoparlanti ammessi (lista vuota = tutti). */
export function speakersAllowed(args: Record<string, unknown>, allowed: string[]): boolean {
  if (allowed.length === 0) return true;
  return speakerIdsInArgs(args).every((id) => allowed.includes(id));
}

/** Dall'elenco di altoparlanti o di code tolte quelle non ammesse. */
export function filterSpeakerList(data: unknown, allowed: string[]): unknown {
  if (allowed.length === 0) return data;
  const keep = (item: unknown) => {
    if (typeof item !== "object" || item === null) return false;
    const r = item as Record<string, unknown>;
    const id = typeof r.player_id === "string" ? r.player_id : typeof r.queue_id === "string" ? r.queue_id : "";
    return allowed.includes(id);
  };
  if (Array.isArray(data)) return data.filter(keep);
  if (typeof data === "object" && data !== null && Array.isArray((data as { result?: unknown }).result)) {
    return { ...(data as object), result: (data as { result: unknown[] }).result.filter(keep) };
  }
  return data;
}
