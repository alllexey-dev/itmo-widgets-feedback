import { here } from "../base";
import { api, type Idea, type IdeaStatus, type Kind, type Submission, type SubmissionStatus } from "./api";

export type SubmissionFilter = { status: SubmissionStatus | ""; kind: Kind | "" };
export type IdeaDraft = { title: string; body: string; status: IdeaStatus; hidden: boolean; submissionId?: number };

const query = (f: SubmissionFilter) => new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();

/** Whether the visitor may moderate; the site answers from their role in this service. */
export const isModerator = async () => (await api<{ moderator: boolean }>("/api/me")).moderator;

/** Moderation API: the server checks the role the site named on every request. */
export const moderation = {
  me: () => api<{ user: string }>("/api/admin/me"),
  submissions: (f: SubmissionFilter) =>
    api<{ submissions: Submission[]; counts: Partial<Record<SubmissionStatus, number>> }>(`/api/admin/submissions?${query(f)}`),
  submission: (id: number) => api<Submission>(`/api/admin/submissions/${id}`),
  updateSubmission: (id: number, patch: { status?: SubmissionStatus; note?: string }) =>
    api<Submission>(`/api/admin/submissions/${id}`, { method: "PATCH", body: patch }),
  deleteSubmission: (id: number) => api<void>(`/api/admin/submissions/${id}`, { method: "DELETE" }),
  ideas: () => api<{ ideas: Idea[] }>("/api/admin/ideas"),
  createIdea: (draft: IdeaDraft) => api<Idea>("/api/admin/ideas", { method: "POST", body: draft }),
  updateIdea: (id: number, patch: Partial<Omit<IdeaDraft, "submissionId">>) => api<Idea>(`/api/admin/ideas/${id}`, { method: "PATCH", body: patch }),
  deleteIdea: (id: number) => api<void>(`/api/admin/ideas/${id}`, { method: "DELETE" }),
};

export const attachmentUrl = (id: string, download = false) => here(`/api/admin/attachments/${id}${download ? "?download=1" : ""}`);
