export const colors = [
  "#44ebaa",
  "#ffbf43",
  "#57cbff",
  "#ff7497",
  "#b69aff",
  "#ff8952",
];
export type Player = {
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
  submittedAt?: number;
  assessedAt?: number;
  assessments?: { correct: boolean; at: number }[];
  value: string;
  correct: boolean | null;
  points: number;
};
export type QuizView = {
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
export type Rules = {
  hp: number;
  damage: number;
  loss: number;
  bonus: number;
  seconds: number;
};
export const defaults: Rules = {
  hp: 60,
  damage: 10,
  loss: 1,
  bonus: 2,
  seconds: 60,
};
export const bounds: Record<keyof Rules, [number, number]> = {
  hp: [1, 9999],
  damage: [1, 999],
  loss: [0, 20],
  bonus: [0, 20],
  seconds: [5, 600],
};
export type Battle = {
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
