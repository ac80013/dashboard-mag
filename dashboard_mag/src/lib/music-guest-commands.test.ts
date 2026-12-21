import { describe, expect, it } from "vitest";
import { filterSpeakerList, isMusicGuestCommand, MUSIC_GUEST_COMMANDS, speakersAllowed } from "./music-guest-commands";
import { isAllowedMusicAssistantCommand } from "./music-assistant-commands";

describe("comandi del telefono (QR musica)", () => {
  it("ammette solo comandi musicali", () => {
    for (const c of ["players/all", "music/search", "player_queues/play_media", "players/cmd/volume_set", "players/cmd/set_members"]) {
      expect(isMusicGuestCommand(c)).toBe(true);
    }
  });

  it("ammette anche coda, casuale/ripeti, sfogliare i preferiti e il muto", () => {
    for (const c of [
      "player_queues/items",
      "player_queues/delete_item",
      "player_queues/play_index",
      "player_queues/shuffle",
      "player_queues/repeat",
      "player_queues/seek",
      "players/cmd/volume_mute",
      "music/radios/library_items",
      "music/albums/library_items",
      "music/artists/library_items",
      "music/tracks/library_items",
      "player_queues/clear",
      "music/favorites/add_item",
      "music/favorites/remove_item",
    ]) {
      expect(isMusicGuestCommand(c)).toBe(true);
    }
  });

  it("non ammette configurazione né spostamenti nella coda", () => {
    for (const c of ["config/players/get", "player_queues/move_item", "config/providers/save", "", 42, null]) {
      expect(isMusicGuestCommand(c)).toBe(false);
    }
  });

  it("ogni comando è anche tra quelli già ammessi dalla dashboard", () => {
    for (const c of MUSIC_GUEST_COMMANDS) expect(isAllowedMusicAssistantCommand(c)).toBe(true);
  });
});

describe("altoparlanti abilitati sul tablet", () => {
  const allowed = ["cucina", "salotto"];

  it("comandi solo sugli altoparlanti ammessi", () => {
    expect(speakersAllowed({ queue_id: "cucina" }, allowed)).toBe(true);
    expect(speakersAllowed({ queue_id: "camera" }, allowed)).toBe(false);
    expect(speakersAllowed({ target_player: "cucina", player_ids_to_add: ["salotto"] }, allowed)).toBe(true);
    expect(speakersAllowed({ target_player: "cucina", player_ids_to_add: ["camera"] }, allowed)).toBe(false);
    expect(speakersAllowed({ player_id: "camera", volume_level: 10 }, allowed)).toBe(false);
    expect(speakersAllowed({ search_query: "x" }, allowed)).toBe(true);
  });

  it("senza limite (nessuno scelto sul tablet) vanno bene tutti", () => {
    expect(speakersAllowed({ queue_id: "camera" }, [])).toBe(true);
  });

  it("l'elenco mostra solo quelli ammessi", () => {
    const list = [{ player_id: "cucina" }, { player_id: "camera" }, { queue_id: "salotto" }];
    expect(filterSpeakerList(list, allowed)).toEqual([{ player_id: "cucina" }, { queue_id: "salotto" }]);
    expect(filterSpeakerList({ result: list }, allowed)).toEqual({ result: [{ player_id: "cucina" }, { queue_id: "salotto" }] });
    expect(filterSpeakerList(list, [])).toBe(list);
  });
});
