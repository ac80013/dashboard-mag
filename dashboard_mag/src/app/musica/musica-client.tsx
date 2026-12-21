"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Ellipsis,
  Heart,
  HeartOff,
  ListEnd,
  ListMusic,
  ListStart,
  Loader2,
  Music2,
  Pause,
  Play,
  Plus,
  Radio,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Speaker,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { ThemeProvider } from "@/components/theme-provider";
import { useTranslation } from "@/hooks/use-translation";
import { withBasePath } from "@/lib/base-path";
import { musicImageCandidates } from "@/lib/music-item-image";
import { isGroupedUnder, leaderOf, parsePlayerGroups, type MaPlayerGroupInfo } from "@/lib/ma-grouping";
import { describeNowPlaying } from "@/lib/music-now-playing";
import { cn } from "@/lib/utils";

type Rec = Record<string, unknown>;
type Item = Rec & { uri?: string; name?: string; media_type?: string };

const QUEUE_KEY = "musica.queue";

function isRec(v: unknown): v is Rec {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

async function cmd(command: string, args: Rec = {}): Promise<unknown> {
  const res = await fetch(withBasePath("/api/musica/cmd"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command, args }),
  });
  const text = await res.text();
  let data: unknown = {};
  try {
    data = text.trim() ? JSON.parse(text) : {};
  } catch {
    data = {};
  }
  if (!res.ok) return { error: isRec(data) && typeof data.error === "string" ? data.error : `Errore ${res.status}` };
  return data;
}

function errorOf(data: unknown): string | null {
  return isRec(data) && typeof data.error === "string" && data.error ? data.error : null;
}

function asList(data: unknown): Rec[] {
  const list = Array.isArray(data) ? data : isRec(data) && Array.isArray(data.result) ? data.result : [];
  return list.filter(isRec);
}

function resultObject(data: unknown): Rec {
  if (isRec(data) && isRec(data.result)) return data.result;
  return isRec(data) ? data : {};
}

function listOf(obj: Rec, key: string): Item[] {
  const v = obj[key];
  return Array.isArray(v) ? (v.filter(isRec) as Item[]) : [];
}

function normalizeUri(uri: string): string {
  const u = uri.trim();
  const idx = u.indexOf("://");
  if (idx <= 0) return u;
  const scheme = u.slice(0, idx);
  const base = scheme.split("--")[0];
  return base && base !== scheme ? `${base}${u.slice(idx)}` : u;
}

function artistLine(item: Item): string {
  const a = item.artists;
  if (Array.isArray(a)) return a.map((x) => (isRec(x) && typeof x.name === "string" ? x.name : "")).filter(Boolean).slice(0, 2).join(", ");
  if (isRec(a) && typeof a.name === "string") return a.name;
  return typeof item.artist === "string" ? item.artist : "";
}

function imageSrcs(item: Rec | null | undefined): string[] {
  return musicImageCandidates(item ?? null);
}

async function groupWith(leader: string, member: string): Promise<string | null> {
  const first = errorOf(await cmd("players/cmd/set_members", { target_player: leader, player_ids_to_add: [member] }));
  if (!first) return null;
  return errorOf(await cmd("players/cmd/group", { player_id: member, target_player: leader }));
}

async function ungroup(leader: string, member: string): Promise<string | null> {
  const first = errorOf(await cmd("players/cmd/set_members", { target_player: leader, player_ids_to_remove: [member] }));
  if (!first) return null;
  return errorOf(await cmd("players/cmd/ungroup", { player_id: member }));
}

function Art({ srcs, className, round }: { srcs: string[]; className?: string; round?: boolean }) {
  const key = srcs.join("|");
  const [failed, setFailed] = useState(0);
  // Cambiando immagine si riparte dal primo indirizzo.
  useEffect(() => setFailed(0), [key]);
  const src = srcs[failed] ?? null;
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-white/15 to-white/5",
        round ? "rounded-full" : "rounded-2xl",
        className
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={src} src={src} alt="" className="h-full w-full object-cover" loading="lazy" onError={() => setFailed((n) => n + 1)} />
      ) : (
        <Music2 className="h-1/3 w-1/3 text-white/30" aria-hidden />
      )}
    </div>
  );
}

type PlayOption = "replace" | "next" | "add";
type Filter = "all" | "track" | "album" | "artist" | "playlist" | "radio";
type Shelves = { recent: Item[]; playlists: Item[]; radios: Item[]; albums: Item[]; artists: Item[]; tracks: Item[] };

export function MusicaClient({ enabled, allowed }: { enabled: boolean; allowed: boolean }) {
  const { t } = useTranslation();
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState("");
  const started = useRef(false);

  // Il QR porta con sé un gettone (?k=...) e l'altoparlante del tablet (?p=...): ci si collega da soli.
  useEffect(() => {
    if (allowed || !enabled || started.current) return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get("k");
    if (!token) return;
    started.current = true;
    const speaker = params.get("p");
    if (speaker) {
      try {
        window.localStorage.setItem(QUEUE_KEY, speaker);
      } catch {
        // ignore
      }
    }
    setLinking(true);
    void (async () => {
      try {
        const res = await fetch(withBasePath("/api/musica/login"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        if (res.ok) {
          window.location.replace(window.location.pathname);
          return;
        }
        setLinkError(res.status === 429 ? t("carica.rateLimited") : t("musica.invalid"));
      } catch {
        setLinkError(t("carica.error"));
      }
      setLinking(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed, enabled]);

  const card = "rounded-2xl bg-white/[0.06] p-4 text-sm text-white/80 ring-1 ring-white/10";
  return (
    <ThemeProvider>
      <main className="relative mx-auto min-h-screen w-full max-w-xl overflow-x-hidden bg-[#0E0D0E] px-4 pb-32 pt-[max(1.25rem,env(safe-area-inset-top))] text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.30),transparent_70%)]"
        />
        <div className="relative">
          <header className="mb-5 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/10">
              <Music2 className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h1 className="text-2xl font-bold leading-tight tracking-tight">{t("musica.title")}</h1>
              <p className="text-xs text-white/55">{t("musica.subtitle")}</p>
            </div>
          </header>
          {allowed ? (
            <Player />
          ) : !enabled ? (
            <p className={card}>{t("carica.disabled")}</p>
          ) : linking ? (
            <p className={card}>{t("carica.linking")}</p>
          ) : (
            <div className="space-y-3">
              {linkError ? <p className={cn(card, "text-red-300")}>{linkError}</p> : null}
              <p className={card}>{t("musica.scanQr")}</p>
            </div>
          )}
        </div>
      </main>
    </ThemeProvider>
  );
}

function Player() {
  const { t } = useTranslation();
  const [raw, setRaw] = useState<Rec[]>([]);
  const [groups, setGroups] = useState<Record<string, MaPlayerGroupInfo>>({});
  const [main, setMain] = useState<string | null>(null);
  const [queue, setQueue] = useState<Rec | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Item[] | null>(null);
  const [shelves, setShelves] = useState<Shelves>({ recent: [], playlists: [], radios: [], albums: [], artists: [], tracks: [] });
  const [volume, setVolume] = useState<number | null>(null);
  const volumeTouched = useRef(0);
  const [speakerVolumes, setSpeakerVolumes] = useState<Record<string, number>>({});
  const speakerTouched = useRef<Record<string, number>>({});
  const heroRef = useRef<HTMLElement | null>(null);
  const [heroVisible, setHeroVisible] = useState(true);
  const [sheet, setSheet] = useState<Item | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueItems, setQueueItems] = useState<Rec[]>([]);
  const [seekValue, setSeekValue] = useState<number | null>(null);
  const seekTouched = useRef(0);
  const [clearArmed, setClearArmed] = useState(false);

  const players = useMemo(
    () => raw.filter((p) => p.available !== false && p.enabled !== false && typeof p.player_id === "string"),
    [raw]
  );
  const target = main ? leaderOf(main, groups) : null;

  function showToast(message: string) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }

  const loadPlayers = useCallback(async () => {
    const data = await cmd("players/all");
    const err = errorOf(data);
    if (err) {
      setError(err);
      return;
    }
    setRaw(asList(data));
    setGroups(parsePlayerGroups(data));
  }, []);

  const loadQueue = useCallback(async () => {
    if (!target) return;
    const data = await cmd("player_queues/get", { queue_id: target });
    if (errorOf(data)) return;
    setQueue(resultObject(data));
  }, [target]);

  // Il mini player in basso compare solo quando il lettore grande è fuori dallo schermo.
  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setHeroVisible(entry.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    void loadPlayers();
    const id = setInterval(() => void loadPlayers(), 4000);
    return () => clearInterval(id);
  }, [loadPlayers]);

  // Altoparlante di partenza: quello del tablet (dal QR), altrimenti uno che sta suonando, altrimenti il primo.
  useEffect(() => {
    if (main || players.length === 0) return;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(QUEUE_KEY);
    } catch {
      // ignore
    }
    const ids = players.map((p) => p.player_id as string);
    const playing = players.find((p) => p.state === "playing")?.player_id as string | undefined;
    setMain(stored && ids.includes(stored) ? stored : (playing ?? ids[0] ?? null));
  }, [main, players]);

  useEffect(() => {
    if (!target) return;
    setQueue(null);
    setQueueItems([]);
    void loadQueue();
    const id = setInterval(() => void loadQueue(), 3000);
    return () => clearInterval(id);
  }, [target, loadQueue]);

  const currentIndex = typeof queue?.current_index === "number" ? queue.current_index : 0;
  const queueItemsCount = typeof queue?.items === "number" ? queue.items : 0;

  // Prossimi brani: si caricano da quello in riproduzione in poi, solo a coda aperta.
  const loadQueueItems = useCallback(async () => {
    if (!target) return;
    const data = await cmd("player_queues/items", { queue_id: target, limit: 60, offset: Math.max(0, currentIndex) });
    if (errorOf(data)) return;
    setQueueItems(asList(data));
  }, [target, currentIndex]);

  useEffect(() => {
    if (!queueOpen || !target) return;
    void loadQueueItems();
    const id = setInterval(() => void loadQueueItems(), 5000);
    return () => clearInterval(id);
  }, [queueOpen, target, loadQueueItems]);

  // Volume dell'altoparlante o del gruppo (non mentre si muove il cursore).
  useEffect(() => {
    if (!target || Date.now() - volumeTouched.current < 3000) return;
    const p = raw.find((x) => x.player_id === target);
    if (!p) return;
    const v = typeof p.group_volume === "number" ? p.group_volume : typeof p.volume_level === "number" ? p.volume_level : null;
    setVolume(v == null ? null : Math.round(v));
  }, [raw, target]);

  // Volume di ogni altoparlante (non mentre si muove il suo cursore).
  useEffect(() => {
    setSpeakerVolumes((prev) => {
      const next = { ...prev };
      for (const p of raw) {
        const id = typeof p.player_id === "string" ? p.player_id : "";
        if (!id || Date.now() - (speakerTouched.current[id] ?? 0) < 3000) continue;
        if (typeof p.volume_level === "number") next[id] = Math.round(p.volume_level);
      }
      return next;
    });
  }, [raw]);

  // Cosa si può scegliere: recenti, playlist, radio e i preferiti. Quello che non c'è o dà errore non compare.
  useEffect(() => {
    void (async () => {
      const list = async (command: string, args: Rec): Promise<Item[]> => {
        const data = await cmd(command, args);
        return errorOf(data) ? [] : (asList(data) as Item[]);
      };
      const [recent, playlists, radios, albums, artists, tracks] = await Promise.all([
        list("music/recently_played_items", { limit: 12 }),
        list("music/playlists/library_items", { limit: 30 }),
        list("music/radios/library_items", { limit: 30 }),
        list("music/albums/library_items", { favorite: true, limit: 30 }),
        list("music/artists/library_items", { favorite: true, limit: 30 }),
        list("music/tracks/library_items", { favorite: true, limit: 30 }),
      ]);
      setShelves({ recent, playlists, radios, albums, artists, tracks });
    })();
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    const id = setTimeout(() => {
      void (async () => {
        let data = await cmd("music/search", { search_query: q, limit: 12 });
        if (errorOf(data)) data = await cmd("music/search", { query: q, limit: 12 });
        const err = errorOf(data);
        if (err) {
          setError(err);
          setResults([]);
        } else {
          const obj = resultObject(data);
          const tag = (items: Item[], type: string) => items.map((i) => ({ ...i, media_type: i.media_type ?? type }));
          setResults([
            ...tag(listOf(obj, "tracks"), "track"),
            ...tag(listOf(obj, "albums"), "album"),
            ...tag(listOf(obj, "playlists"), "playlist"),
            ...tag(listOf(obj, "artists"), "artist"),
            ...tag(listOf(obj, "radio"), "radio"),
          ]);
        }
        setSearching(false);
      })();
    }, 400);
    return () => clearTimeout(id);
  }, [query]);

  async function play(item: Item, option: PlayOption = "replace", radioMode = false) {
    const uri = typeof item.uri === "string" ? item.uri.trim() : "";
    if (!uri || !target) return;
    setBusy(uri);
    setError(null);
    const norm = normalizeUri(uri);
    const extra: Rec = radioMode ? { radio_mode: true } : {};
    const uris = norm !== uri ? [uri, norm] : [uri];
    const attempts: Rec[] =
      option === "replace" && !radioMode
        ? [
            { queue_id: target, media: uri },
            { queue_id: target, media: [uri] },
            ...(norm !== uri ? [{ queue_id: target, media: norm }, { queue_id: target, media: [norm] }] : []),
            { queue_id: target, media: uri, option: "replace" },
          ]
        : uris.flatMap((u) => [
            { queue_id: target, media: u, option, ...extra },
            { queue_id: target, media: [u], option, ...extra },
          ]);
    let err: string | null = "";
    for (const args of attempts) {
      err = errorOf(await cmd("player_queues/play_media", args));
      if (!err) break;
    }
    if (err) setError(err);
    else if (radioMode) showToast(t("musica.radioStarted"));
    else if (option === "add") showToast(t("musica.added"));
    else if (option === "next") showToast(t("musica.nextUp"));
    setBusy(null);
    void loadPlayers();
    void loadQueue();
    if (queueOpen) void loadQueueItems();
  }

  async function control(action: "previous" | "play" | "pause" | "next") {
    if (!target) return;
    const err = errorOf(await cmd(`player_queues/${action}`, { queue_id: target }));
    if (err) setError(err);
    void loadPlayers();
    void loadQueue();
  }

  async function queueCmd(command: string, args: Rec) {
    if (!target) return;
    const err = errorOf(await cmd(command, { queue_id: target, ...args }));
    if (err) setError(err);
    void loadQueue();
    if (queueOpen) void loadQueueItems();
  }

  async function setFavorite(item: Item, on: boolean) {
    const uri = typeof item.uri === "string" ? item.uri.trim() : "";
    if (!uri) return;
    const args: Rec = on
      ? { item: uri }
      : { media_type: item.media_type, library_item_id: item.item_id };
    const err = errorOf(await cmd(on ? "music/favorites/add_item" : "music/favorites/remove_item", args));
    if (err) {
      setError(err);
      return;
    }
    showToast(on ? t("musica.favAdded") : t("musica.favRemoved"));
    if (!on) {
      const drop = (list: Item[]) => list.filter((x) => x.uri !== uri);
      setShelves((prev) => ({ ...prev, albums: drop(prev.albums), artists: drop(prev.artists), tracks: drop(prev.tracks) }));
    }
  }

  async function clearQueue() {
    if (!clearArmed) {
      setClearArmed(true);
      setTimeout(() => setClearArmed(false), 4000);
      return;
    }
    setClearArmed(false);
    await queueCmd("player_queues/clear", {});
    setQueueItems([]);
    showToast(t("musica.queueCleared"));
  }

  async function toggleGroup(playerId: string, grouped: boolean) {
    if (!target || playerId === target) return;
    setBusy(playerId);
    setError(null);
    const err = grouped ? await ungroup(target, playerId) : await groupWith(target, playerId);
    if (err) setError(err);
    await loadPlayers();
    setBusy(null);
  }

  async function groupAll(together: boolean) {
    if (!target) return;
    setBusy("all");
    setError(null);
    for (const p of players) {
      const id = p.player_id as string;
      if (id === target) continue;
      const grouped = isGroupedUnder(id, target, groups);
      if (together === grouped) continue;
      const err = together ? await groupWith(target, id) : await ungroup(target, id);
      if (err) {
        setError(err);
        break;
      }
    }
    await loadPlayers();
    setBusy(null);
  }

  async function sendVolume(level: number) {
    if (!target) return;
    const isGroup = (groups[target]?.groupChilds.length ?? 0) > 0;
    const err = errorOf(
      await cmd(isGroup ? "players/cmd/group_volume" : "players/cmd/volume_set", { player_id: target, volume_level: level })
    );
    if (err) setError(err);
  }

  async function sendSpeakerVolume(id: string, level: number) {
    const err = errorOf(await cmd("players/cmd/volume_set", { player_id: id, volume_level: level }));
    if (err) setError(err);
  }

  async function toggleMute() {
    if (!target) return;
    const muted = raw.find((p) => p.player_id === target)?.volume_muted === true;
    const err = errorOf(await cmd("players/cmd/volume_mute", { player_id: target, muted: !muted }));
    if (err) setError(err);
    void loadPlayers();
  }

  const state = typeof queue?.state === "string" ? queue.state : "idle";
  const playingNow = state === "playing";
  const current = isRec(queue?.current_item) ? (queue?.current_item as Rec) : null;
  const now = describeNowPlaying(current as never);
  const art = imageSrcs(current);
  const elapsed = typeof queue?.elapsed_time === "number" ? queue.elapsed_time : 0;
  const duration = typeof current?.duration === "number" ? current.duration : 0;
  const shown = seekValue ?? elapsed;
  const progress = duration > 0 ? Math.min(100, Math.max(0, (shown / duration) * 100)) : 0;
  const shuffleOn = queue?.shuffle_enabled === true;
  const repeatMode = typeof queue?.repeat_mode === "string" ? queue.repeat_mode.toLowerCase() : "off";
  const targetPlayer = raw.find((p) => p.player_id === target);
  const targetName = String(targetPlayer?.display_name ?? targetPlayer?.name ?? "");
  const targetMuted = targetPlayer?.volume_muted === true;
  const groupCount = target ? (groups[target]?.groupChilds.length ?? 0) : 0;
  const othersCount = Math.max(0, players.length - 1);

  async function sendSeek(position: number) {
    seekTouched.current = Date.now();
    await queueCmd("player_queues/seek", { position: Math.round(position) });
    setSeekValue(null);
  }

  function nextRepeat(): "off" | "all" | "one" {
    return repeatMode === "off" ? "all" : repeatMode === "all" ? "one" : "off";
  }

  const filterTypes: { id: Filter; label: string }[] = [
    { id: "all", label: t("musica.filterAll") },
    { id: "track", label: t("musica.filterTracks") },
    { id: "album", label: t("musica.filterAlbums") },
    { id: "artist", label: t("musica.filterArtists") },
    { id: "playlist", label: t("musica.filterPlaylists") },
    { id: "radio", label: t("musica.filterRadios") },
  ];
  const visibleResults = results ? results.filter((i) => filter === "all" || i.media_type === filter) : null;

  function renderRow(item: Item, key: string) {
    const uri = typeof item.uri === "string" ? item.uri : "";
    const sub = [typeLabel(item.media_type, t), artistLine(item)].filter(Boolean).join(" · ");
    return (
      <li key={key} className="flex items-center gap-1">
        <button
          type="button"
          disabled={!uri || !target || busy === uri}
          onClick={() => void play(item)}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-2 text-left transition active:scale-[0.99] active:bg-white/10 disabled:opacity-60"
        >
          <Art srcs={imageSrcs(item)} round={item.media_type === "artist"} className="h-14 w-14" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold">{String(item.name ?? "")}</span>
            <span className="block truncate text-xs text-white/55">{sub}</span>
          </span>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10">
            {busy === uri ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Play className="h-4 w-4 translate-x-[1px]" aria-hidden />}
          </span>
        </button>
        <button
          type="button"
          disabled={!uri || !target}
          onClick={() => setSheet(item)}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/70 active:bg-white/10 disabled:opacity-40"
          aria-label={t("musica.moreActions")}
        >
          <Ellipsis className="h-5 w-5" aria-hidden />
        </button>
      </li>
    );
  }

  function renderShelf(title: string, items: Item[], prefix: string, fallbackType?: string) {
    if (items.length === 0) return null;
    return (
      <section className="mt-6" key={prefix}>
        <h3 className="mb-3 text-lg font-bold tracking-tight">{title}</h3>
        <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {items.map((raw0, i) => {
            const item = fallbackType ? { ...raw0, media_type: raw0.media_type ?? fallbackType } : raw0;
            const uri = typeof item.uri === "string" ? item.uri : "";
            return (
              <li key={`${prefix}-${uri || i}-${i}`} className="relative w-32 shrink-0 snap-start">
                <button
                  type="button"
                  disabled={!uri || !target || busy === uri}
                  onClick={() => void play(item)}
                  className="group block w-full text-left transition active:scale-95 disabled:opacity-60"
                >
                  <span className="relative block">
                    <Art srcs={imageSrcs(item)} round={item.media_type === "artist"} className="aspect-square w-32 shadow-lg shadow-black/40" />
                    <span className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#111827] shadow-md">
                      {busy === uri ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Play className="h-4 w-4 translate-x-[1px]" aria-hidden />}
                    </span>
                  </span>
                  <span className="mt-2 line-clamp-2 block text-[13px] font-semibold leading-snug">{String(item.name ?? "")}</span>
                  {artistLine(item) ? <span className="block truncate text-xs text-white/50">{artistLine(item)}</span> : null}
                </button>
                <button
                  type="button"
                  disabled={!uri || !target}
                  onClick={() => setSheet(item)}
                  className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur active:scale-90 disabled:opacity-40"
                  aria-label={t("musica.moreActions")}
                >
                  <Ellipsis className="h-4 w-4" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    );
  }

  const controlBtn = "flex h-12 w-12 items-center justify-center rounded-full text-white/90 transition active:scale-90 active:bg-white/10";
  const toggleBtn = (on: boolean) =>
    cn(
      "flex h-10 w-10 items-center justify-center rounded-full transition active:scale-90",
      on ? "bg-white text-[#0E0D0E]" : "bg-white/10 text-white/80"
    );
  const sheetKind = typeof sheet?.media_type === "string" ? sheet.media_type : "";
  const sheetCanQueue = sheetKind !== "radio";
  const sheetIsFav = sheet?.favorite === true;
  const sheetCanUnfav = sheetIsFav && sheet?.item_id != null && typeof sheet?.media_type === "string";
  const sheetCanRadio = sheetKind === "track" || sheetKind === "artist" || sheetKind === "album";

  return (
    <div>
      <style>{`@keyframes mag-eq{0%,100%{height:4px}50%{height:16px}}.mag-eq{animation:mag-eq .9s ease-in-out infinite}`}</style>

      {error ? (
        <p className="mb-4 rounded-2xl bg-red-500/15 p-3 text-sm text-red-200 ring-1 ring-red-400/30" role="alert">
          {error}
        </p>
      ) : null}

      {/* Ora in riproduzione */}
      <section ref={heroRef} className="relative overflow-hidden rounded-[28px] bg-white/[0.06] p-5 ring-1 ring-white/10">
        {art[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={art[0]} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full scale-150 object-cover opacity-30 blur-3xl" />
        ) : null}
        <div className="relative">
          <p className="mb-3 flex items-center justify-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-white/60">
            <Speaker className="h-3.5 w-3.5" aria-hidden />
            <span className="truncate">{targetName || "—"}{groupCount > 0 ? ` +${groupCount}` : ""}</span>
          </p>
          <Art srcs={art} className="mx-auto aspect-square w-full max-w-[13.5rem] rounded-3xl shadow-2xl shadow-black/50" />
          <div className="mt-5 text-center">
            <p className="truncate text-xl font-bold tracking-tight">{now.title || t("musica.nothing")}</p>
            <p className="mt-0.5 truncate text-sm text-white/60">{now.artist || "\u00a0"}</p>
          </div>
          <div className="mt-4">
            <div className="relative h-5">
              <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full bg-white transition-[width] duration-1000 ease-linear" style={{ width: `${progress}%` }} />
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(1, Math.round(duration))}
                value={Math.round(shown)}
                disabled={duration <= 0}
                onChange={(e) => {
                  seekTouched.current = Date.now();
                  setSeekValue(Number(e.target.value));
                }}
                onPointerUp={() => seekValue != null && void sendSeek(seekValue)}
                onKeyUp={() => seekValue != null && void sendSeek(seekValue)}
                className="absolute inset-0 h-5 w-full cursor-pointer opacity-0 disabled:cursor-default"
                aria-label={t("musica.nothing")}
              />
            </div>
            <div className="mt-1 flex justify-between text-[11px] tabular-nums text-white/45">
              <span>{duration > 0 ? fmtTime(shown) : ""}</span>
              <span>{duration > 0 ? fmtTime(duration) : ""}</span>
            </div>
          </div>
          <div className="mt-1 flex items-center justify-center gap-5">
            <button type="button" onClick={() => void control("previous")} className={controlBtn} aria-label={t("musica.previous")}>
              <SkipBack className="h-6 w-6 fill-current" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => void control(playingNow ? "pause" : "play")}
              className="flex h-[68px] w-[68px] items-center justify-center rounded-full bg-white text-[#0E0D0E] shadow-lg shadow-black/40 transition active:scale-90"
              aria-label={playingNow ? t("musica.pause") : t("musica.play")}
            >
              {playingNow ? <Pause className="h-8 w-8 fill-current" aria-hidden /> : <Play className="h-8 w-8 translate-x-[2px] fill-current" aria-hidden />}
            </button>
            <button type="button" onClick={() => void control("next")} className={controlBtn} aria-label={t("musica.next")}>
              <SkipForward className="h-6 w-6 fill-current" aria-hidden />
            </button>
          </div>
          <div className="mt-3 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void queueCmd("player_queues/shuffle", { shuffle_enabled: !shuffleOn })}
              className={toggleBtn(shuffleOn)}
              aria-pressed={shuffleOn}
              aria-label={t("musica.shuffle")}
            >
              <Shuffle className="h-[18px] w-[18px]" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => void queueCmd("player_queues/repeat", { repeat_mode: nextRepeat() })}
              className={toggleBtn(repeatMode !== "off")}
              aria-pressed={repeatMode !== "off"}
              aria-label={t("musica.repeat")}
            >
              {repeatMode === "one" ? <Repeat1 className="h-[18px] w-[18px]" aria-hidden /> : <Repeat className="h-[18px] w-[18px]" aria-hidden />}
            </button>
            <button
              type="button"
              onClick={() => void toggleMute()}
              className={toggleBtn(targetMuted)}
              aria-pressed={targetMuted}
              aria-label={targetMuted ? t("musica.unmute") : t("musica.mute")}
            >
              {targetMuted ? <VolumeX className="h-[18px] w-[18px]" aria-hidden /> : <Volume2 className="h-[18px] w-[18px]" aria-hidden />}
            </button>
            <button
              type="button"
              onClick={() => setQueueOpen((v) => !v)}
              className={toggleBtn(queueOpen)}
              aria-pressed={queueOpen}
              aria-label={t("musica.queue")}
            >
              <ListMusic className="h-[18px] w-[18px]" aria-hidden />
            </button>
          </div>
          <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.12em] text-white/50">
            {groupCount > 0 ? t("musica.volumeGroup") : t("musica.volume")}
          </p>
          <div className="mt-1 flex items-center gap-3">
            <Volume2 className="h-4 w-4 shrink-0 text-white/60" aria-hidden />
            <input
              type="range"
              min={0}
              max={100}
              value={volume ?? 0}
              disabled={volume == null && !target}
              onChange={(e) => {
                volumeTouched.current = Date.now();
                setVolume(Number(e.target.value));
              }}
              onPointerUp={() => volume != null && void sendVolume(volume)}
              onKeyUp={() => volume != null && void sendVolume(volume)}
              className="h-1.5 w-full accent-white"
              aria-label={t("musica.volume")}
            />
            <span className="w-8 shrink-0 text-right text-xs tabular-nums text-white/60">{volume ?? "–"}</span>
          </div>
        </div>
      </section>

      {/* Coda */}
      {queueOpen ? (
        <section className="mt-6">
          <h2 className="mb-2 text-lg font-bold tracking-tight">
            {t("musica.queueTitle")}
            {queueItemsCount > 0 ? <span className="ml-2 text-sm font-medium text-white/45">{queueItemsCount}</span> : null}
          </h2>
          {queueItems.length > 0 ? (
            <button
              type="button"
              onClick={() => void clearQueue()}
              className={cn(
                "mb-2 flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-95",
                clearArmed ? "bg-red-500 text-white" : "bg-white/10 text-white/80"
              )}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              {clearArmed ? t("musica.clearConfirm") : t("musica.clearQueue")}
            </button>
          ) : null}
          {queueItems.length === 0 ? (
            <p className="rounded-2xl bg-white/[0.06] p-4 text-sm text-white/60">{t("musica.queueEmpty")}</p>
          ) : (
            <ul className="space-y-0.5">
              {queueItems.map((qi, i) => {
                const id = typeof qi.queue_item_id === "string" ? qi.queue_item_id : "";
                const media = isRec(qi.media_item) ? qi.media_item : null;
                const name = String(qi.name ?? media?.name ?? "");
                const artist = artistLine((media ?? qi) as Item);
                const index = Math.max(0, currentIndex) + i;
                const isNow = index === currentIndex;
                return (
                  <li key={`${id || i}-${index}`} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void queueCmd("player_queues/play_index", { index })}
                      className={cn(
                        "flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-2 text-left transition active:bg-white/10",
                        isNow && "bg-white/[0.08]"
                      )}
                    >
                      <Art srcs={imageSrcs(qi)} className="h-12 w-12" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{name}</span>
                        <span className="block truncate text-xs text-white/55">{isNow ? t("musica.queueNow") : artist}</span>
                      </span>
                    </button>
                    {!isNow && id ? (
                      <button
                        type="button"
                        onClick={() => void queueCmd("player_queues/delete_item", { item_id_or_index: id })}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/60 active:bg-white/10"
                        aria-label={t("musica.removeFromQueue")}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {/* Altoparlanti */}
      <section className="mt-6">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-lg font-bold tracking-tight">{t("musica.speakers")}</h2>
          {othersCount > 0 && target ? (
            <button
              type="button"
              disabled={busy === "all"}
              onClick={() => void groupAll(groupCount < othersCount)}
              className="mb-0.5 flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold transition active:scale-95 disabled:opacity-50"
            >
              {busy === "all" ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Users className="h-3.5 w-3.5" aria-hidden />}
              {groupCount < othersCount ? t("musica.allTogether") : t("musica.separate")}
            </button>
          ) : null}
        </div>
        <p className="mb-3 mt-0.5 text-xs text-white/50">{t("musica.speakersHint")}</p>
        {players.length === 0 ? (
          <p className="rounded-2xl bg-white/[0.06] p-4 text-sm text-white/60">{t("musica.noSpeakers")}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3">
            {players.map((p) => {
              const id = p.player_id as string;
              const isMain = id === main;
              const isTarget = id === target;
              const grouped = !!target && isGroupedUnder(id, target, groups);
              const name = String(p.display_name ?? p.name ?? id);
              const playing = p.state === "playing";
              const status = isMain ? t("musica.controlling") : grouped ? t("musica.grouped") : playing ? t("musica.playing") : "\u00a0";
              return (
                <li
                  key={id}
                  className={cn(
                    "rounded-2xl p-3 ring-1 transition",
                    isMain ? "bg-white text-[#111827] ring-white" : grouped ? "bg-emerald-500/15 ring-emerald-400/40" : "bg-white/[0.06] ring-white/10"
                  )}
                >
                  <button type="button" onClick={() => setMain(id)} className="block w-full text-left">
                    <span className="flex items-center justify-between">
                      <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", isMain ? "bg-[#111827] text-white" : "bg-white/10")}>
                        <Speaker className="h-[18px] w-[18px]" aria-hidden />
                      </span>
                      {playing ? (
                        <span className="flex h-4 items-end gap-[2px]" aria-hidden>
                          {[0, 1, 2].map((i) => (
                            <span
                              key={i}
                              className={cn("mag-eq w-[3px] rounded-full", isMain ? "bg-emerald-600" : "bg-emerald-400")}
                              style={{ animationDelay: `${i * 0.18}s` }}
                            />
                          ))}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-2 block truncate text-sm font-semibold">{name}</span>
                    <span className={cn("block truncate text-xs", isMain ? "text-[#111827]/60" : "text-white/50")}>{status}</span>
                  </button>
                  <div className="mt-2 flex items-center gap-2">
                    <Volume2 className={cn("h-3.5 w-3.5 shrink-0", isMain ? "text-[#111827]/60" : "text-white/50")} aria-hidden />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={speakerVolumes[id] ?? 0}
                      disabled={speakerVolumes[id] == null}
                      onChange={(e) => {
                        speakerTouched.current[id] = Date.now();
                        setSpeakerVolumes((prev) => ({ ...prev, [id]: Number(e.target.value) }));
                      }}
                      onPointerUp={() => speakerVolumes[id] != null && void sendSpeakerVolume(id, speakerVolumes[id])}
                      onKeyUp={() => speakerVolumes[id] != null && void sendSpeakerVolume(id, speakerVolumes[id])}
                      className={cn("h-1.5 w-full", isMain ? "accent-[#111827]" : "accent-white")}
                      aria-label={`${t("musica.volume")} ${name}`}
                    />
                    <span className={cn("w-6 shrink-0 text-right text-[11px] tabular-nums", isMain ? "text-[#111827]/60" : "text-white/50")}>
                      {speakerVolumes[id] ?? "–"}
                    </span>
                  </div>
                  {target && !isTarget ? (
                    <button
                      type="button"
                      disabled={busy === id}
                      onClick={() => void toggleGroup(id, grouped)}
                      className={cn(
                        "mt-2 flex w-full items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold transition active:scale-95 disabled:opacity-50",
                        grouped ? "bg-emerald-500 text-white" : isMain ? "bg-[#111827]/10 text-[#111827]" : "bg-white/10 text-white"
                      )}
                    >
                      {busy === id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                      ) : grouped ? (
                        <Check className="h-3.5 w-3.5" aria-hidden />
                      ) : (
                        <Plus className="h-3.5 w-3.5" aria-hidden />
                      )}
                      {grouped ? t("musica.together") : t("musica.addTogether")}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Cerca */}
      <section className="mt-6">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-white/50" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("musica.search")}
            className="w-full rounded-full bg-white/10 py-3.5 pl-11 pr-4 text-base text-white outline-none ring-1 ring-white/10 placeholder:text-white/40 focus:ring-2 focus:ring-white/40 [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-white/60"
              aria-label="Cancella"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
        </label>
        {results ? (
          <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {filterTypes.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-95",
                  filter === f.id ? "bg-white text-[#0E0D0E]" : "bg-white/10 text-white/80"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        ) : null}
        {searching ? <Loader2 className="mx-auto mt-4 h-5 w-5 animate-spin text-white/50" aria-hidden /> : null}
        {visibleResults ? (
          visibleResults.length === 0 && !searching ? (
            <p className="mt-4 text-center text-sm text-white/50">{t("musica.noResults")}</p>
          ) : (
            <ul className="mt-3 space-y-0.5">{visibleResults.map((item, i) => renderRow(item, `${item.uri ?? i}-${i}`))}</ul>
          )
        ) : null}
      </section>

      {!results ? (
        <>
          {renderShelf(t("musica.recent"), shelves.recent, "r")}
          {renderShelf(t("musica.playlists"), shelves.playlists, "p", "playlist")}
          {renderShelf(t("musica.radios"), shelves.radios, "ra", "radio")}
          {renderShelf(t("musica.favAlbums"), shelves.albums, "al", "album")}
          {renderShelf(t("musica.favArtists"), shelves.artists, "ar", "artist")}
          {renderShelf(t("musica.favTracks"), shelves.tracks, "tr", "track")}
        </>
      ) : null}

      {/* Messaggio breve (aggiunto alla coda, ecc.) */}
      {toast ? (
        <div
          className="pointer-events-none fixed inset-x-0 bottom-24 z-30 mx-auto flex max-w-xl justify-center px-4"
          role="status"
          aria-live="polite"
        >
          <span className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#0E0D0E] shadow-xl shadow-black/50">{toast}</span>
        </div>
      ) : null}

      {/* Azioni su un elemento: ora, dopo, coda, radio */}
      {sheet ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60" onClick={() => setSheet(null)} role="presentation">
          <div
            className="w-full max-w-xl rounded-t-3xl bg-[#1b1a21] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] ring-1 ring-white/10"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={String(sheet.name ?? "")}
          >
            <div className="mb-3 flex items-center gap-3">
              <Art srcs={imageSrcs(sheet)} round={sheet.media_type === "artist"} className="h-14 w-14" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-bold">{String(sheet.name ?? "")}</p>
                <p className="truncate text-xs text-white/55">
                  {[typeLabel(sheet.media_type, t), artistLine(sheet)].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>
            {(
              [
                { id: "now", icon: Play, label: t("musica.playNow"), show: true, run: () => play(sheet, "replace") },
                { id: "next", icon: ListStart, label: t("musica.playNext"), show: sheetCanQueue, run: () => play(sheet, "next") },
                { id: "add", icon: ListEnd, label: t("musica.addQueue"), show: sheetCanQueue, run: () => play(sheet, "add") },
                { id: "radio", icon: Radio, label: t("musica.startRadio"), show: sheetCanRadio, run: () => play(sheet, "replace", true) },
                { id: "fav", icon: Heart, label: t("musica.addFav"), show: !sheetIsFav, run: () => setFavorite(sheet, true) },
                { id: "unfav", icon: HeartOff, label: t("musica.removeFav"), show: sheetCanUnfav, run: () => setFavorite(sheet, false) },
              ] as const
            )
              .filter((a) => a.show)
              .map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    const item = sheet;
                    setSheet(null);
                    if (item) void a.run();
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-left text-[15px] font-semibold transition active:bg-white/10"
                >
                  <a.icon className="h-5 w-5 text-white/80" aria-hidden />
                  {a.label}
                </button>
              ))}
            <button
              type="button"
              onClick={() => setSheet(null)}
              className="mt-1 w-full rounded-2xl bg-white/10 py-3 text-sm font-semibold text-white/80 transition active:scale-[0.99]"
            >
              {t("musica.cancel")}
            </button>
          </div>
        </div>
      ) : null}

      {/* Mini player: compare quando il lettore grande esce dallo schermo */}
      <div
        className={cn(
          "fixed inset-x-3 bottom-3 z-10 mx-auto max-w-xl transition-all duration-300",
          heroVisible ? "pointer-events-none translate-y-24 opacity-0" : "translate-y-0 opacity-100"
        )}
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="flex items-center gap-3 rounded-2xl bg-[#1b1a21]/95 p-2 pr-3 shadow-2xl shadow-black/60 ring-1 ring-white/10 backdrop-blur">
          <Art srcs={art} className="h-12 w-12" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{now.title || t("musica.nothing")}</p>
            <p className="truncate text-xs text-white/55">{now.artist || targetName}</p>
          </div>
          <button type="button" onClick={() => void control("previous")} className="flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10" aria-label={t("musica.previous")}>
            <SkipBack className="h-5 w-5 fill-current" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => void control(playingNow ? "pause" : "play")}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#0E0D0E] active:scale-90"
            aria-label={playingNow ? t("musica.pause") : t("musica.play")}
          >
            {playingNow ? <Pause className="h-5 w-5 fill-current" aria-hidden /> : <Play className="h-5 w-5 translate-x-[1px] fill-current" aria-hidden />}
          </button>
          <button type="button" onClick={() => void control("next")} className="flex h-10 w-10 items-center justify-center rounded-full active:bg-white/10" aria-label={t("musica.next")}>
            <SkipForward className="h-5 w-5 fill-current" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function typeLabel(type: unknown, t: (k: string) => string): string {
  switch (type) {
    case "track":
      return t("musica.track");
    case "album":
      return t("musica.album");
    case "playlist":
      return t("musica.playlist");
    case "artist":
      return t("musica.artist");
    case "radio":
      return t("musica.radio");
    default:
      return "";
  }
}
