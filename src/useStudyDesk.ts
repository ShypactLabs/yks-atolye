import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Appearance } from "./comfort";
import type {
  DocState,
  Mark,
  Meta,
  NoteCard,
  Question,
  Study,
  Tool,
  Exam,
} from "./types";
import type { PendingStamp } from "./Board";
import {
  emptyStudy,
  newExam,
  parseCommand,
  questionOrder,
  remainingExam,
  mergeQuestionScan,
  type Command,
} from "./study";
import { loadStamp, bounds, drawMark } from "./drawing";
import {
  readVoiceSettings,
  resolveVoice,
  voiceKey,
  type VoiceSettings,
} from "./voiceCommands";
import type { VoiceSignal } from "./voice";
import type { InkCapture } from "./InkMathPanel";
import {
  inkBounds,
  inkCanvas,
  recognizeInk,
  interruptInkRecognition,
} from "./ink/client";
import { handwritingWord, couldBeWord } from "./ink/wordIntent";
import { visiblePluses } from "./ink/operators";
import { hasNineLoop } from "./ink/digitIntent";
import { wrongEntries } from "./learning";
import { formulaStamp, textStamp } from "./math";
import {
  canAutoApply,
  explainExpression,
  rankReadings,
  type Explanation,
} from "./mathAssist";
import { useMarkdownFolder } from "./useMarkdownFolder";

export type DeskTab = "tools" | "notes" | "questions" | "exam" | "voice";
type Args = {
  pdf: PDFDocumentProxy | null;
  doc: Meta | null;
  state: DocState;
  setState: Dispatch<SetStateAction<DocState>>;
  go: (page: number) => void;
  showPdf: () => void;
  open: (id: string) => Promise<void>;
  notify: (text: string) => void;
  setTool: (tool: Tool) => void;
  commit: (marks: Mark[]) => void;
  undo: () => void;
  redo: () => void;
  setFocus: Dispatch<SetStateAction<boolean>>;
  setAppearance: Dispatch<SetStateAction<Appearance>>;
  persist: () => Promise<void>;
  workspace: React.RefObject<HTMLDivElement | null>;
  viewportWidth: number;
};
export function useStudyDesk(args: Args) {
  const [practice, setPractice] = useState(
    () => localStorage.getItem("yks-practice-flow") === "on",
  );
  useEffect(() => {
    localStorage.setItem("yks-practice-flow", practice ? "on" : "off");
  }, [practice]);
  const [voiceSettings, setVoiceSettings] = useState(readVoiceSettings),
    [microphones, setMicrophones] = useState<MediaDeviceInfo[]>([]),
    [voiceSignal, setVoiceSignal] = useState<VoiceSignal>({
      level: 0,
      peak: 0,
      clipped: false,
    }),
    [voiceDecision, setVoiceDecision] = useState(""),
    [voicePartial, setVoicePartial] = useState(""),
    [voiceConfidence, setVoiceConfidence] = useState(0);
  const voiceSettingsRef = useRef(voiceSettings);
  voiceSettingsRef.current = voiceSettings;
  useEffect(() => {
    localStorage.setItem("yks-voice-v2", JSON.stringify(voiceSettings));
  }, [voiceSettings]);
  const refreshMicrophones = async () => {
    try {
      setMicrophones(
        (await navigator.mediaDevices.enumerateDevices()).filter(
          (d) => d.kind === "audioinput",
        ),
      );
    } catch {}
  };
  useEffect(() => {
    void refreshMicrophones();
    const h = () => void refreshMicrophones();
    navigator.mediaDevices?.addEventListener("devicechange", h);
    return () => navigator.mediaDevices?.removeEventListener("devicechange", h);
  }, []);
  const patchVoice = (patch: Partial<VoiceSettings>) =>
    setVoiceSettings((s) => ({ ...s, ...patch }));
  const [inkCapture, setInkCapture] = useState<InkCapture | null>(null);
  const [liveMode, setLiveMode] = useState<"suggest" | "off">(() => {
    const stored = localStorage.getItem("yks-live-math-v37");
    return stored === "suggest" ? "suggest" : "off";
  });
  const [readWords, setReadWords] = useState(
    () => localStorage.getItem("yks-ink-words") !== "off",
  );
  const [live, setLive] = useState<{
    capture: InkCapture;
    latex: string;
    label: string;
    result: string | null;
    alternatives: ReturnType<typeof rankReadings>;
    explanation: Explanation | null;
    uncertain: boolean;
    text?: boolean;
  } | null>(null);
  const [lastFormula, setLastFormula] = useState("");
  const [lastExplanation, setLastExplanation] = useState<Explanation | null>(
    null,
  );
  const [liveReading, setLiveReading] = useState(false);
  const liveInk = useRef<Mark[]>([]),
    liveEpoch = useRef(0),
    liveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    applyingInk = useRef(false),
    handwritingJob = useRef<string | null>(null);
  useEffect(() => {
    localStorage.setItem("yks-live-math-v37", liveMode);
  }, [liveMode]);
  useEffect(() => {
    localStorage.setItem("yks-ink-words", readWords ? "on" : "off");
  }, [readWords]);
  const stopLive = () => {
    if (handwritingJob.current) {
      void window.desktop?.tutorCancel(handwritingJob.current).catch(() => {});
      handwritingJob.current = null;
    }
    clearTimeout(liveTimer.current);
    liveEpoch.current++;
    interruptInkRecognition();
    setLiveReading(false);
  };
  const clearLive = () => {
    stopLive();
    liveInk.current = [];
    setLive(null);
    setLastExplanation(null);
    setLastFormula("");
  };
  const latest = useRef(args);
  latest.current = args;
  const [open, setOpen] = useState(false),
    [tab, setTab] = useState<DeskTab>("tools"),
    [formula, setFormula] = useState<
      "math" | "text" | "digit" | "graph" | null
    >(null),
    [pendingStamp, setPendingStamp] = useState<PendingStamp | null>(null),
    [selected, setSelected] = useState<string | null>(null),
    [dash, setDash] = useState<Mark["dash"]>("solid"),
    [fill, setFill] = useState(false),
    [smart, setSmart] = useState(
      () => localStorage.getItem("yks-live-geometry-v37") === "on",
    );
  useEffect(() => {
    localStorage.setItem("yks-live-geometry-v37", smart ? "on" : "off");
  }, [smart]);
  const [cards, setCards] = useState<NoteCard[]>([]),
    [notesReady, setNotesReady] = useState(false),
    [noteId, setNoteId] = useState<string | null>(null),
    [noteQuery, setNoteQuery] = useState(""),
    [scanProgress, setScanProgress] = useState<number | null>(null),
    [bookScan, setBookScan] = useState(false),
    [voiceStatus, setVoiceStatus] = useState("Kapalı"),
    [voiceOn, setVoiceOn] = useState(false),
    [heard, setHeard] = useState(""),
    [palette, setPalette] = useState(false),
    [commandText, setCommandText] = useState(""),
    [clock, setClock] = useState(Date.now());
  const notes = useRef(cards);
  const voiceGeneration = useRef(0);
  notes.current = cards;
  const markdown = useMarkdownFolder(notesReady, cards, setCards);
  const savedCards = useRef<NoteCard[]>([]);
  const ready = useRef(notesReady);
  ready.current = notesReady;
  const notesPending = useRef<Promise<unknown>>(Promise.resolve()),
    scanBusy = useRef(false),
    stopScan = useRef(false),
    attempts = useRef(new Set<string>()),
    voice = useRef<import("./voice").VoiceControl | null>(null),
    voiceBusy = useRef(false),
    actions = useRef<(text: string) => void>(() => {});
  const study = args.state.study || emptyStudy(),
    activeQuestion = study.questions.find((q) => q.id === study.active) || null,
    exam = study.exam;
  const mutate = (fn: (s: Study) => Study) =>
    latest.current.setState((s) => ({
      ...s,
      study: fn({ ...emptyStudy(), ...s.study }),
    }));
  const patchStudy = (patch: Partial<Study>) =>
    mutate((s) => ({ ...s, ...patch }));
  useEffect(() => {
    let dead = false;
    window.desktop
      ?.getNotebook()
      .then((data) => {
        if (!dead) {
          savedCards.current = data;
          setCards(data);
          setNotesReady(true);
        }
      })
      .catch((e) => args.notify("Defter açılamadı: " + e.message));
    return () => {
      dead = true;
      voice.current?.stop();
    };
  }, []);
  const flush = async () => {
    if (!ready.current || !window.desktop) return;
    const snapshot = notes.current;
    const job = notesPending.current
      .catch(() => {})
      .then(async () => {
        await window.desktop!.saveNotebook(snapshot);
        savedCards.current = snapshot;
      });
    notesPending.current = job;
    await job;
  };
  useEffect(() => {
    setSelected(null);
    setPendingStamp(null);
    setInkCapture(null);
    clearLive();
  }, [
    args.doc?.id,
    args.state.page,
    liveMode,
    readWords,
    study.strictExam,
    study.mode,
  ]);
  useEffect(() => {
    if (!exam?.deadline || exam.finished) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setClock(now);
      if (remainingExam(exam, now) === 0) {
        mutate((s) =>
          s.exam?.id === exam.id
            ? {
                ...s,
                exam: {
                  ...s.exam,
                  deadline: null,
                  remaining: 0,
                  finished: true,
                  finishedAt: now,
                },
              }
            : s,
        );
        args.notify("Deneme süresi bitti. Cevapların kaydedildi.");
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [exam?.deadline, exam?.id, exam?.finished]);
  const makeCard = (patch: Partial<NoteCard> = {}, reveal = true) => {
    if (!ready.current) {
      args.notify("Defter henüz açılmadı. Biraz sonra tekrar dene.");
      return;
    }
    const a = latest.current,
      card: NoteCard = {
        id: crypto.randomUUID(),
        title: "Yeni not",
        body: "",
        subject: a.state.study?.subject || "mat",
        tags: "",
        docId: a.doc?.id,
        docName: a.doc?.name,
        page: a.state.page,
        createdAt: Date.now(),
        dueAt: Date.now(),
        reviews: 0,
        ...patch,
      };
    setCards((old) => [card, ...old]);
    if (reveal) {
      setNoteId(card.id);
      setTab("notes");
      setOpen(true);
    }
    return card;
  };
  const patchCard = (id: string, patch: Partial<NoteCard>) =>
    setCards((old) => old.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const [sourceRegion, setSourceRegion] = useState<Pick<
    NoteCard,
    "docId" | "page" | "region"
  > | null>(null);
  const focusToken = useRef(0);
  const focusQuestion = async (q: Question) => {
    const a = latest.current;
    if (!a.pdf) return;
    const token = ++focusToken.current;
    mutate((s) => ({
      ...s,
      active: q.id,
      exam:
        s.mode === "exam" && s.exam && q.number <= s.exam.count
          ? { ...s.exam, cursor: q.number }
          : s.exam,
    }));
    a.go(q.page);
    const page = await a.pdf.getPage(q.page).catch(() => null);
    if (!page || focusToken.current !== token || latest.current.pdf !== a.pdf)
      return;
    const base = page.getViewport({ scale: 1 }),
      w = latest.current.viewportWidth,
      zoom = Math.max(
        0.25,
        Math.min(
          4,
          Math.min(
            (w - 44) / q.width,
            ((a.workspace.current?.clientHeight || 700) - 70) / q.height,
          ) /
            (w / base.width),
        ),
      );
    a.setState((s) => ({ ...s, zoom }));
    let frames = 0;
    const scroll = () => {
      if (
        focusToken.current !== token ||
        latest.current.pdf !== a.pdf ||
        latest.current.state.page !== q.page
      )
        return;
      const el = latest.current.workspace.current,
        paper = el?.querySelector<HTMLElement>(".paper-wrap");
      if (!el || !paper) return;
      const expected = w * zoom;
      if (
        Math.abs(paper.getBoundingClientRect().width - expected) > 3 &&
        frames++ < 40
      ) {
        requestAnimationFrame(scroll);
        return;
      }
      const scale = paper.getBoundingClientRect().width / base.width;
      el.scrollTo({
        left: paper.offsetLeft + q.x * scale - 18,
        top: paper.offsetTop + q.y * scale - 18,
      });
    };
    requestAnimationFrame(scroll);
  };
  const scan = async (quiet = false, range?: [number, number]) => {
    const { pdf, doc, state, notify } = latest.current;
    if (!pdf || !doc || scanBusy.current) return;
    const [first, last] = range ?? [state.page, state.page];
    if (
      !Number.isInteger(first) ||
      !Number.isInteger(last) ||
      first < 1 ||
      last < first ||
      last > pdf.numPages
    ) {
      notify("Geçerli bir sayfa aralığı gir.");
      return;
    }
    scanBusy.current = true;
    stopScan.current = false;
    setBookScan(!!range);
    setScanProgress(0);
    const stillOpen = () =>
      latest.current.pdf === pdf && latest.current.doc?.id === doc.id;
    let completed = 0;
    let candidates = 0;
    let failures = 0;
    try {
      const { findQuestions } = await import("./recognition");
      for (let page = first; page <= last; page++) {
        if (stopScan.current || !stillOpen()) break;
        const scanned =
          latest.current.state.study?.verifiedScans?.includes(page);
        if (range && scanned) {
          setScanProgress((page - first + 1) / (last - first + 1));
          continue;
        }
        attempts.current.add(doc.id + ":" + page);
        try {
          const found = await findQuestions(pdf, page, (progress) => {
            setScanProgress((page - first + progress) / (last - first + 1));
          });
          if (!stillOpen()) break;
          mutate((s) => {
            const questions = mergeQuestionScan(s.questions, found, page);
            return {
              ...s,
              questions,
              verifiedScans: [...new Set([...(s.verifiedScans || []), page])],
              active:
                latest.current.state.page === page
                  ? (questions.find((q) => q.id === s.active && q.page === page)
                      ?.id ??
                    questions.find((q) => q.page === page)?.id ??
                    null)
                  : s.active,
            };
          });
          candidates += found.length;
          completed++;
        } catch {
          failures++;
        }
      }
      if (!quiet && stillOpen())
        notify(
          `${completed} yeni sayfa tarandı · ${candidates} soru adayı${failures ? ` · ${failures} sayfa okunamadı` : ""}${stopScan.current ? " · Tarama durduruldu" : ""}.`,
        );
    } catch (error) {
      if (!quiet && stillOpen())
        notify("Soru taraması başlatılamadı: " + (error as Error).message);
    } finally {
      scanBusy.current = false;
      setBookScan(false);
      setScanProgress(null);
    }
  };
  useEffect(() => {
    if (
      !open ||
      tab !== "questions" ||
      !study.autoQuestions ||
      !args.pdf ||
      !args.doc ||
      study.verifiedScans?.includes(args.state.page)
    )
      return;
    const key = args.doc.id + ":" + args.state.page;
    if (attempts.current.has(key) || scanBusy.current) return;
    const timer = setTimeout(() => void scan(true), 500);
    return () => clearTimeout(timer);
  }, [
    args.pdf,
    args.doc?.id,
    args.state.page,
    study.mode,
    open,
    tab,
    study.autoQuestions,
    study.questions.length,
    study.verifiedScans,
    scanProgress === null,
  ]);
  const pageQuestions = study.questions
    .filter(
      (q) =>
        q.page === args.state.page &&
        (q.source === "manual" || study.verifiedScans?.includes(q.page)),
    )
    .sort(questionOrder);
  const next = (direction = 1) => {
    const a = latest.current,
      s = a.state.study || emptyStudy();
    if (s.mode === "free") {
      a.go(a.state.page + direction);
      return;
    }
    const all = s.questions
        .filter(
          (q) => q.source === "manual" || s.verifiedScans?.includes(q.page),
        )
        .sort(questionOrder),
      current = all.findIndex((q) => q.id === s.active);
    let target: Question | undefined;
    if (current >= 0) target = all[current + direction];
    else
      target =
        direction > 0
          ? all.find((q) => q.page >= a.state.page)
          : all
              .slice()
              .reverse()
              .find((q) => q.page <= a.state.page);
    if (s.mode === "exam" && s.exam)
      mutate((v) => ({
        ...v,
        exam: v.exam
          ? {
              ...v.exam,
              cursor: Math.max(
                1,
                Math.min(v.exam.count, v.exam.cursor + direction),
              ),
            }
          : null,
      }));
    if (target) {
      focusQuestion(target);
      return;
    }
    if (
      (direction > 0 && a.state.page >= a.state.pageCount) ||
      (direction < 0 && a.state.page <= 1)
    ) {
      a.notify(direction > 0 ? "Son sayfadasın." : "İlk sayfadasın.");
      return;
    }
    a.go(a.state.page + direction);
    patchStudy({ active: null });
    if (!s.autoQuestions)
      a.notify(
        "Bu yönde işaretli başka soru yok. Yeni sayfada “Tara” veya “Elle ekle” kullan.",
      );
  };
  const mode = (value: Study["mode"]) => {
    patchStudy({
      mode: value,
      autoQuestions: value === "bank" ? true : study.autoQuestions,
    });
    if (value === "exam") {
      setTab("exam");
      setOpen(true);
    }
  };
  const patchExam = (patch: Partial<Exam>) =>
    mutate((s) => ({
      ...s,
      exam: s.exam
        ? {
            ...s.exam,
            ...patch,
            ...(patch.finished && !s.exam.finished
              ? { finishedAt: Date.now() }
              : {}),
          }
        : null,
    }));
  const startExam = (type: Exam["type"], duration: number, count: number) => {
    const fresh = newExam(type, duration, count);
    mutate((s) => ({
      ...s,
      mode: "exam",
      exam: fresh,
      examHistory: s.exam?.finished
        ? [s.exam, ...s.examHistory].slice(0, 30)
        : s.examHistory,
    }));
  };
  const recordAnswer = (value: string, question?: Question, index?: number) => {
    const a = latest.current;
    const s = a.state.study || emptyStudy();
    if (
      s.mode === "exam" &&
      s.exam &&
      (s.exam.finished || remainingExam(s.exam) === 0)
    )
      return false;
    if (
      (!question || (s.active === question.id && question.answer === value)) &&
      (s.mode !== "exam" ||
        !s.exam ||
        s.exam.answers[index ?? question?.number ?? s.exam.cursor] === value)
    )
      return true;
    mutate((v) => {
      const cursor = index ?? question?.number ?? v.exam?.cursor;
      const updateExam =
        v.mode === "exam" && v.exam && cursor && cursor <= v.exam.count;
      return {
        ...v,
        active: question?.id ?? v.active,
        questions: question
          ? v.questions.map((q) =>
              q.id === question.id ? { ...q, answer: value } : q,
            )
          : v.questions,
        exam: updateExam
          ? {
              ...v.exam!,
              cursor,
              answers: { ...v.exam!.answers, [cursor]: value },
            }
          : v.exam,
      };
    });
    return true;
  };
  const answer = (value: string, questionNumber?: number) => {
    const s = latest.current.state.study || emptyStudy();
    const index =
      questionNumber ?? (s.mode === "exam" ? s.exam?.cursor : undefined);
    const q =
      index === undefined
        ? pageQuestions.find((q) => q.id === s.active) || pageQuestions[0]
        : pageQuestions.find((q) => q.number === index);
    if (!q && !(s.mode === "exam" && s.exam)) {
      args.notify("Önce bir soru seç veya sayfayı tara.");
      return;
    }
    const changed = !!q && q.answer !== value;
    if (
      recordAnswer(value, q, index) &&
      practice &&
      s.mode !== "exam" &&
      value &&
      changed
    ) {
      const nextOnPage = pageQuestions.find(
        (v) => v.number > q!.number && !v.answer,
      );
      if (nextOnPage) void focusQuestion(nextOnPage);
    }
  };
  const place = async (stamp: PendingStamp) => {
    if (!latest.current.pdf) {
      args.notify(
        "Yerleştirmek için önce bir PDF aç. Simgeyi Defter’e kaydedip sonra kullanabilirsin.",
      );
      return;
    }
    await loadStamp(stamp.image);
    setPendingStamp(stamp);
    args.setTool("stamp");
    args.notify(
      "Yerleştirmek için PDF üzerinde tıkla. Sonra “Seç” ile taşıyıp boyutlandırabilirsin.",
    );
  };
  const saveSymbol = (stamp: PendingStamp) =>
    makeCard({
      title: stamp.content.slice(0, 70) || "Simge",
      body: "",
      image: stamp.image,
      tags: "simge",
      stamp: {
        id: crypto.randomUUID(),
        tool: "stamp",
        points: [
          [0, 0, 0.5],
          [stamp.width, stamp.height, 0.5],
        ],
        color: "#252b38",
        size: 1,
        smoothing: 0,
        pressure: false,
        opacity: 1,
        image: stamp.image,
        content: stamp.content,
        contentType: stamp.contentType,
      },
    });
  const saveSelection = async () => {
    const mark = latest.current.state.pages[
      latest.current.state.page
    ]?.marks.find((m) => m.id === selected);
    if (!mark) return;
    if (mark.image) await loadStamp(mark.image);
    const b = bounds(mark),
      padding = Math.max(4, mark.size),
      c = document.createElement("canvas");
    const scale = Math.min(3, 1500 / Math.max(b.width, b.height));
    c.width = Math.ceil((b.width + padding * 2) * scale);
    c.height = Math.ceil((b.height + padding * 2) * scale);
    const ctx = c.getContext("2d")!;
    ctx.scale(scale, scale);
    ctx.translate(padding - b.x, padding - b.y);
    drawMark(ctx, mark, false);
    makeCard({
      title: mark.content || "Çizim simgesi",
      image: c.toDataURL("image/png"),
      stamp: mark,
      tags: "simge",
    });
  };
  const region = async (
    box: { x: number; y: number; width: number; height: number },
    kind: "clip" | "question" | "inkMath",
  ) => {
    const a = latest.current;
    if (!a.pdf || !a.doc) return;
    if (kind === "inkMath") {
      const marks = (a.state.pages[a.state.page]?.marks || []).filter((m) => {
        if (m.tool !== "pen" && m.tool !== "line") return false;
        const b = bounds(m);
        return (
          b.x >= box.x - 3 &&
          b.y >= box.y - 3 &&
          b.x + b.width <= box.x + box.width + 3 &&
          b.y + b.height <= box.y + box.height + 3
        );
      });
      a.setTool("pen");
      if (!marks.length) {
        a.notify(
          "Kalemle yazdığın ifadenin tamamını kutunun içine al. Basılı PDF yazısı bu araçla okunmaz.",
        );
        return;
      }
      if (marks.length > 160) {
        a.notify("Tek seferde bir denklem seç. En fazla 160 çizgi okunabilir.");
        return;
      }
      clearLive();
      setInkCapture({ docId: a.doc.id, page: a.state.page, marks });
      return;
    }
    if (kind === "question") {
      const onPage = (a.state.study || emptyStudy()).questions.filter(
          (q) => q.page === a.state.page,
        ),
        q: Question = {
          id: crypto.randomUUID(),
          number: Math.max(0, ...onPage.map((q) => q.number)) + 1,
          page: a.state.page,
          ...box,
          source: "manual",
        };
      mutate((s) => ({
        ...s,
        mode: s.mode === "free" ? "bank" : s.mode,
        questions: [...s.questions, q].sort(questionOrder),
        active: q.id,
      }));
      a.setTool("pen");
      setTab("questions");
      setOpen(true);
      return;
    }
    try {
      const { questionImage } = await import("./recognition"),
        image = await questionImage(
          a.pdf,
          a.state.page,
          box,
          a.state.pages[a.state.page]?.marks || [],
        );
      makeCard({
        title: `Kesit · Sayfa ${a.state.page}`,
        image,
        tags: "kesit",
        docId: a.doc.id,
        docName: a.doc.name,
        page: a.state.page,
        region: box,
      });
      a.setTool("pen");
    } catch (e) {
      a.notify((e as Error).message);
    }
  };
  const pinQuestion = async (asReview = false) => {
    const s = latest.current.state.study || emptyStudy(),
      q = s.questions.find((q) => q.id === s.active);
    if (
      asReview &&
      notes.current.some(
        (c) => c.question === q?.id && c.docId === latest.current.doc?.id,
      )
    )
      return;
    if (!q) {
      args.notify("Önce bir soru seç.");
      return;
    }
    const a = latest.current;
    if (!a.pdf) return;
    try {
      const { questionImage } = await import("./recognition"),
        image = await questionImage(
          a.pdf,
          q.page,
          q,
          a.state.pages[q.page]?.marks || [],
        );
      makeCard(
        {
          docId: a.doc?.id,
          docName: a.doc?.name,
          subject: s.subject,
          title: `Soru ${q.number} · Sayfa ${q.page}`,
          image,
          question: q.id,
          page: q.page,
          region: { x: q.x, y: q.y, width: q.width, height: q.height },
          tags: asReview ? "yanlış, tekrar" : "tekrar",
        },
        !asReview,
      );
    } catch (e) {
      a.notify((e as Error).message);
    }
  };
  const removeSelected = () => {
    if (selected) {
      args.commit(
        (args.state.pages[args.state.page]?.marks || []).filter(
          (m) => m.id !== selected,
        ),
      );
      setSelected(null);
    }
  };
  const duplicate = () => {
    const mark = args.state.pages[args.state.page]?.marks.find(
      (m) => m.id === selected,
    );
    if (!mark) return;
    const clone: Mark = {
      ...mark,
      id: crypto.randomUUID(),
      points: mark.points.map((p) => [p[0] + 14, p[1] + 14, p[2]]),
      originalPoints: mark.originalPoints?.map((p) => [
        p[0] + 14,
        p[1] + 14,
        p[2],
      ]),
    };
    args.commit([...(args.state.pages[args.state.page]?.marks || []), clone]);
    setSelected(clone.id);
  };
  const restoreStroke = () => {
    const marks = args.state.pages[args.state.page]?.marks || [];
    const mark = marks.find((m) => m.id === selected);
    if (mark?.sourceInk) {
      args.commit(
        marks.flatMap((m) =>
          m.id === selected
            ? mark.sourceInk!.map((s) => ({ ...s, id: crypto.randomUUID() }))
            : [m],
        ),
      );
      setSelected(null);
      return;
    }
    args.commit(
      marks.map((m) =>
        m.id === selected && m.originalPoints
          ? {
              ...m,
              tool: "pen",
              points: m.originalPoints,
              originalPoints: undefined,
            }
          : m,
      ),
    );
  };
  const applyInk = async (
    latex: string,
    stamp: { image: string; width: number; height: number },
    capture = inkCapture,
    liveApply = false,
    isText = false,
  ) => {
    const a = latest.current;
    if (
      !capture ||
      a.doc?.id !== capture.docId ||
      a.state.page !== capture.page
    )
      throw new Error("Belge veya sayfa değişti. Alanı yeniden seç.");
    const current = a.state.pages[capture.page]?.marks || [];
    const epoch = liveEpoch.current;
    if (!capture.marks.every((original) => current.some((m) => m === original)))
      throw new Error("Seçilen çizim değişti. Alanı yeniden seç.");
    const b = inkBounds(capture.marks),
      factor = Math.min(
        Math.max(b.width, 25) / stamp.width,
        Math.max(b.height, 22) / stamp.height,
      );
    const w = stamp.width * factor,
      h = stamp.height * factor,
      x = b.x + (b.width - w) / 2,
      y = b.y + (b.height - h) / 2;
    const original =
      capture.marks[0].tool === "stamp"
        ? capture.marks[0].sourceInk
        : capture.marks;
    const mark: Mark = {
      id: crypto.randomUUID(),
      tool: "stamp",
      points: [
        [x, y, 0.5],
        [x + w, y + h, 0.5],
      ],
      image: stamp.image,
      content: latex,
      layer: capture.marks[0].layer,
      contentType: isText ? "text" : "math",
      sourceInk: original,
      color: capture.marks[0].color,
      size: 2,
      smoothing: 0,
      pressure: false,
      opacity: 1,
    };
    await loadStamp(mark.image!);
    // Check again after image decoding so a navigation/edit cannot replace other work.
    const now = latest.current;
    if (
      (liveApply && liveEpoch.current !== epoch) ||
      now.doc?.id !== capture.docId ||
      now.state.page !== capture.page ||
      now.state.pages[capture.page]?.marks !== current
    )
      throw new Error("Sayfa değişti. İşlemi tekrar başlat.");
    const ids = new Set(capture.marks.map((m) => m.id));
    now.commit([...current.filter((m) => !ids.has(m.id)), mark]);
    setInkCapture(null);
    clearLive();
    if (!liveApply) {
      setSelected(mark.id);
      now.setTool("select");
    }
    now.notify(
      isText
        ? "El yazısı metne dönüştürüldü. Ctrl+Z ile geri alabilirsin."
        : "İfade formüle dönüştürüldü. Ctrl+Z ile el yazını geri alabilirsin.",
    );
  };
  const smoothLive = () => {
    if (!live) return;
    const { capture } = live;
    const a = latest.current;
    const current = a.state.pages[capture.page]?.marks || [];
    if (
      a.doc?.id !== capture.docId ||
      a.state.page !== capture.page ||
      !capture.marks.every((mark) => current.includes(mark))
    )
      return;
    const selection = new Set(capture.marks);
    a.commit(
      current.map((mark) =>
        selection.has(mark)
          ? {
              ...mark,
              smoothing: Math.min(0.75, Math.max(0.28, mark.smoothing + 0.15)),
            }
          : mark,
      ),
    );
    clearLive();
    a.notify("El yazısı yumuşatıldı. Ctrl+Z ile geri alabilirsin.");
  };
  const applyLive = async (candidate = live) => {
    if (!candidate || applyingInk.current) return;
    applyingInk.current = true;
    const epoch = liveEpoch.current;
    try {
      const color = candidate.capture.marks[0].color;
      const stamp = candidate.text
        ? await textStamp(candidate.latex, color)
        : await formulaStamp(candidate.latex, color);
      if (epoch === liveEpoch.current) {
        await applyInk(
          candidate.latex,
          stamp,
          candidate.capture,
          true,
          candidate.text,
        );
        setLastExplanation(candidate.explanation);
        setLastFormula(
          candidate.label +
            (candidate.result !== null ? " · ≈ " + candidate.result : ""),
        );
      }
    } catch (e) {
      latest.current.notify((e as Error).message);
    } finally {
      applyingInk.current = false;
    }
  };
  const onInkStart = () => {
    if (liveMode !== "off") stopLive();
  };
  const onInk = (mark: Mark) => {
    const a = latest.current;
    if (
      liveMode === "off" ||
      !a.doc ||
      inkCapture ||
      (study.mode === "exam" && study.strictExam)
    )
      return;
    stopLive();
    setLive(null);
    setLastFormula("");
    setLastExplanation(null);
    const current = a.state.pages[a.state.page]?.marks || [];
    let group = liveInk.current.filter(
      (m) =>
        current.includes(m) && (m.layer || "first") === (mark.layer || "first"),
    );
    const b = bounds(mark);
    const start = mark.points[0],
      last = mark.points.at(-1);
    const closedOutline =
      start &&
      last &&
      Math.min(b.width, b.height) >= 32 &&
      Math.hypot(start[0] - last[0], start[1] - last[1]) <
        Math.hypot(b.width, b.height) * 0.2;
    if (
      closedOutline ||
      b.width > a.viewportWidth * 1.05 ||
      (b.width > 100 &&
        b.width > Math.max(1, b.height) * 8 &&
        (!group.length || b.width > inkBounds(group).width * 1.7))
    ) {
      liveInk.current = [];
      return;
    }
    if (group.length) {
      const old = inkBounds(group),
        gap = Math.max(24, Math.min(100, old.height * 0.9));
      if (
        b.x > old.x + old.width + gap ||
        b.x + b.width < old.x - gap ||
        b.y > old.y + old.height + gap ||
        b.y + b.height < old.y - gap ||
        group.length >= 70
      )
        group = [];
    }
    group = [...group, mark];
    liveInk.current = group;
    if (group.length < 2 && b.width < 4) return;
    const capture: InkCapture = {
      docId: a.doc.id,
      page: a.state.page,
      marks: group,
    };
    const epoch = liveEpoch.current;
    liveTimer.current = setTimeout(async () => {
      const now = latest.current;
      if (
        now.doc?.id !== capture.docId ||
        now.state.page !== capture.page ||
        !group.every((m) => now.state.pages[capture.page]?.marks.includes(m))
      )
        return;
      setLiveReading(true);
      try {
        const { readings } = await recognizeInk(group, 5);
        if (epoch !== liveEpoch.current) return;
        const firstInk = group.reduce((first, stroke) =>
          bounds(stroke).x < bounds(first).x ? stroke : first,
        );
        const firstBox = bounds(firstInk),
          wordBox = inkBounds(group);
        const start = firstInk.points[0],
          end = firstInk.points.at(-1)!;
        const initialRound =
          group.length >= 6 &&
          wordBox.width > wordBox.height * 1.8 &&
          firstBox.width > firstBox.height * 0.55 &&
          firstBox.height > wordBox.height * 0.58 &&
          Math.hypot(start[0] - end[0], start[1] - end[1]) <
            firstBox.width * 0.18;
        const pluses = visiblePluses(group);
        let word =
          readWords && !pluses.length
            ? handwritingWord(readings, group.length, initialRound)
            : null;
        const wordLike =
          readWords && !pluses.length && couldBeWord(readings, group.length);
        if (!word && wordLike && window.desktop) {
          try {
            const models = await window.desktop.tutorStatus();
            if (epoch !== liveEpoch.current) return;
            if (models.length) {
              const id = crypto.randomUUID();
              handwritingJob.current = id;
              try {
                const reply = await window.desktop.tutorAsk(id, {
                  image: inkCanvas(group).toDataURL("image/png"),
                  model: models[0],
                  mode: "transcribe",
                  note: "",
                });
                const text = reply.reading.trim();
                if (reply.readable && /^[\p{L}]{4,25}$/u.test(text))
                  word = { text, exact: false };
              } finally {
                if (handwritingJob.current === id)
                  handwritingJob.current = null;
              }
            }
          } catch {}
        }
        if (epoch !== liveEpoch.current) return;
        if (word) {
          const suggestion = {
            capture,
            latex: word.text,
            label: "El yazısı",
            result: null,
            alternatives: [],
            explanation: null,
            uncertain: !word.exact,
            text: true,
          };
          setLive(suggestion);
          return;
        }
        // Do not render failed word guesses as a formula.
        if (wordLike) return;
        let confirmedNine = false;
        let preferNine = false;
        if (
          group.length <= 2 &&
          /^[g9]$/i.test(readings[0]?.text.trim() || "")
        ) {
          preferNine =
            hasNineLoop(group) &&
            readings.some((r) => r.complete && r.text.trim() === "9");
          try {
            const { recognizeDigit } = await import("./recognition");
            const [digit, second] = await recognizeDigit(inkCanvas(group));
            if (
              digit.digit === 9 &&
              digit.confidence >= 0.88 &&
              digit.confidence - (second?.confidence ?? 0) > 0.55
            ) {
              confirmedNine = true;
              preferNine = true;
            }
          } catch {}
        }
        if (epoch !== liveEpoch.current) return;
        if (preferNine)
          readings.unshift({
            text: "9",
            score: Math.max(...readings.map((r) => r.score)) + 0.01,
            complete: true,
          });
        const chemistry = ["kimya", "biyo"].includes(study.subject);
        const carbon = group
          .slice()
          .sort((a, b) => bounds(a).x - bounds(b).x)[1];
        const box = carbon ? bounds(carbon) : null;
        const openCarbon =
          !!box &&
          box.height > 6 &&
          carbon.points.length > 5 &&
          [carbon.points[0], carbon.points.at(-1)!].every(
            (p) => p[0] > box.x + box.width * 0.58,
          ) &&
          Math.abs(carbon.points[0][1] - carbon.points.at(-1)![1]) >
            box.height * 0.55;
        const decoded = rankReadings(
          readings,
          chemistry,
          openCarbon,
          pluses.length,
        );
        if (!decoded.length && pluses.length && group.length <= 18) {
          const operands = Array.from(
            { length: pluses.length + 1 },
            () => [] as Mark[],
          );
          for (const stroke of group) {
            const box = bounds(stroke),
              center = box.x + box.width / 2;
            if (
              pluses.some(
                (x) => Math.abs(x - center) < Math.max(3, box.width * 0.34),
              )
            )
              continue;
            const i = pluses.findIndex((x) => center < x);
            operands[i < 0 ? pluses.length : i].push(stroke);
          }
          const parts: string[] = [];
          for (const strokes of operands) {
            if (!strokes.length || epoch !== liveEpoch.current) return;
            const { readings: local } = await recognizeInk(strokes, 3);
            const best = local[0];
            if (
              !best?.complete ||
              !/^\s*\d(?:[ \d]*\d)?\s*$/.test(best.text) ||
              best.score < -0.6
            )
              return;
            parts.push(best.text.replace(/\s/g, ""));
          }
          decoded.push({
            latex: parts.join("+"),
            label: "Toplama",
            complete: false,
            score: -1,
          });
        }
        const chosen = decoded[0];
        if (!chosen || (group.length <= 2 && /^[gG]$/.test(chosen.latex)))
          return;
        const { latex, label } = chosen;
        const explanation = await explainExpression(latex);
        const result =
          explanation?.title === "Sayısal işlem"
            ? explanation.result.replace(/^Sonuç: /, "")
            : null;
        const automatic =
          (confirmedNine && latex === "9") ||
          canAutoApply(chosen, decoded[1], group.length);
        if (
          epoch !== liveEpoch.current ||
          !group.every((m) =>
            latest.current.state.pages[capture.page]?.marks.includes(m),
          )
        )
          return;
        const suggestion = {
          capture,
          latex,
          label,
          result,
          alternatives: decoded,
          explanation,
          uncertain: !automatic,
        };
        setLive(suggestion);
      } catch {
      } finally {
        if (epoch === liveEpoch.current) setLiveReading(false);
      }
    }, 1250);
  };
  const answerInk = (mark: Mark) => {
    if (mark.points.length < 10) return false;
    const b = bounds(mark);
    if (
      b.width < 8 ||
      b.height < 8 ||
      b.width / b.height > 2.8 ||
      b.height / b.width > 2.6
    )
      return false;
    const [first, last] = [mark.points[0], mark.points.at(-1)!];
    if (
      Math.hypot(first[0] - last[0], first[1] - last[1]) >
      Math.max(b.width, b.height) * 0.42
    )
      return false;
    const cx = b.x + b.width / 2,
      cy = b.y + b.height / 2;
    const polygonContains = (x: number, y: number) => {
      let inside = false;
      for (
        let i = 0, j = mark.points.length - 1;
        i < mark.points.length;
        j = i++
      ) {
        const [xi, yi] = mark.points[i],
          [xj, yj] = mark.points[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
          inside = !inside;
      }
      return inside;
    };
    const found = pageQuestions.flatMap((q) =>
      (q.options || [])
        .filter((o) => polygonContains(o.x + o.width / 2, o.y + o.height / 2))
        .map((o) => ({ q, o })),
    );
    if (found.length !== 1) return false;
    const { q, o } = found[0];
    if (
      Math.abs(cx - o.x - o.width / 2) > Math.max(b.height, o.width) * 0.95 ||
      Math.abs(cy - o.y - o.height / 2) > Math.max(b.height, o.height) * 0.5
    )
      return false;
    if (b.width > o.height * 8 || b.height > o.height * 5) return false;
    clearLive();
    recordAnswer(o.letter, q);
    return true;
  };
  const editMath = () => {
    clearLive();
    const a = latest.current,
      m = a.state.pages[a.state.page]?.marks.find((m) => m.id === selected);
    if (a.doc && m?.contentType === "math" && m.content)
      setInkCapture({
        docId: a.doc.id,
        page: a.state.page,
        marks: [m],
        initial: m.content,
      });
  };
  const stopVoice = () => {
    voiceGeneration.current++;
    voice.current?.stop();
    voice.current = null;
    setVoiceOn(false);
    setVoiceStatus("Kapalı");
    setVoiceSignal({ level: 0, peak: 0, clipped: false });
    setVoicePartial("");
    voiceBusy.current = false;
  };
  const startVoice = async () => {
    if (voiceBusy.current || voiceOn) {
      stopVoice();
      return;
    }
    voiceBusy.current = true;
    const generation = ++voiceGeneration.current;
    setVoiceOn(true);
    try {
      const { VoiceControl } = await import("./voice"),
        controller = new VoiceControl();
      if (generation !== voiceGeneration.current) return;
      voice.current = controller;
      await controller.start(
        (text, confidence) => {
          if (generation !== voiceGeneration.current) return;
          setHeard(text);
          setVoiceConfidence(confidence);
          setVoicePartial("");
          const decision = resolveVoice(
            text,
            confidence,
            voiceSettingsRef.current,
          );
          setVoiceDecision(decision.reason);
          if (decision.command) {
            const modal = ["formül", "rakam", "grafik", "metin"].includes(
              decision.command,
            );
            if (modal && confidence < 0.88 && !/^atölye\s/i.test(text)) return;
            actions.current(decision.command);
          }
        },
        (status) => {
          if (generation === voiceGeneration.current) {
            if (status === "Mikrofon bağlantısı kesildi") stopVoice();
            setVoiceStatus(status);
          }
        },
        voiceSettingsRef.current,
        (signal) => {
          if (generation === voiceGeneration.current) setVoiceSignal(signal);
        },
        (text) => {
          if (generation === voiceGeneration.current) setVoicePartial(text);
        },
      );
      void refreshMicrophones();
    } catch (e) {
      if (generation !== voiceGeneration.current) return;
      stopVoice();
      setVoiceStatus("Mikrofon / model açılamadı");
      args.notify("Ses açılamadı: " + (e as Error).message);
    } finally {
      if (generation === voiceGeneration.current) voiceBusy.current = false;
    }
  };
  const launchVoice = useRef(startVoice);
  launchVoice.current = startVoice;
  useEffect(() => {
    if (!window.desktop || !voiceSettingsRef.current.autoStart) return;
    const t = setTimeout(() => {
      if (!voiceBusy.current && !voice.current) void launchVoice.current();
    }, 850);
    return () => clearTimeout(t);
  }, []);
  const command = (text: string) => {
    const c = parseCommand(text);
    if (!c) {
      args.notify("Komut tanınmadı. Örnek: kalem, silgi, geri, ileri, formül.");
      return;
    }
    execute(c);
  };
  actions.current = command;
  const execute = (c: Command) => {
    const a = latest.current;
    if (
      study.mode === "exam" &&
      study.strictExam &&
      (["formula", "digit", "graph"].includes(c.action) ||
        (c.action === "tool" && c.tool === "inkMath"))
    )
      return;
    switch (c.action) {
      case "tool":
        a.setTool(c.tool);
        break;
      case "preset":
        startExam(
          c.type,
          c.type === "TYT" ? 165 : 180,
          c.type === "TYT" ? 120 : 80,
        );
        setTab("exam");
        setOpen(true);
        break;
      case "close":
        setOpen(false);
        setFormula(null);
        setPalette(false);
        break;
      case "graph":
        setFormula("graph");
        break;
      case "text":
        setFormula("text");
        break;
      case "notebook":
        setOpen(true);
        setTab("notes");
        break;
      case "tools":
        setOpen(true);
        setTab("tools");
        break;
      case "questions":
        setOpen(true);
        setTab("questions");
        break;
      case "duplicate":
        duplicate();
        break;
      case "remove":
        removeSelected();
        break;
      case "symbol":
        saveSelection();
        break;
      case "subject":
        patchStudy({ subject: c.subject });
        break;
      case "page":
        a.go(c.number);
        break;
      case "answer":
        answer(c.answer);
        break;
      case "undo":
        a.undo();
        break;
      case "redo":
        a.redo();
        break;
      case "next":
        next(1);
        break;
      case "previous":
        next(-1);
        break;
      case "zoomIn":
        a.setState((s) => ({ ...s, zoom: Math.min(4, s.zoom + 0.15) }));
        break;
      case "zoomOut":
        a.setState((s) => ({ ...s, zoom: Math.max(0.2, s.zoom - 0.15) }));
        break;
      case "focus":
        a.setFocus((v) => !v);
        setOpen(false);
        break;
      case "night":
        a.setAppearance((v) => ({ ...v, theme: "dark", paper: "night" }));
        break;
      case "save":
        Promise.all([a.persist(), flush()])
          .then(() => a.notify("Çalışman ve defterin kaydedildi."))
          .catch((e) => a.notify(e.message));
        break;
      case "formula":
        setFormula("math");
        break;
      case "digit":
        setFormula("digit");
        break;
      case "note":
        makeCard();
        break;
      case "bank":
        mode("bank");
        break;
      case "exam":
        mode("exam");
        break;
      case "free":
        mode("free");
        break;
      case "scan":
        scan();
        break;
      case "pause": {
        const e = a.state.study?.exam;
        if (e) patchExam({ remaining: remainingExam(e), deadline: null });
        break;
      }
      case "resume": {
        const e = a.state.study?.exam;
        if (e && !e.finished)
          patchExam({ deadline: Date.now() + e.remaining * 1000 });
        break;
      }
      case "stopVoice":
        stopVoice();
        break;
      case "review":
      case "wrong":
      case "done":
        mutate((s) => ({
          ...s,
          questions: s.questions.map((q) =>
            q.id === s.active
              ? {
                  ...q,
                  status:
                    c.action === "review"
                      ? "review"
                      : c.action === "wrong"
                        ? "wrong"
                        : "done",
                }
              : q,
          ),
        }));
        break;
      case "clip":
        a.setTool("clip");
        break;
      case "select":
        a.setTool("select");
        break;
    }
  };
  const jumpCard = async (card: NoteCard) => {
    if (!card.docId) return;
    args.showPdf();
    setOpen(false);
    if (latest.current.doc?.id !== card.docId) {
      await args.open(card.docId);
      await new Promise(requestAnimationFrame);
      if (latest.current.doc?.id !== card.docId) return;
    }
    args.go(card.page || 1);
    const question = latest.current.state.study?.questions.find(
      (item) => item.id === card.question && item.page === card.page,
    );
    const region = card.region ?? question;
    setSourceRegion(
      region ? { docId: card.docId, page: card.page || 1, region } : null,
    );
  };
  const backupNotes = async (passphrase?: string) => {
    try {
      await flush();
      if (await window.desktop?.backupNotebook(cards, passphrase))
        args.notify("Defter yedeği kaydedildi.");
    } catch (e) {
      args.notify((e as Error).message);
    }
  };
  const restoreNotes = async (passphrase?: string) => {
    try {
      const data = await window.desktop?.restoreNotebook(passphrase);
      if (!data) return;
      setCards((old) => {
        const map = new Map(old.map((c) => [c.id, c]));
        for (const c of data) {
          const existing = map.get(c.id);
          if (existing && JSON.stringify(existing) !== JSON.stringify(c)) {
            const clone = {
              ...c,
              id: crypto.randomUUID(),
              title: c.title + " (yedek)",
            };
            map.set(clone.id, clone);
          } else map.set(c.id, c);
        }
        return [...map.values()];
      });
      args.notify("Yedekteki notlar defterine eklendi.");
    } catch (e) {
      args.notify((e as Error).message);
    }
  };
  const bulkWrong = async (numbers: number[], errorReason: string) => {
    const a = latest.current,
      study = a.state.study,
      exam = study?.exam,
      doc = a.doc;
    if (!exam?.finished || !doc || !ready.current) return;
    const entries = wrongEntries(exam).filter((e) => numbers.includes(e.n));
    const cardsToAdd: NoteCard[] = [];
    for (const e of entries) {
      const hits =
        study?.questions.filter(
          (q) =>
            q.number === e.n &&
            (q.source === "manual" || study.verifiedScans?.includes(q.page)),
        ) || [];
      const anchor = hits.length === 1 ? hits[0] : undefined;
      const at = Date.now();
      const previous = notes.current.find(
        (c) =>
          c.docId === doc.id && (anchor ? c.question === anchor.id : false),
      );
      if (
        previous?.attempts?.some((t) => t.examId === exam.id) ||
        notes.current.some(
          (c) =>
            c.docId === doc.id &&
            c.title === `Deneme · Soru ${e.n}` &&
            c.attempts?.some((t) => t.examId === exam.id),
        )
      )
        continue;
      let image: string | undefined;
      if (anchor && a.pdf) {
        try {
          const { questionImage } = await import("./recognition");
          image = await questionImage(
            a.pdf,
            anchor.page,
            anchor,
            a.state.pages[anchor.page]?.marks || [],
          );
        } catch {}
      }
      const base: NoteCard = previous || {
        id: crypto.randomUUID(),
        title: `Deneme · Soru ${e.n}`,
        body: "",
        tags: "yanlış, tekrar",
        subject: study?.subject || "mat",
        docId: doc.id,
        docName: doc.name,
        question: anchor?.id,
        page: anchor?.page,
        createdAt: at,
        dueAt: at,
        reviews: 0,
      };
      cardsToAdd.push({
        ...base,
        image: image || base.image,
        errorReason: errorReason || base.errorReason,
        dueAt: at,
        attempts: [
          ...(base.attempts || []),
          { at, selected: e.chosen, expected: e.answer, examId: exam.id },
        ],
      });
    }
    if (cardsToAdd.length)
      setCards((old) => [
        ...cardsToAdd,
        ...old.filter((c) => !cardsToAdd.some((n) => n.id === c.id)),
      ]);
    a.notify(
      cardsToAdd.length
        ? `${cardsToAdd.length} yanlış tekrar kuyruğuna aktarıldı.`
        : "Seçilen yanlışlar zaten defterde.",
    );
  };
  const quickNote = cards.find((c) => c.tags === "çalışma-cebi" && !c.docId);
  const writeQuickNote = (body: string) => {
    if (!ready.current) return;
    setCards((old) => {
      const existing = old.find((c) => c.tags === "çalışma-cebi" && !c.docId);
      if (existing)
        return old.map((c) => (c.id === existing.id ? { ...c, body } : c));
      const now = Date.now();
      return [
        ...old,
        {
          id: crypto.randomUUID(),
          title: "Çalışma notum",
          body,
          subject: "mat",
          tags: "çalışma-cebi",
          createdAt: now,
          dueAt: now,
          reviews: 0,
        },
      ];
    });
  };
  return {
    bulkWrong,
    reportError: args.notify,
    practice,
    setPractice,
    quickNote,
    writeQuickNote,
    editLive: () => {
      if (live) {
        const c = { ...live.capture, initial: live.latex };
        clearLive();
        setInkCapture(c);
      }
    },
    lastFormula,
    lastExplanation,
    chooseReading: async (latex: string) => {
      const current = live,
        choice = current?.alternatives.find((a) => a.latex === latex);
      if (!current || !choice) return;
      const explanation = await explainExpression(latex);
      setLive((old) =>
        old?.capture === current.capture
          ? {
              ...old,
              latex,
              label: choice.label,
              uncertain: true,
              explanation,
              result:
                explanation?.title === "Sayısal işlem"
                  ? explanation.result.replace(/^Sonuç: /, "")
                  : null,
            }
          : old,
      );
    },
    live,
    liveMode,
    setLiveMode,
    readWords,
    setReadWords,
    liveReading,
    onInkStart,
    onInk,
    applyLive,
    smoothLive,
    clearLive,
    answerInk,
    voiceSettings,
    patchVoice,
    microphones,
    voiceSignal,
    voiceDecision,
    voicePartial,
    voiceConfidence,
    voiceKey,
    inkCapture,
    setInkCapture,
    applyInk,
    editMath,
    canEditMath: !!args.state.pages[args.state.page]?.marks.find(
      (m) => m.id === selected && m.contentType === "math",
    ),
    open,
    setOpen,
    tab,
    setTab,
    formula,
    setFormula,
    pendingStamp,
    setPendingStamp,
    selected,
    setSelected,
    dash,
    setDash,
    fill,
    setFill,
    smart,
    setSmart,
    cards,
    setCards,
    notesReady,
    markdown,
    noteId,
    setNoteId,
    noteQuery,
    setNoteQuery,
    scanProgress,
    voiceStatus,
    voiceOn,
    heard,
    palette,
    setPalette,
    commandText,
    setCommandText,
    study,
    activeQuestion,
    pageQuestions,
    exam,
    clock,
    patchStudy,
    makeCard,
    patchCard,
    focusQuestion,
    scan: () => scan(),
    bookScan,
    scanRange: (first: number, last: number) => scan(false, [first, last]),
    stopBookScan: () => {
      stopScan.current = true;
    },
    pageCount: args.pdf?.numPages || 0,
    next,
    mode,
    patchExam,
    startExam,
    answer,
    place,
    saveSymbol,
    saveSelection,
    region,
    pinQuestion: () => void pinQuestion(),
    flagQuestion: (status: Question["status"]) => {
      if (!activeQuestion) return;
      mutate((s) => ({
        ...s,
        questions: s.questions.map((q) =>
          q.id === activeQuestion.id ? { ...q, status } : q,
        ),
      }));
      if (status === "wrong") void pinQuestion(true);
    },
    removeSelected,
    duplicate,
    restoreStroke,
    canRestore: !!args.state.pages[args.state.page]?.marks.find(
      (m) => m.id === selected && (m.originalPoints || m.sourceInk),
    ),
    startVoice,
    stopVoice,
    command,
    jumpCard,
    sourceRegion,
    clearSourceRegion: () => setSourceRegion(null),
    backupNotes,
    restoreNotes,
    notesDirty: () => ready.current && notes.current !== savedCards.current,
    flush,
  };
}
export type StudyDesk = ReturnType<typeof useStudyDesk>;
