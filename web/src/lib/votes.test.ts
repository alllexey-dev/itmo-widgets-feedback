import { describe, expect, it } from "vitest";
import type { Idea } from "./api";
import { applyVote } from "./votes";

const idea = (ups: number, downs: number, myVote: -1 | 0 | 1): Idea => ({
  id: 1, title: "Идея", body: "", status: "open", ups, downs, myVote, createdAt: "2026-10-07T00:00:00Z",
});

describe("applyVote", () => {
  it("counts a first upvote", () => {
    expect(applyVote(idea(3, 1, 0), 1)).toMatchObject({ ups: 4, downs: 1, myVote: 1 });
  });

  it("moves a vote from up to down", () => {
    expect(applyVote(idea(3, 1, 1), -1)).toMatchObject({ ups: 2, downs: 2, myVote: -1 });
  });

  it("takes a vote back", () => {
    expect(applyVote(idea(3, 1, -1), 0)).toMatchObject({ ups: 3, downs: 0, myVote: 0 });
  });
});
