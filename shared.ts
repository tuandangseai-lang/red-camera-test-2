export const colors = [
  "#44ebaa",
  "#ffbf43",
  "#57cbff",
  "#ff7497",
  "#b69aff",
  "#ff8952",
];
export type Player = {
  active?: boolean;
  defeated?: boolean;
  id: string;
  name: string;
  skin: number;
  score: number;
  length: number;
  online: boolean;
};
export type State = {
  practice: boolean;
  muted: boolean;
  code: string;
  phase: "lobby" | "playing" | "closed";
  started: number | null;
  players: Player[];
  now: number;
};
export const stations = ["Vật lí", "Hóa học", "Sinh học"];
export type Prompt = {
  text: string;
  kind: "choice" | "boolean" | "short" | "number" | "essay";
  options?: string[];
  image?: string;
  alt?: string;
};
export type Feedback = { answer: string; explanation: string; focus: string };
export type Submission = {
  exempt?: boolean;
  skipped?: boolean;
  submittedAt?: number;
  assessedAt?: number;
  assessments?: { correct: boolean; at: number }[];
  value: string;
  correct: boolean | null;
  points: number;
};
export type QuizView = {
  stationId?: string;
  stationTitle?: string;
  stationCount?: number;
  stationResult?: StationCeremony;
  stationTask?: StationTask;
  reviewing?: boolean;
  report?: import("./report-types.ts").GameReport;
  personal: number;
  total: number;
  topic: string;
  recovery: boolean;
  suggested?: number;
  battle?: Battle;
  wins?: number;
  station: number;
  index: number;
  step: "ready" | "open" | "locked" | "result" | "boss" | "done";
  now: number;
  end: number;
  duration: number;
  expired: boolean;
  revision: number;
  question?: Prompt;
  feedback?: Partial<Feedback>;
  shown: (keyof Feedback)[];
  count: number;
  pending: number;
  mine?: Partial<Submission>;
  eligible?: boolean;
  papers?: Record<string, Submission>;
};
export type StationCeremony = {
  stationId: string;
  title: string;
  won: boolean;
  completedAt: number;
  players: {
    id: string;
    name: string;
    length: number;
    rank: number;
    damage: number;
    warrior: boolean;
    king: boolean;
  }[];
};
export type Rules = {
  autoHP?: boolean;
  maxLoss?: number;
  hp: number;
  damage: number;
  loss: number;
  bonus: number;
  seconds: number;
};
export const defaults: Rules = {
  autoHP: true,
  maxLoss: 2,
  hp: 60,
  damage: 10,
  loss: 1,
  bonus: 2,
  seconds: 60,
};
export const bounds: Record<
  Exclude<keyof Rules, "autoHP" | "maxLoss">,
  [number, number]
> = {
  hp: [1, 9999],
  damage: [1, 999],
  loss: [0, 20],
  bonus: [0, 20],
  seconds: [5, 600],
};
export type Battle = {
  wrongCounts?: Record<string, number>;
  defeated?: string[];
  resolvedQuestions?: number;
  exemptIds?: string[];
  roster?: string[];
  initialHp?: number;
  required?: number;
  ratio?: number;
  priorCorrect?: number;
  priorPossible?: number;
  lossUsed?: Record<string, number>;
  rewarded?: boolean;
  rules: Rules;
  hp: number;
  last?: {
    before: number;
    attackers: string[];
    losses: Record<string, number>;
    bonus: number;
    mid: Record<string, number>;
  };
};
export type StationTask = {
  phase: "ready" | "working" | "review" | "scored";
  revealed: boolean;
  end: number;
  now: number;
  taskEnd?: number;
  active?: number;
  activeKey?: number;
  mandatoryDone: number;
  mandatoryTotal: number;
  options: {
    index: number;
    key: number;
    role: "challenge" | "recovery";
    text: string;
    status: "available" | "submitted" | "skipped" | "expired";
  }[];
  items?: {
    index: number;
    key: number;
    role: string;
    text: string;
    focus?: string;
    answer?: string;
    explanation?: string;
    mine?: Submission;
  }[];
  roster?: {
    id: string;
    name: string;
    completed: number;
    total: number;
    pending: number;
  }[];
  papers?: {
    index: number;
    key: number;
    text: string;
    role: string;
    answer?: string;
    explanation?: string;
    focus?: string;
    answers: Record<string, Submission>;
  }[];
};
