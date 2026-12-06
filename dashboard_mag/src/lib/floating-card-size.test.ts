import { describe, expect, it } from "vitest";
import { COMPACT_CARD_MAX_WIDTH, floatingCardSize } from "@/lib/cover-card";

describe("floatingCardSize: margini delle card Pulsante e Persona", () => {
  it("le card orizzontali strette usano i margini stretti", () => {
    expect(floatingCardSize("horizontal", 154)).toBe("sm");
    expect(floatingCardSize(undefined, 150)).toBe("sm");
    expect(floatingCardSize("horizontal", COMPACT_CARD_MAX_WIDTH - 1)).toBe("sm");
  });

  it("le card orizzontali larghe restano come prima", () => {
    expect(floatingCardSize("horizontal", COMPACT_CARD_MAX_WIDTH)).toBe("md");
    expect(floatingCardSize("horizontal", 236)).toBe("md");
    expect(floatingCardSize(undefined, 240)).toBe("md");
  });

  it("le card quadrate non cambiano mai, qualunque sia la larghezza", () => {
    expect(floatingCardSize("square", 144)).toBe("md");
    expect(floatingCardSize("square", 160)).toBe("md");
  });
});
