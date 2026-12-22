import { here } from "../base";

export type Kind = "bug" | "idea" | "other";
export type Platform = "" | "android" | "ios" | "web";
export type IdeaStatus = "open" | "planned" | "in_progress" | "done";
export type SubmissionStatus = "new" | "in_progress" | "done" | "rejected";

export type Idea = {
  id: number;
  title: string;
  body: string;
  status: IdeaStatus;
  ups: number;
  /** Moderation only: the public API does not show dislikes. */
  downs?: number;
  myVote: -1 | 0 | 1;
  createdAt: string;
  hidden?: boolean;
  submissionId?: number;
};

export type Attachment = { id: string; name: string; mime: string; size: number };

export type Submission = {
  id: number;
  kind: Kind;
  title: string;
  body: string;
  platform: Platform;
  appVersion: string;
  device: string;
  contact: string;
  status: SubmissionStatus;
  note: string;
  createdAt: string;
  updatedAt: string;
  attachments: Attachment[];
  ideaId: number | null;
};

export type Meta = { maxFiles: number; maxImageBytes: number; maxVideoBytes: number };

/** A failed API call: `code` is the backend's stable error code, `field` the form field it is about. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly field = "",
  ) {
    super(message);
  }
}

const csrf = { "X-Feedback-Csrf": "1" };

async function failure(status: number, text: string): Promise<ApiError> {
  try {
    const body = JSON.parse(text) as { code?: string; message?: string; field?: string };
    return new ApiError(status, body.code ?? "unknown", body.message ?? text, body.field ?? "");
  } catch {
    return new ApiError(status, status === 0 ? "network" : "unknown", text || `HTTP ${status}`);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = init.method ?? "GET";
  let res: Response;
  try {
    res = await fetch(here(path), {
      method,
      credentials: "same-origin",
      headers: method === "GET" ? {} : { ...csrf, "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, "network", "network error");
  }
  if (!res.ok) throw await failure(res.status, await res.text());
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Multipart POST with upload progress (fetch cannot report it). `onProgress` gets a 0..1 fraction. */
export function upload<T>(path: string, form: FormData, onProgress: (fraction: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", here(path));
    xhr.setRequestHeader("X-Feedback-Csrf", "1");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onerror = () => reject(new ApiError(0, "network", "network error"));
    xhr.onload = async () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(JSON.parse(xhr.responseText) as T);
      else reject(await failure(xhr.status, xhr.responseText));
    };
    xhr.send(form);
  });
}
