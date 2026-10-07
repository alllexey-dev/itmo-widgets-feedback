import { describe, expect, it } from "vitest";
import { readLaunchContext } from "./context";

describe("readLaunchContext", () => {
  it("takes what the app passes in the link", () => {
    expect(readLaunchContext("?kind=idea&platform=iOS&version=2.3.0&device=iPhone%2015")).toEqual({
      kind: "idea", platform: "ios", version: "2.3.0", device: "iPhone 15",
    });
  });

  it("falls back to a bug report without a platform for unknown values", () => {
    expect(readLaunchContext("?kind=hack&platform=symbian")).toEqual({ kind: "bug", platform: "", version: "", device: "" });
  });
});
