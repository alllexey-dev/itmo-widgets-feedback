import type { Idea } from "./api";

/** Likes minus dislikes, for the moderator; the public site ranks by likes only. */
export const score = (idea: Idea) => idea.ups - (idea.downs ?? 0);

/** The tally after the current voter switches to `value`. */
export function applyVote(idea: Idea, value: -1 | 0 | 1): Idea {
  let ups = idea.ups;
  if (idea.myVote === 1) ups--;
  if (value === 1) ups++;
  return { ...idea, ups, myVote: value };
}
