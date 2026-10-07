import { describe, expect, it } from "vitest";
import { plural, when } from "./format";

describe("plural", () => {
  it.each([
    [1, "голос"],
    [3, "голоса"],
    [11, "голосов"],
    [22, "голоса"],
    [25, "голосов"],
  ])("%i -> %s", (n, form) => {
    expect(plural(n, ["голос", "голоса", "голосов"])).toBe(form);
  });
});

describe("when", () => {
  const now = Date.parse("2026-10-07T12:00:00Z");

  it("is relative within a day", () => {
    expect(when("2026-10-07T11:55:00Z", now)).toBe("5 мин назад");
  });

  it("says yesterday", () => {
    expect(when("2026-10-06T10:00:00Z", now)).toBe("вчера");
  });
});
