import { describe, expect, it } from "vitest";
import { isWidgetVisible, resolvePinnedTabs } from "./modules";

describe("modules navigation helpers", () => {
  it("resolvePinnedTabs devolve exatamente 2 módulos favoritos com fallback seguro", () => {
    expect(resolvePinnedTabs(undefined)).toEqual(["finance", "vehicles"]);
    expect(resolvePinnedTabs(["index", "finance", "vehicles", "shifts"])).toEqual(["finance", "vehicles"]);
    expect(resolvePinnedTabs(["index", "shifts", "loans"])).toEqual(["shifts", "loans"]);
    expect(resolvePinnedTabs(["index", "goals"])).toEqual(["goals", "finance"]);
    expect(resolvePinnedTabs(["index"])).toEqual(["finance", "vehicles"]);
  });

  it("isWidgetVisible exibe todos os módulos por padrão e respeita hiddenWidgets", () => {
    expect(isWidgetVisible("goals", undefined)).toBe(true);
    expect(isWidgetVisible("loans", [])).toBe(true);
    expect(isWidgetVisible("loans", ["loans"])).toBe(false);
    expect(isWidgetVisible("vehicles", ["loans"])).toBe(true);
  });
});
