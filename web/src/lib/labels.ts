import {
  Bug,
  CalendarClock,
  CircleCheck,
  Lightbulb,
  MessageSquare,
  Rocket,
  Vote,
  type LucideIcon,
} from 'lucide-react';
import type { IdeaStatus, Kind, Platform, SubmissionStatus } from './api';

/** Colours of a status `Token`. The theme's accent is monochrome, so states use the named hues. */
export type Tone = 'gray' | 'blue' | 'orange' | 'green';

export const kindLabels: Record<Kind, { label: string; icon: LucideIcon }> = {
  bug: { label: 'Проблема', icon: Bug },
  idea: { label: 'Идея', icon: Lightbulb },
  other: { label: 'Другое', icon: MessageSquare },
};

export const platformLabels: Record<Exclude<Platform, ''>, string> = {
  android: 'Android',
  ios: 'iOS',
  web: 'Веб',
};

export const ideaStatusLabels: Record<IdeaStatus, { label: string; icon: LucideIcon; tone: Tone }> = {
  open: { label: 'Голосование', icon: Vote, tone: 'gray' },
  planned: { label: 'Запланировано', icon: CalendarClock, tone: 'blue' },
  in_progress: { label: 'В работе', icon: Rocket, tone: 'orange' },
  done: { label: 'Готово', icon: CircleCheck, tone: 'green' },
};

export const submissionStatusLabels: Record<SubmissionStatus, { label: string; tone: Tone }> = {
  new: { label: 'Новое', tone: 'blue' },
  in_progress: { label: 'В работе', tone: 'orange' },
  done: { label: 'Готово', tone: 'green' },
  rejected: { label: 'Отклонено', tone: 'gray' },
};

export const kinds = Object.keys(kindLabels) as Kind[];
export const platforms = Object.keys(platformLabels) as Exclude<Platform, ''>[];
export const ideaStatuses = Object.keys(ideaStatusLabels) as IdeaStatus[];
export const submissionStatuses = Object.keys(submissionStatusLabels) as SubmissionStatus[];
