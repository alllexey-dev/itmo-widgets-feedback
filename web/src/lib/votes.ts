import type { Idea } from "./api";

/** Score used everywhere ideas are ranked. */
export const score = (idea: Idea) => idea.ups - idea.downs;

/** The tally after the current voter switches to `value`. */
export function applyVote(idea: Idea, value: -1 | 0 | 1): Idea {
  let { ups, downs } = idea;
  if (idea.myVote === 1) ups--;
  if (idea.myVote === -1) downs--;
  if (value === 1) ups++;
  if (value === -1) downs++;
  return { ...idea, ups, downs, myVote: value };
}
