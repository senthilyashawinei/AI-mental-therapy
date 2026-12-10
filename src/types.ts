export type Modality = 'cbt' | 'act' | 'compassionate' | 'grounding';

export type WorkspaceTab = 'chat' | 'mood' | 'exercises' | 'journal';

export interface ModalityOption {
  id: Modality;
  label: string;
  shortLabel: string;
  description: string;
}

export const MODALITY_OPTIONS: ModalityOption[] = [
  {
    id: 'compassionate',
    label: 'Compassionate Listening',
    shortLabel: 'Compassionate',
    description: 'Warm, unhurried emotional validation and self-kindness.',
  },
  {
    id: 'cbt',
    label: 'CBT Cognitive Reframing',
    shortLabel: 'CBT',
    description: 'Examine unhelpful thought loops and build balanced perspectives.',
  },
  {
    id: 'act',
    label: 'ACT Mindful Acceptance',
    shortLabel: 'ACT',
    description: 'Step back from sticky thoughts and reconnect with core values.',
  },
  {
    id: 'grounding',
    label: 'Grounding & Anxiety Relief',
    shortLabel: 'Grounding',
    description: 'Slow, calming support for overwhelm and nervous system regulation.',
  },
];

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAtMs: number;
  crisisFlag?: boolean;
}

export interface SessionSummary {
  title: string;
  summary: string;
  keyThemes: string[];
  reframeTakeaway: string;
  nextStep: string;
}

export interface TherapySessionRecord {
  id: string;
  title: string;
  modality: Modality;
  lastMessagePreview: string;
  messageCount: number;
  summary?: string;
  keyThemes?: string[];
  reframeTakeaway?: string;
  nextStep?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MoodLogEntry {
  id: string;
  score: number;
  emotions: string[];
  note: string;
  createdAtMs: number;
}

export interface ThoughtRecordEntry {
  id: string;
  situation: string;
  automaticThought: string;
  emotion: string;
  intensity: number;
  evidence: string;
  balancedThought: string;
  aiPerspective?: string;
  createdAtMs: number;
}
