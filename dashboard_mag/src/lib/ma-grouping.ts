import { callMusicAssistant } from "@/lib/music-assistant";

export type MaPlayerGroupInfo = {
  playerId: string;
  name: string;
  available: boolean;
  /** Leader player id when this player plays along in a group. */
  syncedTo: string | null;
  /** Player ids grouped under this player (it is the leader). */
  groupChilds: string[];
  /** Ids MA says this player can be grouped with. Empty or missing means unknown. */
  canGroupWith: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === "string" && x.length > 0) : [];
}

/** Parse the `players/all` answer into group info keyed by player id. */
export function parsePlayerGroups(data: unknown): Record<string, MaPlayerGroupInfo> {
  let list: unknown[] = [];
  if (Array.isArray(data)) list = data;
  else if (isRecord(data) && !data.error && Array.isArray(data.result)) list = data.result;
  const out: Record<string, MaPlayerGroupInfo> = {};
  for (const item of list) {
    if (!isRecord(item)) continue;
    const id = typeof item.player_id === "string" ? item.player_id : typeof item.queue_id === "string" ? item.queue_id : "";
    if (!id) continue;
    const syncedTo = typeof item.synced_to === "string" && item.synced_to ? item.synced_to : null;
    out[id] = {
      playerId: id,
      name: typeof item.display_name === "string" ? item.display_name : typeof item.name === "string" ? item.name : id,
      available: item.available !== false,
      syncedTo,
      groupChilds: strings(item.group_childs ?? item.group_members).filter((child) => child !== id),
      canGroupWith: strings(item.can_group_with),
    };
  }
  return out;
}

/** The leader of `playerId`: itself when solo or leader, otherwise `synced_to`. */
export function leaderOf(playerId: string, groups: Record<string, MaPlayerGroupInfo>): string {
  return groups[playerId]?.syncedTo ?? playerId;
}

/** True when `playerId` is in the same group as `leaderId` (but is not the leader). */
export function isGroupedUnder(playerId: string, leaderId: string, groups: Record<string, MaPlayerGroupInfo>): boolean {
  if (playerId === leaderId) return false;
  const info = groups[playerId];
  if (info?.syncedTo === leaderId) return true;
  return groups[leaderId]?.groupChilds.includes(playerId) ?? false;
}

/**
 * Whether MA allows grouping `playerId` under `leaderId`.
 * `can_group_with` can hold player ids or provider instance ids, so an empty or
 * foreign list is not a reason to hide the button: MA answers with an error instead.
 */
export function canGroupUnder(playerId: string, leaderId: string, groups: Record<string, MaPlayerGroupInfo>): boolean {
  if (playerId === leaderId) return false;
  const info = groups[playerId];
  if (info && !info.available) return false;
  const leader = groups[leaderId];
  if (!leader) return true;
  if (leader.canGroupWith.length === 0 && (info?.canGroupWith.length ?? 0) === 0) return true;
  if (leader.canGroupWith.includes(playerId) || (info?.canGroupWith.includes(leaderId) ?? false)) return true;
  // Lists exist but name neither player: probably provider ids, let MA decide.
  return true;
}

function errorOf(data: unknown): string | null {
  if (isRecord(data) && typeof data.error === "string" && data.error) return data.error;
  return null;
}

/** Add `memberId` to the group led by `leaderId`. New MA first, old MA as fallback. */
export async function maGroupPlayer(
  baseUrl: string,
  token: string,
  leaderId: string,
  memberId: string
): Promise<string | null> {
  const first = errorOf(
    await callMusicAssistant(baseUrl, token, "players/cmd/set_members", {
      target_player: leaderId,
      player_ids_to_add: [memberId],
    })
  );
  if (!first) return null;
  return errorOf(
    await callMusicAssistant(baseUrl, token, "players/cmd/group", {
      player_id: memberId,
      target_player: leaderId,
    })
  );
}

/** Remove `memberId` from its group. New MA first, old MA as fallback. */
export async function maUngroupPlayer(
  baseUrl: string,
  token: string,
  leaderId: string,
  memberId: string
): Promise<string | null> {
  const first = errorOf(
    await callMusicAssistant(baseUrl, token, "players/cmd/set_members", {
      target_player: leaderId,
      player_ids_to_remove: [memberId],
    })
  );
  if (!first) return null;
  return errorOf(await callMusicAssistant(baseUrl, token, "players/cmd/ungroup", { player_id: memberId }));
}
