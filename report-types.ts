import type { Feedback, Submission } from "./shared.ts";
import type { Item } from "./bank.ts";

export type ReviewRun = {
  id: string;
  station: number;
  index: number;
  step: "ready" | "open" | "locked" | "result";
  end: number;
  expired: boolean;
  shown: (keyof Feedback)[];
  answers: Record<string, Submission>;
  seconds: number;
};
export type Metrics = {
  firstCorrect: number;
  firstTotal: number;
  wrong: number;
  missed: number;
  pending: number;
  recoveryCorrect: number;
  recoveryEarned: number;
  challengeCorrect: number;
  challengeTotal: number;
  bossDamage: number;
  reviewCorrect: number;
  reviewTotal: number;
};
export type StationResult = Metrics & {
  station: number;
  points: number;
  bossWon: boolean;
  finalLength?: number;
};
export type PlayerResult = {
  id: string;
  name: string;
  skin: number;
  length: number;
  score: number;
  rank: number;
  metrics?: Metrics;
  stations?: StationResult[];
};
export type BossResult = {
  station: number;
  hp: number;
  maxHp: number;
  won: boolean;
  damage: number;
};
export type AnswerResult = {
  id: string;
  name: string;
  value: string | null;
  correct: boolean | null;
  status: "correct" | "wrong" | "missed" | "pending" | "technical";
  points: number;
  recoveryEligible: boolean;
  reviews: {
    id: string;
    value: string;
    correct: boolean | null;
    published: boolean;
  }[];
  submittedAt?: number;
  assessedAt?: number;
  assessments?: { correct: boolean; at: number }[];
};
export type QuestionResult = {
  technical: number;
  key: number;
  station: number;
  index: number;
  ordinal: number;
  item: Item;
  correct: number;
  wrong: number;
  missed: number;
  pending: number;
  total: number;
  answers: AnswerResult[];
};
export type GameReport = {
  code: string;
  generatedAt: number;
  initial: number;
  players: PlayerResult[];
  bosses: BossResult[];
  awards: { hunter: string[]; progress: string[]; accuracy: string[] };
  questions?: QuestionResult[];
};
