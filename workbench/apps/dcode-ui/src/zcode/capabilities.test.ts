import { describe, expect, it } from "vitest";
import { normalizeCommands, normalizeSkills, summarizeCapabilities } from "./capabilities";

describe("capability normalization", () => {
  it("maps skills and sorts enabled first", () => {
    const items = normalizeSkills({
      skills: [
        { id: "b", name: "Beta", description: " b ", scope: "plugin", enabled: false },
        { id: "a", name: "Alpha", description: "a", scope: "user", enabled: true },
      ],
    });
    expect(items.map((item) => item.name)).toEqual(["Alpha", "Beta"]);
    expect(items[0]).toMatchObject({ scope: "user", enabled: true, description: "a" });
  });

  it("maps commands with plugin metadata", () => {
    const items = normalizeCommands({
      commands: [
        {
          id: "c1",
          name: "/review",
          description: "Review changes",
          source: "plugin",
          scope: "global",
          enabled: true,
          pluginName: "zcode-guide",
        },
      ],
    });
    expect(items).toEqual([
      {
        id: "c1",
        name: "review",
        description: "Review changes",
        source: "plugin",
        scope: "global",
        enabled: true,
        pluginName: "zcode-guide",
      },
    ]);
  });

  it("drops entries without identity and handles missing input", () => {
    expect(normalizeSkills({ skills: [{ name: "" }] })).toEqual([]);
    expect(normalizeCommands(undefined)).toEqual([]);
  });

  it("summarizes totals", () => {
    expect(summarizeCapabilities([{ enabled: true }, { enabled: false }])).toEqual({
      total: 2,
      enabled: 1,
    });
  });
});
