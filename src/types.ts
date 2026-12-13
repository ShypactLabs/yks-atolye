export type Point = [number, number, number];
export type Tool =
  | "pen"
  | "highlighter"
  | "eraser"
  | "line"
  | "rect"
  | "polygon"
  | "ellipse"
  | "hand"
  | "arrow"
  | "doubleArrow"
  | "triangle"
  | "rightTriangle"
  | "diamond"
  | "trapezoid"
  | "hexagon"
  | "axes"
  | "angle"
  | "spring"
  | "resistor"
  | "lens"
  | "venn"
  | "select"
  | "clip"
  | "question"
  | "aiRegion"
  | "inkMath"
  | "stamp";
export type MarkLayer = "first" | "review1" | "review2";
export type Mark = {
  layer?: MarkLayer;
  id: string;
  tool: Exclude<
    Tool,
    "eraser" | "hand" | "select" | "clip" | "question" | "inkMath" | "aiRegion"
  >;
  points: Point[];
  color: string;
  size: number;
  smoothing: number;
  pressure: boolean;
  opacity: number;
  fill?: string;
  fillOpacity?: number;
  dash?: "solid" | "dash" | "dot";
  image?: string;
  content?: string;
  contentType?: "text" | "math" | "image";
  originalPoints?: Point[];
  sourceInk?: Mark[];
};
export type Subject = "mat" | "fizik" | "kimya" | "biyo" | "turkce";
export type Question = {
  id: string;
  page: number;
  number: number;
  x: number;
  y: number;
  width: number;
  height: number;
  source: "text" | "ocr" | "manual";
  options?: {
    letter: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }[];
  answer?: string;
  status?: "review" | "wrong" | "done";
  seconds?: number;
};
export type Exam = {
  id: string;
  name: string;
  type: "TYT" | "AYT" | "YDT" | "Özel";
  count: number;
  cursor: number;
  duration: number;
  remaining: number;
  deadline: number | null;
  answers: Record<number, string>;
  key: string;
  finished: boolean;
  finishedAt?: number;
  startedAt: number;
};
export type Study = {
  mode: "free" | "bank" | "exam";
  subject: Subject;
  questions: Question[];
  active: string | null;
  autoQuestions: boolean;
  scanConfigured?: boolean;
  verifiedScans?: number[];
  strictExam?: boolean;
  exam: Exam | null;
  examHistory: Exam[];
};
export type MarkdownLink = { folderId: string; file: string; revision: string };
export type MarkdownNote = {
  id: string;
  title: string;
  body: string;
  markdown?: MarkdownLink;
};
type MarkdownSync = {
  patches: (Partial<MarkdownNote> & { id: string })[];
  imports: MarkdownNote[];
  conflicts: number;
};
export type PdfRegion = { x: number; y: number; width: number; height: number };
export type NoteCard = {
  region?: PdfRegion;
  markdown?: MarkdownLink;
  id: string;
  title: string;
  body: string;
  subject: Subject;
  tags: string;
  docId?: string;
  docName?: string;
  page?: number;
  question?: string;
  image?: string;
  stamp?: Mark;
  createdAt: number;
  dueAt: number;
  reviews: number;
  intervalDays?: number;
  ease?: number;
  solutionPage?: number;
  errorReason?: string;
  trigger?: string;
  topicId?: string;
  attempts?: {
    at: number;
    selected: string;
    expected: string;
    examId?: string;
  }[];
};
export type Pattern = "blank" | "grid" | "dots" | "lines" | "isometric";
export type PageData = {
  pattern?: Pattern;
  marks: Mark[];
  note: string;
  flag: "" | "review" | "done" | "wrong";
};
export type DocState = {
  extraSheets?: [number, number][];
  version: 1;
  page: number;
  pageCount: number;
  pages: Record<number, PageData>;
  zoom: number;
  minutes: number;
  study?: Study;
  markLayer?: MarkLayer;
  isolateLayer?: boolean;
  history?: ReturnType<import("./history").EditHistory["snapshot"]>;
};
export type Meta = {
  id: string;
  name: string;
  updatedAt: number;
  page?: number;
  pages?: number;
  completedPages?: number;
  drawnPages?: number;
};
export type TutorMode = "hint" | "solve" | "read" | "check" | "transcribe";
export type TutorReply = {
  readable: boolean;
  reading: string;
  steps: string[];
  answer: string;
  caveat: string;
  equation: string;
};
export interface Desktop {
  startupWarning(): Promise<string>;
  onStartupWarning(handler: (message: string) => void): () => void;
  copyNoteImage(data: string): Promise<void>;
  copyPageText(text: string): Promise<void>;
  tutorStart(): Promise<string[]>;
  tutorStatus(): Promise<string[]>;
  markdownFolder(): Promise<string | null>;
  chooseMarkdownFolder(): Promise<string | null>;
  disconnectMarkdownFolder(): Promise<void>;
  syncMarkdown(folder: string, cards: MarkdownNote[]): Promise<MarkdownSync>;
  documentModelStatus(): Promise<{
    models: string[];
    embedding: string | null;
  }>;
  embedDocument(id: string, input: string[]): Promise<number[][]>;
  askDocument(
    id: string,
    payload: { question: string; passages: string[]; model: string },
  ): Promise<{
    answer: string;
    refs: number[];
    claims: { text: string; refs: number[] }[];
  }>;
  tutorAsk(
    id: string,
    payload: {
      image: string;
      model: string;
      mode: TutorMode;
      note: string;
      language?: "tr" | "en";
    },
  ): Promise<TutorReply>;
  tutorCancel(id: string): Promise<void>;

  loadLearning(): Promise<import("./learning").Learning | null>;
  saveLearning(value: import("./learning").Learning): Promise<boolean>;
  exportCoachReport(
    name: string,
    body: string,
    format: "md" | "json",
  ): Promise<boolean>;
  openCoach(url: string): Promise<void>;

  getNotebook(): Promise<NoteCard[]>;
  saveNotebook(cards: NoteCard[]): Promise<boolean>;
  backupNotebook(cards: NoteCard[], passphrase?: string): Promise<boolean>;
  restoreNotebook(passphrase?: string): Promise<NoteCard[] | null>;
  getAppearance?(): Promise<unknown>;
  setAppearance?(value: import("./comfort").Appearance): Promise<boolean>;
  list(): Promise<Meta[]>;
  openPdf(): Promise<string | null>;
  importPdf(name: string, bytes: Uint8Array): Promise<string>;
  load(
    id: string,
  ): Promise<{ meta: Meta; bytes: Uint8Array; state: DocState | null }>;
  save(id: string, state: DocState): Promise<boolean>;
  exportPdf(name: string, bytes: Uint8Array): Promise<boolean>;
  backup(id: string, state: DocState): Promise<boolean>;
  restore(): Promise<string | null>;
  askSave(switching?: boolean): Promise<number>;
  onClosing?(handler: () => void | Promise<void>): () => void;
}
declare global {
  interface Window {
    desktop?: Desktop;
  }
}
