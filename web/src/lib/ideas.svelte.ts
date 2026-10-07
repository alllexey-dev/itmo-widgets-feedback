import { snackbars } from "@alllexey/ui";
import { api, ApiError, type Idea } from "./api";
import { applyVote } from "./votes";

/** Public ideas shared by the floating cloud, the strip and the full list, so a vote shows up everywhere. */
class IdeasStore {
  items = $state<Idea[]>([]);
  state = $state<"loading" | "ready" | "error">("loading");

  async load(): Promise<void> {
    try {
      const { ideas } = await api<{ ideas: Idea[] }>("/api/ideas");
      this.items = ideas;
      this.state = "ready";
    } catch {
      if (this.state !== "ready") this.state = "error";
    }
  }

  byId(id: number): Idea | undefined {
    return this.items.find((i) => i.id === id);
  }

  /** Optimistic: the tally changes at once and goes back if the server refuses. */
  async vote(id: number, value: -1 | 0 | 1): Promise<void> {
    const before = this.byId(id);
    if (!before) return;
    this.#replace(applyVote(before, value));
    try {
      this.#replace(await api<Idea>(`/api/ideas/${id}/vote`, { method: "POST", body: { value } }));
    } catch (e) {
      this.#replace(before);
      snackbars.error(voteError(e));
    }
  }

  #replace(idea: Idea) {
    this.items = this.items.map((i) => (i.id === idea.id ? idea : i));
  }
}

function voteError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === "vote_limit") return "Из вашей сети уже слишком много голосов за эту идею";
    if (e.code === "rate_limited") return "Слишком часто — попробуйте через минуту";
    if (e.code === "not_found") return "Эта идея больше не принимает голоса";
  }
  return "Не удалось сохранить голос";
}

export const ideas = new IdeasStore();
