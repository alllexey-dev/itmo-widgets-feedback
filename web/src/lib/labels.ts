import type { IdeaStatus, Kind, Platform, SubmissionStatus } from "./api";

export const kindLabels: Record<Kind, { label: string; icon: string }> = {
  bug: { label: "Проблема", icon: "bug_report" },
  idea: { label: "Идея", icon: "lightbulb" },
  other: { label: "Другое", icon: "chat" },
};

export const platformLabels: Record<Exclude<Platform, "">, string> = {
  android: "Android",
  ios: "iOS",
  web: "Веб",
};

export const ideaStatusLabels: Record<IdeaStatus, { label: string; icon: string; tone: string }> = {
  open: { label: "Голосование", icon: "how_to_vote", tone: "neutral" },
  planned: { label: "Запланировано", icon: "event", tone: "primary" },
  in_progress: { label: "В работе", icon: "rocket_launch", tone: "warn" },
  done: { label: "Готово", icon: "task_alt", tone: "ok" },
};

export const submissionStatusLabels: Record<SubmissionStatus, { label: string; tone: string }> = {
  new: { label: "Новое", tone: "primary" },
  in_progress: { label: "В работе", tone: "warn" },
  done: { label: "Готово", tone: "ok" },
  rejected: { label: "Отклонено", tone: "neutral" },
};
