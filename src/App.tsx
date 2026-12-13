import { useCallback, useEffect, useRef, useState } from "react";
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
} from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  BookOpen,
  Plus,
  FolderOpen,
  PenLine,
  Highlighter,
  Eraser,
  Minus,
  Square,
  Circle,
  Hand,
  Undo2,
  Redo2,
  Download,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Maximize,
  Bookmark,
  Check,
  X,
  Clock3,
  Play,
  Pause,
  RotateCcw,
  PanelLeftClose,
  Settings2,
  ArrowUpRight,
  FileText,
  HelpCircle,
  ShieldCheck,
  CircleAlert,
  CheckCheck,
  Coffee,
  Focus,
  Archive,
  Upload,
  Search,
  Moon,
  Scan,
  StickyNote,
  RectangleVertical,
} from "lucide-react";
import ComfortPanel, { useAppearance, appearanceStyle } from "./comfort";
import ToolStrip from "./ToolStrip";
import { EditHistory } from "./history";
import { displayColor } from "./drawing";
import { useStudyDesk } from "./useStudyDesk";
import StudyPanel, { StudyBar, QuickStudy } from "./StudyPanel";
import StitchWorkspace, { type StudioScreen } from "./StitchWorkspace";
import TutorPanel, { type TutorSelection } from "./TutorPanel";
import { renderTutorArea, type TutorArea } from "./tutorCrop";
import ReviewRun from "./ReviewRun";
import { reviewQueue, remainingTaskSeconds } from "./workspace";
import LearningPanel from "./LearningPanel";
import { useLearning } from "./useLearning";
import { examScore, inferStudy } from "./study";
import PageCanvas from "./Board";
import Thumbnail from "./Thumbnail";
import { type PdfHit } from "./pdfText";
import { exportAnnotated } from "./export";
import type { DocState, Mark, Meta, PageData, Tool } from "./types";
GlobalWorkerOptions.workerSrc = workerUrl;
const emptyPage = (): PageData => ({ marks: [], note: "", flag: "" });
const emptyState = (): DocState => ({
  version: 1,
  page: 1,
  pageCount: 0,
  pages: {},
  zoom: 1,
  minutes: 0,
});
const colors = [
  "#252b38",
  "#6754cf",
  "#2e72d2",
  "#dd5359",
  "#eaa32c",
  "#38a17a",
  "#f5cf42",
  "#ef87b5",
];
const tools: { id: Tool; name: string; key: string; icon: typeof PenLine }[] = [
  { id: "pen", name: "Kalem", key: "P", icon: PenLine },
  { id: "highlighter", name: "Fosforlu kalem", key: "H", icon: Highlighter },
  { id: "eraser", name: "Çizgi silgisi", key: "E", icon: Eraser },
  { id: "line", name: "Düz çizgi", key: "L", icon: Minus },
  { id: "rect", name: "Dikdörtgen", key: "R", icon: Square },
  { id: "ellipse", name: "Elips", key: "O", icon: Circle },
  { id: "hand", name: "Sayfayı taşı", key: "V", icon: Hand },
  { id: "select", name: "Seç", key: "S", icon: Hand },
  { id: "arrow", name: "Ok", key: "A", icon: Minus },
  { id: "triangle", name: "Üçgen", key: "T", icon: Square },
  { id: "clip", name: "Kes", key: "C", icon: Square },
  { id: "inkMath", name: "El yazısını dönüştür", key: "M", icon: PenLine },
];
function Button({
  icon: Icon,
  label,
  onClick,
  active = false,
  disabled = false,
  caption,
}: {
  icon: typeof Plus;
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  caption?: string;
}) {
  return (
    <button
      className={`icon-button ${caption ? "labeled-button" : ""} ${active ? "active" : ""}`}
      onClick={onClick}
      title={label}
      aria-label={label}
      disabled={disabled}
    >
      <Icon size={18} />
      {caption && <span>{caption}</span>}
    </button>
  );
}
export default function App() {
  const [appearance, setAppearance] = useAppearance();
  const [comfortOpen, setComfortOpen] = useState(false);
  const [studioScreen, setStudioScreen] = useState<StudioScreen>("masa");
  const [inspector, setInspector] = useState<"pen" | "notes" | "timer">("pen");
  const [library, setLibrary] = useState<Meta[]>([]),
    [doc, setDoc] = useState<Meta | null>(null),
    [pdf, setPdf] = useState<PDFDocumentProxy | null>(null),
    [state, setState] = useState<DocState>(emptyState);
  const bytes = useRef<Uint8Array>(new Uint8Array()),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [saveStatus, setSaveStatus] = useState("Kaydedildi");
  const [tool, setTool] = useState<Tool>("pen"),
    [color, setColor] = useState(colors[1]),
    [highlightColor, setHighlightColor] = useState("#f5cf42"),
    [penSize, setPenSize] = useState(2.4),
    [highlightSize, setHighlightSize] = useState(18),
    [opacity, setOpacity] = useState(0.35),
    [smoothing, setSmoothing] = useState(0),
    [pressure, setPressure] = useState(false);
  const [left, setLeft] = useState(true),
    [right, setRight] = useState(false),
    [focus, setFocus] = useState(false),
    [help, setHelp] = useState(false),
    [sideTab, setSideTab] = useState<"pages" | "marked" | "library">("pages");
  const [seconds, setSeconds] = useState(25 * 60),
    [running, setRunning] = useState(false),
    [timerMode, setTimerMode] = useState(25),
    [query, setQuery] = useState(""),
    [searchResults, setSearchResults] = useState<PdfHit[]>([]),
    [searchOcr, setSearchOcr] = useState(false),
    [searching, setSearching] = useState(false);
  const [pageInput, setPageInput] = useState("1"),
    [viewportWidth, setViewportWidth] = useState(800),
    [pageSize, setPageSize] = useState<[number, number]>([595, 842]);
  const workspace = useRef<HTMLDivElement>(null),
    fileInput = useRef<HTMLInputElement>(null),
    [historyVersion, setHistoryVersion] = useState(0);
  const history = useRef(new EditHistory());
  const studyFlush = useRef<() => Promise<void>>(async () => {});
  const [allPage, setAllPage] = useState<{ id: string; page: number } | null>(
    null,
  );
  const pageSelected =
    !!allPage && allPage.id === doc?.id && allPage.page === state.page;
  useEffect(() => {
    setAllPage(null);
  }, [doc?.id, state.page]);
  const studyActions = useRef({
    selectPage: (): boolean => false,
    copyPage: (): boolean => false,
    quickAnswer: (_digit: string): boolean => false,
    next: () => {},
    previous: () => {},
    escape: () => {},
    voice: () => {},
    palette: () => {},
    remove: () => {},
    duplicate: () => {},
  });
  const current = useRef({ doc, state, pdf });
  current.current = { doc, state, pdf };
  const latestSaved = useRef(""),
    saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    pendingSave = useRef<Promise<unknown>>(Promise.resolve());
  const searchToken = useRef(0);
  const documentJob = useRef<string | null>(null);
  const [documentReply, setDocumentReply] = useState<
    | {
        text: string;
        sources: PdfHit[];
      }[]
    | null
  >(null);
  const [indexProgress, setIndexProgress] = useState("");
  const stopDocumentJob = () => {
    if (documentJob.current)
      void window.desktop?.tutorCancel(documentJob.current).catch(() => {});
    documentJob.current = null;
  };
  const openToken = useRef(0);
  const studyRemainder = useRef(0);
  const notify = useCallback((s: string) => setMessage(s), []);
  const learning = useLearning(notify);
  const [learningOpen, setLearningOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [todayOpen, setTodayOpen] = useState(false);
  const [tutor, setTutor] = useState<TutorSelection | null>(null);
  const tutorEpoch = useRef(0);
  const learningFlush = useRef(learning.flush);
  learningFlush.current = learning.flush;
  useEffect(() => {
    let active = true;
    const desktop = window.desktop;
    const unsubscribe = desktop?.onStartupWarning(notify);
    void desktop
      ?.startupWarning()
      .then((value) => {
        if (active && value) notify(value);
      })
      .catch(() => {});
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [notify]);
  const loadLibrary = useCallback(async () => {
    if (window.desktop) setLibrary(await window.desktop.list());
  }, []);
  useEffect(() => {
    loadLibrary().catch((e) => notify(e.message));
  }, [loadLibrary, notify]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 6500);
    return () => clearTimeout(t);
  }, [message]);
  const persist = useCallback(async () => {
    clearTimeout(saveTimer.current);
    const { doc, state } = current.current;
    if (!doc || !window.desktop) return;
    const saveState = { ...state, history: history.current.snapshot() };
    const serialized = JSON.stringify(saveState);
    if (latestSaved.current === doc.id + serialized) {
      setSaveStatus("Kaydedildi");
      return;
    }
    setSaveStatus("Kaydediliyor");
    const job = pendingSave.current
      .catch(() => {})
      .then(() => window.desktop!.save(doc.id, saveState));
    pendingSave.current = job;
    try {
      await job;
      if (current.current.doc?.id === doc.id) {
        latestSaved.current = doc.id + serialized;
        setSaveStatus("Kaydedildi");
      }
    } catch (e) {
      setSaveStatus("Kayıt hatası");
      notify(
        "Otomatik kayıt başarısız. Yedek alarak çalışmanı koru. " +
          (e as Error).message,
      );
      throw e;
    }
  }, [notify]);
  useEffect(() => {
    if (!doc) return;
    setSaveStatus("Kaydediliyor");
    saveTimer.current = setTimeout(() => {
      persist().catch(() => {});
    }, 400);
    return () => clearTimeout(saveTimer.current);
  }, [doc, state, persist]);
  useEffect(() => {
    const handler = () => {
      persist().catch(() => {});
      studyFlush.current().catch(() => {});
    };
    window.addEventListener("beforeunload", handler);
    const off = window.desktop?.onClosing?.(async () => {
      await persist();
      await studyFlush.current();
      await learningFlush.current();
      await window.desktop?.setAppearance?.(appearance);
    });
    return () => {
      window.removeEventListener("beforeunload", handler);
      off?.();
    };
  }, [persist, appearance]);
  const open = useCallback(
    async (id: string) => {
      if (!window.desktop) return;
      const token = ++openToken.current;
      setBusy(true);
      searchToken.current++;
      setSearching(false);
      try {
        await persist();
        await pendingSave.current;
        const data = await window.desktop.load(id);
        if (token !== openToken.current) return;
        const source = data.bytes.slice();
        const next = await getDocument({
          data: data.bytes.slice(),
          cMapUrl: new URL("./cmaps/", location.href).href,
          cMapPacked: true,
          standardFontDataUrl: new URL("./standard_fonts/", location.href).href,
          wasmUrl: new URL("./wasm/", location.href).href,
        }).promise;
        if (token !== openToken.current) {
          await next.loadingTask.destroy();
          return;
        }
        const restored = {
          ...emptyState(),
          ...data.state,
          pageCount: next.numPages,
        };
        restored.page = Math.min(Math.max(restored.page, 1), next.numPages);
        restored.zoom = Math.min(4, Math.max(0.2, restored.zoom));
        if (!data.state?.study) restored.study = inferStudy(data.meta.name);
        else if (!restored.study?.scanConfigured)
          restored.study = {
            ...restored.study!,
            autoQuestions: true,
            scanConfigured: true,
          };
        const old = current.current.pdf;
        bytes.current = source;
        history.current = new EditHistory();
        history.current.load(restored.history, next.numPages);
        delete restored.history;
        latestSaved.current = "";
        setPdf(next);
        setDoc(data.meta);
        setStudioScreen("pdf");
        setTodayOpen(true);
        setState(restored);
        setHistoryVersion((v) => v + 1);
        stopDocumentJob();
        setDocumentReply(null);
        setSearchResults([]);
        setQuery("");
        setSideTab("pages");
        await loadLibrary();
        if (old) await old.loadingTask.destroy();
      } catch (e) {
        if (token === openToken.current)
          notify("PDF açılamadı: " + (e as Error).message);
      } finally {
        if (token === openToken.current) setBusy(false);
      }
    },
    [persist, loadLibrary, notify],
  );
  const importPdf = async () => {
    if (!window.desktop) {
      notify("Masaüstü uygulamasını yks-atolye.exe ile aç.");
      return;
    }
    try {
      const id = await window.desktop.openPdf();
      if (id) await open(id);
    } catch (e) {
      notify((e as Error).message);
    }
  };
  const sample = async (pack?: File) => {
    if (!window.desktop) return;
    setBusy(true);
    try {
      if (pack && pack.size > 512_000)
        throw new Error("Soru paketinin boyutu 512 KB’yi geçemez.");
      const { demoPdf, readQuestionPack } = await import("./demo");
      await openSource(
        await window.desktop.importPdf(
          pack
            ? pack.name.replace(/\.json$/i, "") + ".pdf"
            : "Atölye · Özgün örnek sorular.pdf",
          await demoPdf(pack ? readQuestionPack(await pack.text()) : undefined),
        ),
      );
    } catch (e) {
      notify((e as Error).message);
      setBusy(false);
    }
  };
  const updatePage = useCallback((patch: Partial<PageData>) => {
    const s = current.current.state,
      before = s.pages[s.page] || emptyPage(),
      after = { ...before, ...patch };
    const kind = "marks" in patch ? "marks" : "note" in patch ? "note" : "flag";
    if (
      before.marks === after.marks &&
      before.note === after.note &&
      before.flag === after.flag
    )
      return;
    history.current.record(s.page, before, after, kind);
    setState((v) => ({ ...v, pages: { ...v.pages, [s.page]: after } }));
    setHistoryVersion((v) => v + 1);
  }, []);
  const commit = useCallback(
    (marks: Mark[]) => {
      updatePage({ marks });
    },
    [updatePage],
  );
  const undo = useCallback(() => {
    const edit = history.current.undo();
    if (!edit) return;
    setState((s) => ({
      ...s,
      page: edit.page,
      pages: { ...s.pages, [edit.page]: edit.before },
    }));
    if (edit.kind !== "marks") {
      setRight(true);
      setInspector("notes");
    }
    if (edit.page !== current.current.state.page)
      workspace.current?.scrollTo({ top: 0, left: 0 });
    setHistoryVersion((v) => v + 1);
  }, []);
  const redo = useCallback(() => {
    const edit = history.current.redo();
    if (!edit) return;
    setState((s) => ({
      ...s,
      page: edit.page,
      pages: { ...s.pages, [edit.page]: edit.after },
    }));
    if (edit.kind !== "marks") {
      setRight(true);
      setInspector("notes");
    }
    if (edit.page !== current.current.state.page)
      workspace.current?.scrollTo({ top: 0, left: 0 });
    setHistoryVersion((v) => v + 1);
  }, []);
  const pageTrail = useRef<{
    docId: string | undefined;
    back: { page: number; zoom: number }[];
    forward: { page: number; zoom: number }[];
  }>({ docId: undefined, back: [], forward: [] });
  const go = useCallback((n: number, record = true) => {
    const currentDoc = current.current.doc?.id,
      before = current.current.state;
    const trail = pageTrail.current;
    if (trail.docId !== currentDoc)
      pageTrail.current = { docId: currentDoc, back: [], forward: [] };
    const currentTrail = pageTrail.current;
    if (
      record &&
      currentDoc &&
      Math.min(Math.max(1, n), before.pageCount || 1) !== before.page
    ) {
      currentTrail.back.push({ page: before.page, zoom: before.zoom });
      if (currentTrail.back.length > 60) currentTrail.back.shift();
      currentTrail.forward = [];
    }
    setState((s) => {
      const page = Math.min(Math.max(1, n), s.pageCount || 1);
      const study = s.study;
      if (!study) return { ...s, page };
      const questions = study.questions.filter(
        (q) =>
          q.page === page &&
          (q.source === "manual" || study.verifiedScans?.includes(page)),
      );
      const active =
        questions.find((q) => q.id === study.active)?.id ??
        questions[0]?.id ??
        null;
      return { ...s, page, study: { ...study, active } };
    });
    workspace.current?.scrollTo({ top: 0, left: 0 });
  }, []);
  const visitPage = useCallback(
    (backwards: boolean) => {
      const currentDoc = current.current.doc?.id,
        trail = pageTrail.current;
      if (!currentDoc || trail.docId !== currentDoc) return;
      const point = (backwards ? trail.back : trail.forward).pop();
      if (!point) return;
      (backwards ? trail.forward : trail.back).push({
        page: current.current.state.page,
        zoom: current.current.state.zoom,
      });
      go(point.page, false);
      setState((old) => ({ ...old, zoom: point.zoom }));
    },
    [go],
  );
  useEffect(() => {
    setPageInput(String(state.page));
  }, [state.page]);
  useEffect(() => {
    const el = workspace.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) =>
      setViewportWidth(entries[0].contentRect.width),
    );
    observer.observe(el);
    const zoomWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setState((s) => ({
        ...s,
        zoom: Math.min(
          4,
          Math.max(0.2, s.zoom + (e.deltaY > 0 ? -0.08 : 0.08)),
        ),
      }));
    };
    el.addEventListener("wheel", zoomWheel, { passive: false });
    return () => {
      observer.disconnect();
      el.removeEventListener("wheel", zoomWheel);
    };
  }, [doc, left, right, focus, todayOpen]);
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const editing =
        target.isContentEditable ||
        target.matches(
          "textarea, input:not([type=range]):not([type=color]):not([type=checkbox]):not([type=button]), select",
        );
      const note = target.id === "page-note";
      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.code === "KeyK" || e.key.toLowerCase() === "k")) {
        e.preventDefault();
        studyActions.current.palette();
        return;
      }
      if (e.key === "F8") {
        e.preventDefault();
        studyActions.current.voice();
        return;
      }
      if (
        mod &&
        (e.code === "KeyZ" || e.key.toLowerCase() === "z") &&
        (!editing || note)
      ) {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
        return;
      }
      if (
        mod &&
        (e.code === "KeyY" || e.key.toLowerCase() === "y") &&
        (!editing || note)
      ) {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        persist().catch(() => {});
        return;
      }
      if (mod && e.key.toLowerCase() === "o") {
        e.preventDefault();
        fileInput.current?.click();
        return;
      }
      if (mod && (e.key === "+" || e.key === "=" || e.key === "-")) {
        e.preventDefault();
        setState((s) => ({
          ...s,
          zoom: Math.min(
            4,
            Math.max(0.2, s.zoom + (e.key === "-" ? -0.15 : 0.15)),
          ),
        }));
        return;
      }
      if (e.key === "Escape") {
        setFocus(false);
        setHelp(false);
        setLearningOpen(false);
        setReviewOpen(false);
        tutorEpoch.current++;
        setTutor(null);
        setTool((t) => (t === "aiRegion" ? "pen" : t));
        setComfortOpen(false);
        studyActions.current.escape();
      }
      if (e.key === "F11") {
        e.preventDefault();
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen().catch(() => {});
        return;
      }
      if (editing || target.closest('[role="dialog"]')) return;
      if (
        mod &&
        (e.code === "KeyA" || e.key.toLowerCase() === "a") &&
        studyActions.current.selectPage()
      ) {
        e.preventDefault();
        return;
      }
      if (
        mod &&
        (e.code === "KeyC" || e.key.toLowerCase() === "c") &&
        studyActions.current.copyPage()
      ) {
        e.preventDefault();
        return;
      }
      if (
        !mod &&
        !e.altKey &&
        !e.repeat &&
        /^[1-5]$/.test(e.key) &&
        studyActions.current.quickAnswer(e.key)
      ) {
        e.preventDefault();
        return;
      }
      if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        visitPage(e.key === "ArrowLeft");
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && !mod) {
        e.preventDefault();
        studyActions.current.remove();
        return;
      }
      if (mod && (e.code === "KeyD" || e.key.toLowerCase() === "d")) {
        e.preventDefault();
        studyActions.current.duplicate();
        return;
      }
      if (
        target.matches(
          "input[type=range], input[type=color], input[type=checkbox]",
        )
      )
        return;
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        if (
          current.current.state.study?.mode &&
          current.current.state.study.mode !== "free"
        )
          studyActions.current.next();
        else go(current.current.state.page + 1);
      }
      if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        if (
          current.current.state.study?.mode &&
          current.current.state.study.mode !== "free"
        )
          studyActions.current.previous();
        else go(current.current.state.page - 1);
      }
      if (!mod) {
        const t = tools.find(
          (t) => t.key.toLowerCase() === e.key.toLowerCase(),
        );
        if (t) setTool(t.id);
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [undo, redo, persist, go, visitPage]);
  useEffect(() => {
    if (!running) return;
    let previous = Date.now(),
      remaining = seconds;
    const tick = setInterval(() => {
      const now = Date.now(),
        delta = Math.floor((now - previous) / 1000);
      if (delta < 1) return;
      previous += delta * 1000;
      const elapsed = Math.min(delta, remaining);
      remaining -= elapsed;
      setSeconds(remaining);
      if (remaining === 0) {
        setRunning(false);
        notify(
          timerMode === 5
            ? "Mola bitti. Hazırsan çalışmaya devam!"
            : "Süre tamamlandı. Bir nefes molası ver!",
        );
      }
      if (timerMode !== 5) studyRemainder.current += elapsed;
      if (studyRemainder.current >= 60) {
        const add = Math.floor(studyRemainder.current / 60);
        studyRemainder.current %= 60;
        setState((s) => ({ ...s, minutes: s.minutes + add }));
      }
    }, 1000);
    return () => clearInterval(tick);
  }, [running, notify, timerMode]);
  const exportPdf = async () => {
    if (!pdf || !doc || !window.desktop) return;
    setBusy(true);
    try {
      await persist();
      const result = await exportAnnotated(bytes.current, state, pdf);
      if (await window.desktop.exportPdf(doc.name, result))
        notify(
          "İşaretli PDF kaydedildi. Çizgiler vektör, formül ve görseller yüksek çözünürlükte korundu.",
        );
    } catch (e) {
      notify("PDF dışa aktarılamadı: " + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const extractPages = async (range: string) => {
    if (!pdf || !doc || !window.desktop || busy) return;
    const match = range.trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    const from = Number(match?.[1]),
      to = Number(match?.[2] || match?.[1]);
    const numbers =
      range === "flagged"
        ? Object.entries(state.pages)
            .filter(
              ([, page]) => page.flag === "wrong" || page.flag === "review",
            )
            .map(([number]) => Number(number))
            .filter((n) => n >= 1 && n <= state.pageCount)
            .sort((a, b) => a - b)
        : match && from >= 1 && to >= from && to <= state.pageCount
          ? Array.from({ length: to - from + 1 }, (_, i) => from + i)
          : [];
    if (!numbers.length) {
      notify(
        range === "flagged"
          ? "Tekrar veya yanlış işaretli sayfa bulunamadı."
          : "Geçerli bir aralık yaz. Örnek 3-8.",
      );
      return;
    }
    const picks = new Set(numbers);
    setBusy(true);
    try {
      const { PDFDocument } = await import("pdf-lib");
      const selected = {
        ...state,
        pages: Object.fromEntries(
          Object.entries(state.pages).filter(([number]) =>
            picks.has(Number(number)),
          ),
        ),
      };
      const annotated = await PDFDocument.load(
        await exportAnnotated(bytes.current, selected, pdf),
      );
      const output = await PDFDocument.create();
      for (const page of await output.copyPages(
        annotated,
        numbers.map((page) => page - 1),
      ))
        output.addPage(page);
      await window.desktop.exportPdf(
        doc.name.replace(/\.pdf$/i, "") +
          (range === "flagged" ? " - tekrar paketi" : `-${from}-${to}`) +
          ".pdf",
        await output.save(),
      );
    } catch (e) {
      notify("Sayfalar çıkarılamadı. " + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const backup = async () => {
    if (!doc || !window.desktop) return;
    try {
      await persist();
      if (
        await window.desktop.backup(doc.id, {
          ...state,
          history: history.current.snapshot(),
        })
      )
        notify("PDF, çizimler ve notlar .yks yedeğine kaydedildi.");
    } catch (e) {
      notify("Yedek alınamadı: " + (e as Error).message);
    }
  };
  const restore = async () => {
    if (!window.desktop) return;
    try {
      await persist();
      const id = await window.desktop.restore();
      if (id) await open(id);
    } catch (e) {
      notify("Yedek açılamadı: " + (e as Error).message);
    }
  };
  const ingestFile = async (file?: File) => {
    if (!file || !window.desktop) return;
    if (!/\.pdf$/i.test(file.name)) {
      notify("Lütfen bir PDF dosyası seç.");
      return;
    }
    try {
      setBusy(true);
      await open(
        await window.desktop.importPdf(
          file.name,
          new Uint8Array(await file.arrayBuffer()),
        ),
      );
    } catch (e) {
      setBusy(false);
      notify((e as Error).message);
    }
  };
  const search = async (mode: "literal" | "semantic" | "ask" = "literal") => {
    if (!pdf || !doc || !query.trim()) return;
    const token = ++searchToken.current,
      source = pdf,
      id = doc.id;
    const active = () =>
      token === searchToken.current && current.current.pdf === source;
    const term = query.toLocaleLowerCase("tr").trim();
    setSearching(true);
    setIndexProgress("");
    setSearchResults([]);
    setDocumentReply(null);
    const hits: PdfHit[] = [];
    let failures = 0;
    const request = async <T,>(run: (id: string) => Promise<T>) => {
      const job = crypto.randomUUID();
      documentJob.current = job;
      try {
        return await run(job);
      } finally {
        if (documentJob.current === job) documentJob.current = null;
      }
    };
    try {
      const desktop = window.desktop!;
      const status =
        mode === "literal" ? null : await desktop.documentModelStatus();
      if (!active()) return;
      if (mode === "semantic" && !status?.embedding)
        throw new Error(
          "Anlamla arama için Ollama’da paraphrase-multilingual modelini indir.",
        );
      if (mode === "ask" && !status?.models.length)
        throw new Error(
          "Belge yanıtı için Ollama’da qwen2.5:3b modelini indir.",
        );
      const { indexedPage, pdfHits, evidenceScore } = await import("./pdfText");
      for (let page = 1; page <= source.numPages && active(); page++) {
        try {
          const { paragraphs, ocr } = await indexedPage(
            source,
            id,
            page,
            searchOcr,
          );
          if (!active()) return;
          if (mode === "literal") {
            hits.push(
              ...pdfHits(paragraphs, page, term, ocr).slice(
                0,
                160 - hits.length,
              ),
            );
            if (hits.length >= 160) break;
          } else
            paragraphs.forEach((text, i) => {
              if (text.length >= 12)
                hits.push({ page, paragraph: i + 1, text, ocr });
            });
        } catch {
          failures++;
        }
        if (page % 8 === 0)
          setIndexProgress(`Metin · ${page}/${source.numPages}`);
      }
      if (!active()) return;
      let results = hits;
      if (status?.embedding && results.length) {
        const { rankSemantic } = await import("./semanticSearch");
        const pages = new Set(hits.map((hit) => hit.page)).size;
        results = await rankSemantic(
          hits,
          query,
          id,
          status.embedding,
          (texts) => request((job) => desktop.embedDocument(job, texts)),
          active,
          (done) => setIndexProgress(`Anlam dizini · ${done}/${pages}`),
        );
      } else if (mode === "ask") {
        results = hits
          .map((hit) => ({ hit, score: evidenceScore(hit.text, term) }))
          .filter((item) => item.score)
          .sort((a, b) => b.score - a.score)
          .map((item) => item.hit);
      }
      if (!active()) return;
      results = results.slice(
        0,
        mode === "ask" ? 4 : mode === "semantic" ? 24 : 160,
      );
      setSearchResults(results);
      if (!results.length || failures)
        notify(
          `${results.length} eşleşme${failures ? ` · ${failures} sayfa okunamadı` : ""}.`,
        );
      if (mode !== "ask") {
        if (results.length) go(results[0].page);
        return;
      }
      if (!results.length || !status) return;
      setIndexProgress("Yerel model yanıtlıyor");
      const reply = await request((job) =>
        desktop.askDocument(job, {
          question: query,
          model: status.models[0],
          passages: results.map((hit) => hit.text.slice(0, 1000)),
        }),
      );
      if (active())
        setDocumentReply(
          reply.claims.map((claim) => ({
            text: claim.text,
            sources: claim.refs.map((n) => results[n - 1]).filter(Boolean),
          })),
        );
    } catch (error) {
      if (active()) notify((error as Error).message);
    } finally {
      if (token === searchToken.current) {
        setSearching(false);
        setIndexProgress("");
      }
    }
  };
  const setMarkLayer = (
    markLayer: import("./types").MarkLayer,
    isolateLayer: boolean,
  ) => {
    setAllPage(null);
    desk.setSelected(null);
    desk.clearLive();
    setState((old) => ({ ...old, markLayer, isolateLayer }));
  };
  const page = state.pages[state.page] || emptyPage(),
    h = history.current;
  void historyVersion;
  const stats = Object.values(state.pages),
    marked = Object.entries(state.pages).filter(([, p]) => p.flag);
  const actualColor = tool === "highlighter" ? highlightColor : color;
  const actualSize = tool === "highlighter" ? highlightSize : penSize;
  const sizeCallback = useCallback((s: [number, number]) => setPageSize(s), []);
  const desk = useStudyDesk({
    showPdf: () => {
      setStudioScreen("pdf");
      setTodayOpen(true);
    },
    pdf,
    doc,
    state,
    setState,
    go,
    open,
    notify,
    setTool,
    commit,
    undo,
    redo,
    setFocus,
    setAppearance,
    persist,
    workspace,
    viewportWidth,
  });
  useEffect(() => {
    if (!learning.ready || !doc) return;
    const finished = [
      ...(desk.study.examHistory || []),
      ...(desk.exam?.finished ? [desk.exam] : []),
    ];
    for (const exam of finished) {
      learning.recordExam({
        id: exam.id,
        name: exam.name,
        type: exam.type,
        at: exam.finishedAt || exam.startedAt,
        ...examScore(exam),
        keyed: (exam.key.match(/[ABCDE]/gi) || []).length,
      });
    }
  }, [learning.ready, doc?.id, desk.exam, desk.study.examHistory]);
  const openSource = async (id: string, page?: number) => {
    if (current.current.doc?.id !== id) {
      await open(id);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
    }
    if (current.current.doc?.id !== id) return false;
    if (page) go(page);
    setStudioScreen("pdf");
    setTodayOpen(true);
    return true;
  };
  const startTodayTask = async (id: string) => {
    const task = learning.data.tasks.find((t) => t.id === id);
    const topic = learning.data.topics.find((t) => t.id === task?.topicId);
    if (!task || !topic || task.done || learning.data.rests.includes(task.date))
      return;
    const seconds = remainingTaskSeconds(learning.data, task);
    if (seconds <= 0) return;
    if (
      topic.source?.docId &&
      !(await openSource(topic.source.docId, topic.source.page))
    )
      return;
    learning.start(task.id, "study", seconds / 60);
    if (!topic.source?.docId) setLearningOpen(true);
  };
  const tutorLocked = desk.study.mode === "exam" && !!desk.study.strictExam;
  useEffect(() => {
    if (tutorLocked) {
      searchToken.current++;
      stopDocumentJob();
      setSearching(false);
      setDocumentReply(null);
    }
  }, [tutorLocked]);
  useEffect(() => {
    tutorEpoch.current++;
    setTutor(null);
    setTool((t) => (t === "aiRegion" ? "pen" : t));
  }, [doc?.id, state.page, tutorLocked, todayOpen, focus]);
  const pickTutorArea = () => {
    if (tutorLocked) return;
    tutorEpoch.current++;
    setTutor(null);
    setTool("aiRegion");
  };
  const captureTutor = async (
    box: TutorArea,
    question?: typeof desk.activeQuestion,
  ) => {
    if (!doc || !pdf || tutorLocked) return;
    const page = state.page,
      epoch = ++tutorEpoch.current;
    setTool("pen");
    try {
      const image = await renderTutorArea(pdf, page, box);
      if (
        epoch !== tutorEpoch.current ||
        current.current.doc?.id !== doc.id ||
        current.current.state.page !== page
      )
        return;
      setTutor({
        docId: doc.id,
        page,
        image,
        number: question?.number,
        question: question?.id,
      });
    } catch (e) {
      if (epoch === tutorEpoch.current) notify((e as Error).message);
    }
  };
  const openTutor = () => {
    desk.clearLive();
    const question =
      desk.pageQuestions.find((q) => q.id === desk.study.active) ??
      desk.pageQuestions[0];
    if (question) void captureTutor(question, question);
    else pickTutorArea();
  };
  const pasteImage = async (file: File) => {
    if (!pdf || !/^image\/(png|jpeg|webp|gif|bmp)$/.test(file.type)) return;
    try {
      const bitmap = await createImageBitmap(file);
      const width = Math.min(1400, bitmap.width),
        height = Math.max(
          1,
          Math.round((bitmap.height * width) / bitmap.width),
        );
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = Math.min(2400, height);
      canvas
        .getContext("2d")!
        .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const size = Math.min(pageSize[0] * 0.35, width);
      await desk.place({
        image: canvas.toDataURL("image/png"),
        width: size,
        height: (canvas.height * size) / width,
        content: file.name || "Görsel",
        contentType: "image",
      });
    } catch (e) {
      notify("Görsel açılamadı. " + (e as Error).message);
    }
  };
  const [visibleEdges, setVisibleEdges] = useState({ top: true, bottom: true });
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [quickNoteOpen, setQuickNoteOpen] = useState(false);
  studyFlush.current = desk.flush;
  studyActions.current = {
    selectPage: () => {
      if (
        !doc ||
        !pdf ||
        todayOpen ||
        learningOpen ||
        reviewOpen ||
        tutor ||
        desk.palette ||
        desk.formula ||
        desk.inkCapture
      )
        return false;
      window.getSelection()?.removeAllRanges();
      desk.setSelected(null);
      setTool("select");
      setAllPage({ id: doc.id, page: state.page });
      return true;
    },
    copyPage: () => {
      if (
        !pageSelected ||
        !pdf ||
        todayOpen ||
        learningOpen ||
        reviewOpen ||
        tutor ||
        desk.palette ||
        desk.formula ||
        desk.inkCapture
      )
        return false;
      const page = state.page;
      const sourceId = doc!.id;
      void import("./pdfText")
        .then(({ indexedPage }) => indexedPage(pdf, sourceId, page, false))
        .then(async ({ paragraphs }) => {
          const text = paragraphs.join("\n\n");
          if (
            current.current.pdf !== pdf ||
            current.current.state.page !== page
          )
            return;
          if (!text) {
            notify("Bu sayfada kopyalanabilir PDF metni bulunamadı.");
            return;
          }
          if (window.desktop) await window.desktop.copyPageText(text);
          else await navigator.clipboard.writeText(text);
          notify("Bu sayfanın metni kopyalandı.");
        })
        .catch(() => notify("Sayfa metni panoya kopyalanamadı."));
      return true;
    },
    quickAnswer: (digit) => {
      if (
        todayOpen ||
        learningOpen ||
        reviewOpen ||
        tutor ||
        desk.palette ||
        desk.formula ||
        desk.inkCapture ||
        !desk.practice ||
        !desk.pageQuestions.length
      )
        return false;
      desk.answer("ABCDE"[Number(digit) - 1]);
      return true;
    },

    next: () => desk.next(1),
    previous: () => desk.next(-1),
    palette: () => desk.setPalette(true),
    voice: () => {
      desk.startVoice();
    },
    escape: () => {
      setAllPage(null);
      desk.setPalette(false);
      desk.setFormula(null);
      desk.setPendingStamp(null);
      desk.setInkCapture(null);
      desk.clearLive();
      if (tool === "stamp") setTool("select");
    },
    remove: () => {
      if (pageSelected && !todayOpen && !learningOpen && !reviewOpen) {
        if (page.marks.length)
          commit(
            state.isolateLayer
              ? page.marks.filter(
                  (mark) =>
                    (mark.layer || "first") !== (state.markLayer || "first"),
                )
              : [],
          );
        setAllPage(null);
      } else desk.removeSelected();
    },
    duplicate: desk.duplicate,
  };
  const [hiddenLayers, setHiddenLayers] = useState<string[]>([]);
  const [tape, setTape] = useState(false);
  const readerActive = todayOpen && studioScreen === "pdf";
  useEffect(() => {
    if (!readerActive) {
      setHiddenLayers([]);
      setTape(false);
    }
  }, [readerActive]);
  const mask = readerActive && tape && tool === "rect";
  const hiddenMark = (m: Mark) =>
    hiddenLayers.includes(
      m.tool === "highlighter"
        ? "layer-highlights"
        : m.tool === "rect" && m.fillOpacity === 1 && m.fill === "#315543"
          ? "layer-tapes"
          : "layer-drawings",
    );
  const renderPdfBoard = (width: number) =>
    doc && pdf ? (
      <PageCanvas
        key={doc.id + ":" + state.page}
        pdf={pdf}
        page={state.page}
        width={width}
        zoom={state.zoom}
        marks={
          readerActive && hiddenLayers.length
            ? page.marks.filter((m) => !hiddenMark(m))
            : page.marks
        }
        layer={state.markLayer}
        isolateLayer={state.isolateLayer}
        tool={tool}
        color={actualColor}
        size={actualSize}
        opacity={tool === "highlighter" ? opacity : 1}
        smoothing={smoothing}
        pressure={pressure}
        night={appearance.paper === "night"}
        dash={desk.dash}
        fill={mask ? "#315543" : desk.fill ? actualColor : undefined}
        fillOpacity={mask ? 1 : 0.18}
        smart={desk.smart}
        sourceRegion={
          desk.sourceRegion?.docId === doc.id &&
          desk.sourceRegion?.page === state.page
            ? desk.sourceRegion.region
            : undefined
        }
        onClearSource={desk.clearSourceRegion}
        selected={desk.selected}
        allSelected={pageSelected}
        onSelect={(id) => {
          setAllPage(null);
          desk.setSelected(id);
        }}
        stamp={desk.pendingStamp}
        onPlaced={() => {
          desk.setPendingStamp(null);
          setTool("select");
        }}
        onRegion={(box, kind) => {
          if (kind === "aiRegion") void captureTutor(box);
          else void desk.region(box, kind);
        }}
        questions={desk.pageQuestions}
        activeQuestion={desk.study.active}
        onQuestion={desk.focusQuestion}
        onCommit={
          readerActive && hiddenLayers.length
            ? (next) => {
                const byId = new Map(next.map((m) => [m.id, m]));
                const kept = page.marks.flatMap((m) => {
                  if (hiddenMark(m)) return [m];
                  const found = byId.get(m.id);
                  byId.delete(m.id);
                  return found ? [found] : [];
                });
                commit([...kept, ...byId.values()]);
              }
            : commit
        }
        onInk={desk.onInk}
        onInkStart={desk.onInkStart}
        onAnswerInk={desk.answerInk}
        onError={notify}
        onSize={sizeCallback}
      />
    ) : null;
  return (
    <div
      className={`app ${focus ? "focus-mode" : ""}`}
      data-hide-top={!!pdf && !visibleEdges.top}
      data-hide-bottom={!!pdf && !visibleEdges.bottom}
      data-theme={appearance.theme}
      data-paper={appearance.paper}
      data-size={appearance.size}
      style={appearanceStyle(appearance)}
      onPaste={(e) => {
        const file = [...e.clipboardData.files].find((f) =>
          f.type.startsWith("image/"),
        );
        if (file && pdf) {
          e.preventDefault();
          void pasteImage(file);
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (!busy && file) {
          if (pdf && file.type.startsWith("image/")) void pasteImage(file);
          else void ingestFile(file);
        }
      }}
    >
      <div className="window-bar">
        <span>
          <BookOpen size={14} /> YKS Atölye
        </span>
        <span>Kişisel çalışma alanın</span>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => {
          ingestFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {doc && pdf && !todayOpen && (
        <header className="topbar">
          <div className="brand">
            <span className="brand-icon">
              <BookOpen size={23} />
            </span>
            <div>
              atölye<span>YKS ÇALIŞMA MASASI</span>
            </div>
            <span className="personal-tag">kişisel</span>
          </div>
          <div className="document-title">
            {doc ? (
              <>
                <FileText size={16} />
                <span>{doc.name}</span>
                <span className="saved">
                  <Check size={13} />
                  {saveStatus}
                </span>
              </>
            ) : (
              <span className="muted">Çalışma masası</span>
            )}
          </div>
          <div className="top-actions">
            {doc && (
              <button
                className="button secondary"
                onClick={() => {
                  setStudioScreen("masa");
                  setTodayOpen((v) => !v);
                }}
              >
                {todayOpen ? "PDF’ye dön" : "Bugün"}
              </button>
            )}

            <button
              className="button secondary"
              onClick={() => setLearningOpen(true)}
            >
              <BookOpen size={16} /> Öğrenme
            </button>
            {!doc && (
              <button
                className="button secondary"
                onClick={() => {
                  desk.setOpen((v) => !v);
                  desk.setTab("notes");
                }}
              >
                <BookOpen size={16} /> Defter
              </button>
            )}
            <Button
              icon={Moon}
              label="Görünüm ve okuma ayarları"
              caption="Görünüm"
              onClick={() => setComfortOpen(true)}
              active={comfortOpen}
            />
            <Button
              icon={HelpCircle}
              label="Kısayollar ve yardım"
              onClick={() => setHelp(true)}
            />
            <button
              className="button secondary"
              disabled={busy}
              onClick={importPdf}
            >
              <Plus size={16} /> PDF aç
            </button>
            {doc && (
              <button
                className="button primary"
                onClick={exportPdf}
                disabled={busy}
              >
                <Download size={16} /> PDF dışa aktar
              </button>
            )}
          </div>
        </header>
      )}
      {!doc || !pdf || todayOpen ? (
        <StitchWorkspace
          screen={studioScreen}
          navigate={setStudioScreen}
          library={library}
          cards={desk.cards}
          learning={learning}
          reviewCard={desk.patchCard}
          notify={notify}
          answer={desk.answer}
          nextQuestion={() => desk.next()}
          question={desk.activeQuestion ?? undefined}
          quickNote={desk.quickNote?.body || ""}
          saveQuickNote={desk.writeQuickNote}
          paperDark={appearance.paper === "night"}
          flipPaper={() =>
            setAppearance((old) => ({
              ...old,
              paper: old.paper === "night" ? "original" : "night",
            }))
          }
          penSize={penSize}
          changePen={setPenSize}
          addCard={(body) =>
            desk.makeCard(
              { title: body.split("\n")[0].slice(0, 90), body, tags: "tekrar" },
              false,
            )
          }
          open={(id) =>
            void openSource(id).then((ok) => {
              if (ok) {
                setStudioScreen("pdf");
                setTodayOpen(true);
              }
            })
          }
          pdfName={doc?.name}
          pdfPage={state.page}
          pdfCount={state.pageCount}
          changePage={go}
          pdfBoard={renderPdfBoard(650)}
          locked={tutorLocked}
          layerChange={(id, show) =>
            setHiddenLayers((old) =>
              show ? old.filter((v) => v !== id) : [...old, id],
            )
          }
          zoom={state.zoom}
          zoomBy={(delta) =>
            setState((old) => ({
              ...old,
              zoom: Math.min(4, Math.max(0.2, old.zoom + delta)),
            }))
          }
          penColor={actualColor}
          colorChange={tool === "highlighter" ? setHighlightColor : setColor}
          bookmark={() => {
            updatePage({ flag: page.flag === "review" ? "" : "review" });
            notify(
              page.flag === "review" ? "Yer imi kaldırıldı" : "Yer imi eklendi",
            );
          }}

          pdfTool={(value) => {
            if (value !== "formula") setTape(value === "tape");
            if (value === "tape") setTool("rect");
            else if (value === "formula") desk.setFormula("math");
            else if (value === "clip") setTool("clip");
            else if (value === "ruler") setTool("line");
            else if (value === "shape") setTool("triangle");
            else if (["select", "pen", "highlighter", "eraser"].includes(value))
              setTool(value as Tool);
          }}
          pdfUndo={undo}
          pdfRedo={redo}
          openNote={(card) => {
            if (card.docId) void desk.jumpCard(card);
            else {
              desk.setNoteId(card.id);
              desk.setTab("notes");
              desk.setOpen(true);
            }
          }}
          addTask={(title, tag) =>
            desk.makeCard({ title, body: "- [ ] " + title, tags: tag }, false)
          }
          editNote={(id, body) => desk.patchCard(id, { body })}
          importFile={(file) => void ingestFile(file)}
          action={(action) => {
            switch (action) {
              case "import":
                void importPdf().then(() => {
                  if (current.current.pdf) {
                    setStudioScreen("pdf");
                    setTodayOpen(true);
                  }
                });
                break;
              case "resume":
                if (pdf) setTodayOpen(false);
                else if (library[0]) void openSource(library[0].id);
                else void importPdf();
                break;
              case "export":
                if (pdf) void exportPdf();
                else notify("Önce PDF aç.");
                break;
              case "plan":
                setLearningOpen(true);
                break;
              case "review":
                setReviewOpen(true);
                break;
              case "settings":
                setComfortOpen(true);
                break;
              case "formula":
                desk.setFormula("math");
                break;
              case "pages":
                if (pdf) {
                  setTodayOpen(false);
                  desk.setTab("tools");
                  desk.setOpen(true);
                } else notify("Önce düzenlenecek PDF’yi aç.");
                break;
              case "note":
                desk.makeCard();
                break;
              case "demo":
                void sample();
                break;
            }
          }}
        />
      ) : (
        <>
          <div className="toolbar">
            <div className="tool-group">
              <Button
                icon={PanelLeftClose}
                label="Sol paneli aç / kapat"
                onClick={() => setLeft((v) => !v)}
              />
              <span className="separator" />
              <ToolStrip tool={tool} onChange={setTool} />
              <Button
                icon={Settings2}
                label="Kalem ayarları"
                onClick={() => {
                  setRight((v) => (inspector === "pen" ? !v : true));
                  setInspector("pen");
                }}
                active={right && inspector === "pen"}
              />
            </div>
            <div className="tool-group palette">
              {colors.map((c) => (
                <button
                  key={c}
                  className={`swatch ${actualColor === c ? "selected" : ""}`}
                  style={
                    {
                      "--swatch": displayColor(c, appearance.paper === "night"),
                    } as React.CSSProperties
                  }
                  onClick={() =>
                    tool === "highlighter" ? setHighlightColor(c) : setColor(c)
                  }
                  aria-label={`Renk ${c}`}
                  title={c}
                />
              ))}
              <label className="custom-color" title="Özel renk">
                <input
                  type="color"
                  value={actualColor}
                  onChange={(e) =>
                    tool === "highlighter"
                      ? setHighlightColor(e.target.value)
                      : setColor(e.target.value)
                  }
                />
                <Plus size={13} />
              </label>
            </div>
            <div className="tool-group">
              <Button
                icon={Undo2}
                label="Geri al (Ctrl+Z)"
                caption="Geri al"
                onClick={undo}
                disabled={!h?.past.length}
              />
              <Button
                icon={Redo2}
                label="Yinele (Ctrl+Y)"
                caption="Yinele"
                onClick={redo}
                disabled={!h?.future.length}
              />
              <span className="separator" />
              <Button
                icon={StickyNote}
                label="Notlar ve sayfa işaretleri"
                caption="Notlar"
                onClick={() => {
                  setRight((v) => (inspector === "notes" ? !v : true));
                  setInspector("notes");
                }}
                active={right && inspector === "notes"}
              />
              <Button
                icon={Focus}
                label={focus ? "Odak modundan çık" : "Odak modu"}
                onClick={() => setFocus((v) => !v)}
                active={focus}
              />
            </div>
          </div>
          <StudyBar desk={desk} setTool={setTool} tool={tool} />
          {!focus && visibleEdges.bottom && (
            <QuickStudy
              desk={desk}
              noteOpen={quickNoteOpen}
              setNoteOpen={setQuickNoteOpen}
              onTutor={openTutor}
              tool={tool}
            />
          )}
          <div className="desk">
            {left && !focus && (
              <aside
                className="sidebar left-sidebar"
                data-research={
                  searching ||
                  searchResults.length > 0 ||
                  Boolean(documentReply)
                }
              >
                <div className="sidebar-tabs">
                  <button
                    className={sideTab === "pages" ? "active" : ""}
                    onClick={() => setSideTab("pages")}
                  >
                    Sayfalar
                  </button>
                  <button
                    className={sideTab === "marked" ? "active" : ""}
                    onClick={() => setSideTab("marked")}
                    title="İşaretli sayfalar"
                  >
                    <Bookmark size={16} />
                  </button>
                  <button
                    className={sideTab === "library" ? "active" : ""}
                    onClick={() => {
                      setSideTab("library");
                      loadLibrary();
                    }}
                    title="Kütüphanem"
                  >
                    <BookOpen size={16} />
                  </button>
                </div>
                {sideTab === "pages" ? (
                  <>
                    <div className="search-box">
                      <Search size={14} />
                      <input
                        aria-label="PDF içinde ara"
                        placeholder="PDF içinde ara…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !searching) void search();
                        }}
                      />
                      <button
                        onClick={() => void search()}
                        disabled={searching}
                        title="Ara"
                      >
                        {searching ? (
                          <span className="spinner" />
                        ) : (
                          <ChevronRight size={15} />
                        )}
                      </button>
                    </div>
                    <label className="pdf-ocr-option">
                      <input
                        type="checkbox"
                        checked={searchOcr}
                        onChange={(e) => setSearchOcr(e.target.checked)}
                        disabled={searching}
                      />{" "}
                      Taranmış sayfaları da oku
                    </label>
                    <button
                      className="pdf-ask"
                      disabled={!query.trim() || searching}
                      onClick={() => void search("semantic")}
                    >
                      Anlamla ara
                    </button>
                    {searching && indexProgress && (
                      <small className="pdf-index-status" role="status">
                        {indexProgress}
                      </small>
                    )}
                    {!tutorLocked && (
                      <button
                        className="pdf-ask"
                        disabled={!query.trim() || searching}
                        onClick={() => void search("ask")}
                      >
                        Belgeye sor
                      </button>
                    )}
                    {documentReply && (
                      <section
                        className="pdf-source-reply"
                        aria-label="Belge yanıtı"
                      >
                        {!documentReply.length && (
                          <p>Kaynaklar bu soruyu yanıtlamak için yetersiz.</p>
                        )}
                        {documentReply.map((claim, i) => (
                          <div className="pdf-claim" key={i}>
                            <p>{claim.text}</p>
                            {claim.sources.map((hit) => (
                              <button
                                key={hit.page + ":" + hit.paragraph}
                                title={hit.text}
                                onClick={() => go(hit.page)}
                              >
                                s. {hit.page} · §{hit.paragraph}
                              </button>
                            ))}
                          </div>
                        ))}
                      </section>
                    )}
                    {(searching || searchResults.length > 0) && (
                      <div className="search-results pdf-source-results">
                        <button
                          onClick={() => {
                            searchToken.current++;
                            stopDocumentJob();
                            setSearching(false);
                            setSearchResults([]);
                            setDocumentReply(null);
                          }}
                        >
                          {searching ? "Aramayı durdur" : "Sonuçları temizle"}
                        </button>
                        {searchResults.map((hit) => (
                          <div
                            className="pdf-source-hit"
                            key={hit.page + ":" + hit.paragraph}
                          >
                            <button onClick={() => go(hit.page)}>
                              s. {hit.page} · §{hit.paragraph}
                              {hit.ocr ? " · OCR" : ""}
                            </button>
                            <small title={hit.text}>
                              {hit.text.length > 130
                                ? hit.text.slice(0, 130) + "…"
                                : hit.text}
                            </small>
                            <button
                              aria-label={`Sayfa ${hit.page} bölüm ${hit.paragraph} metnini kopyala`}
                              onClick={() =>
                                void window.desktop
                                  ?.copyPageText(hit.text)
                                  .then(() =>
                                    notify("Kaynak metin kopyalandı."),
                                  )
                                  .catch(() => notify("Kaynak kopyalanamadı."))
                              }
                            >
                              Kopyala
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="page-count">
                      {state.pageCount} SAYFA <span>PDF</span>
                    </div>
                    <div className="thumbnails">
                      {Array.from({ length: state.pageCount }, (_, i) => (
                        <Thumbnail
                          key={i + 1}
                          pdf={pdf}
                          night={appearance.paper === "night"}
                          page={i + 1}
                          data={state.pages[i + 1]}
                          active={state.page === i + 1}
                          onClick={() => go(i + 1)}
                        />
                      ))}
                    </div>
                  </>
                ) : sideTab === "marked" ? (
                  <div className="marked-list">
                    <h4>Tekrar listem</h4>
                    {marked.length ? (
                      marked.map(([n, p]) => (
                        <button onClick={() => go(Number(n))} key={n}>
                          <span className={`status-dot ${p.flag}`} />
                          <div>
                            Sayfa {n}
                            <small>
                              {p.flag === "review"
                                ? "Tekrar bak"
                                : p.flag === "wrong"
                                  ? "Yanlışlarım"
                                  : "Tamamlandı"}
                            </small>
                          </div>
                          <ChevronRight size={14} />
                        </button>
                      ))
                    ) : (
                      <p>
                        Sağ panelden bir sayfayı işaretle. Tekrar bakacakların
                        burada toplansın.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="library-list">
                    <h4>Kütüphanem</h4>
                    {library.map((d) => (
                      <button
                        key={d.id}
                        onClick={() => open(d.id)}
                        disabled={busy}
                      >
                        <FileText size={17} />
                        <span>{d.name}</span>
                      </button>
                    ))}
                    <button onClick={restore}>
                      <Upload size={17} /> Yedek aç
                    </button>
                  </div>
                )}
                <div className="sidebar-footer">
                  <ShieldCheck size={13} /> Yalnızca bu bilgisayarda
                </div>
              </aside>
            )}
            <main className="workspace" ref={workspace}>
              <div className="paper-heading">
                <span>{doc.name.replace(/\.pdf$/i, "")}</span>
                <span>SAYFA {String(state.page).padStart(2, "0")}</span>
              </div>
              {renderPdfBoard(viewportWidth)}
              <div className="paper-caption">
                {tool === "eraser"
                  ? "Bir çizgiye dokunarak tamamını sil."
                  : tool === "hand"
                    ? "Sayfayı sürükleyerek taşı."
                    : "Sağ tık: silgi · Boşluk + sürükle: taşı · Shift: düz çizgi / eşit şekil"}
              </div>
            </main>
            {right && !focus && (
              <aside className="sidebar right-sidebar" data-tab={inspector}>
                <div className="inspector-tabs">
                  <button
                    className={inspector === "pen" ? "active" : ""}
                    onClick={() => setInspector("pen")}
                  >
                    Kalem
                  </button>
                  <button
                    className={inspector === "notes" ? "active" : ""}
                    onClick={() => setInspector("notes")}
                  >
                    Notlar
                  </button>
                  <button
                    className={inspector === "timer" ? "active" : ""}
                    onClick={() => setInspector("timer")}
                  >
                    Odak
                  </button>
                  <Button
                    icon={X}
                    label="Ayar panelini kapat"
                    onClick={() => setRight(false)}
                  />
                </div>
                <section className="settings-section">
                  <div className="section-heading">
                    <span>KALEM KUTUSU</span>
                    <Settings2 size={15} />
                  </div>
                  <h3>{tools.find((t) => t.id === tool)?.name}</h3>
                  <div className="stroke-preview">
                    <svg width="210" height="44" viewBox="0 0 210 44">
                      <path
                        d="M 15 29 C 45 6 54 42 85 22 S 125 12 146 24 S 174 32 195 15"
                        stroke={displayColor(
                          actualColor,
                          appearance.paper === "night",
                        )}
                        strokeWidth={Math.min(actualSize, 20)}
                        strokeLinecap="round"
                        fill="none"
                        opacity={tool === "highlighter" ? opacity : 1}
                      />
                    </svg>
                  </div>
                  <label className="range-label">
                    Kalınlık <strong>{actualSize.toFixed(1)} pt</strong>
                  </label>
                  <input
                    aria-label="Kalem kalınlığı"
                    type="range"
                    min={tool === "highlighter" ? 6 : 0.6}
                    max={tool === "highlighter" ? 40 : 12}
                    step="0.2"
                    value={actualSize}
                    onChange={(e) =>
                      tool === "highlighter"
                        ? setHighlightSize(+e.target.value)
                        : setPenSize(+e.target.value)
                    }
                  />
                  <div className="size-presets">
                    {(tool === "highlighter"
                      ? [10, 18, 28]
                      : [1.2, 2.4, 4, 7]
                    ).map((n) => (
                      <button
                        className={actualSize === n ? "active" : ""}
                        key={n}
                        onClick={() =>
                          tool === "highlighter"
                            ? setHighlightSize(n)
                            : setPenSize(n)
                        }
                      >
                        <i
                          style={{
                            height: Math.min(n, 12),
                            width: Math.min(n, 12),
                          }}
                        />
                        {n}
                      </button>
                    ))}
                  </div>
                  {tool === "highlighter" ? (
                    <>
                      <label className="range-label">
                        Saydamlık <strong>%{Math.round(opacity * 100)}</strong>
                      </label>
                      <input
                        aria-label="Fosforlu kalem saydamlığı"
                        type="range"
                        min="0.1"
                        max="0.7"
                        step="0.05"
                        value={opacity}
                        onChange={(e) => setOpacity(+e.target.value)}
                      />
                    </>
                  ) : (
                    <>
                      <label className="range-label">
                        Çizgi yumuşatma{" "}
                        <strong>%{Math.round(smoothing * 100)}</strong>
                      </label>
                      <input
                        aria-label="Çizgi yumuşatma"
                        type="range"
                        min="0"
                        max="0.9"
                        step="0.05"
                        value={smoothing}
                        onChange={(e) => setSmoothing(+e.target.value)}
                      />
                      <label className="toggle-label">
                        Hıza göre kalınlık{" "}
                        <input
                          type="checkbox"
                          checked={pressure}
                          onChange={(e) => setPressure(e.target.checked)}
                        />
                      </label>
                    </>
                  )}
                  <p className="microcopy">
                    {pressure
                      ? "Fare hızıyla değişen doğal çizgi."
                      : "Sabit kalınlık; küçük formül ve rakamlar için."}
                  </p>
                </section>
                <section className="page-section">
                  <div className="section-heading">
                    <span>BU SAYFA</span>
                    <span className="page-label">{state.page}</span>
                  </div>
                  <div className="page-flags">
                    <button
                      title="Tekrar bak"
                      className={
                        page.flag === "review" ? "review selected" : ""
                      }
                      onClick={() =>
                        updatePage({
                          flag: page.flag === "review" ? "" : "review",
                        })
                      }
                    >
                      <Bookmark size={17} />
                      <span>Tekrar bak</span>
                    </button>
                    <button
                      title="Yanlışlarım"
                      className={page.flag === "wrong" ? "wrong selected" : ""}
                      onClick={() =>
                        updatePage({
                          flag: page.flag === "wrong" ? "" : "wrong",
                        })
                      }
                    >
                      <CircleAlert size={17} />
                      <span>Yanlışım var</span>
                    </button>
                    <button
                      title="Tamamlandı"
                      className={page.flag === "done" ? "done selected" : ""}
                      onClick={() =>
                        updatePage({ flag: page.flag === "done" ? "" : "done" })
                      }
                    >
                      <CheckCheck size={17} />
                      <span>Tamamlandı</span>
                    </button>
                  </div>
                  <label className="note-label" htmlFor="page-note">
                    Kenar notum
                  </label>
                  <textarea
                    id="page-note"
                    placeholder="Bir formül, bir ipucu, bir hatırlatma…"
                    value={page.note}
                    onChange={(e) => updatePage({ note: e.target.value })}
                  />
                  <div className="note-hint">
                    Notların bu sayfayla birlikte kaydedilir.
                  </div>
                </section>
                <section className="timer-section">
                  <div className="section-heading">
                    <span>ODAK ZAMANI</span>
                    <Clock3 size={15} />
                  </div>
                  <div className="timer-modes">
                    {[25, 50, 5].map((n) => (
                      <button
                        key={n}
                        className={timerMode === n ? "active" : ""}
                        onClick={() => {
                          setRunning(false);
                          setTimerMode(n);
                          setSeconds(n * 60);
                        }}
                      >
                        {n === 5 ? (
                          <>
                            <Coffee size={12} /> Mola
                          </>
                        ) : (
                          `${n} dk`
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="timer-digits">
                    {String(Math.floor(seconds / 60)).padStart(2, "0")}
                    <span>:</span>
                    {String(seconds % 60).padStart(2, "0")}
                  </div>
                  <div className="timer-actions">
                    <button
                      className="timer-play"
                      onClick={() => {
                        if (!seconds) setSeconds(timerMode * 60);
                        setRunning((v) => !v);
                      }}
                    >
                      {running ? <Pause size={14} /> : <Play size={14} />}{" "}
                      {running ? "Duraklat" : "Odaklan"}
                    </button>
                    <Button
                      icon={RotateCcw}
                      label="Sayacı sıfırla"
                      onClick={() => {
                        setRunning(false);
                        setSeconds(timerMode * 60);
                      }}
                    />
                  </div>
                  <div className="study-progress">
                    <span>
                      <i className="green-dot" />
                      {stats.filter((p) => p.flag === "done").length} sayfa
                      tamamlandı
                    </span>
                    <strong>{state.minutes} dk</strong>
                  </div>
                </section>
                <section className="backup-section">
                  <button onClick={backup}>
                    <Archive size={16} />
                    <span>
                      Düzenlenebilir yedek al
                      <small>PDF + çizimler + notlar · .yks</small>
                    </span>
                    <ArrowUpRight size={14} />
                  </button>
                </section>
              </aside>
            )}
            {!focus && quickNoteOpen && (
              <aside className="quick-note" aria-label="Ortak çalışma notu">
                <div>
                  <strong>Çalışma notum</strong>
                  <button
                    onClick={() => setQuickNoteOpen(false)}
                    aria-label="Çalışma notunu kapat"
                  >
                    ×
                  </button>
                </div>
                <textarea
                  aria-label="Sayfalar arası çalışma notu"
                  disabled={!desk.notesReady}
                  placeholder="Her sayfada aynı not…"
                  value={desk.quickNote?.body || ""}
                  onChange={(e) => desk.writeQuickNote(e.target.value)}
                />
              </aside>
            )}
            <StudyPanel
              desk={desk}
              color={actualColor}
              setTool={setTool}
              hideDock={focus}
              onExtract={extractPages}
              markLayer={state.markLayer || "first"}
              isolateLayer={state.isolateLayer || false}
              onLayerChange={setMarkLayer}
            />
          </div>
          {pageSelected && !todayOpen && (
            <div className="page-selection-status" role="status">
              Sayfa {state.page} seçili ·{" "}
              {
                page.marks.filter(
                  (mark) =>
                    !state.isolateLayer ||
                    (mark.layer || "first") === (state.markLayer || "first"),
                ).length
              }{" "}
              çizim · Ctrl+C: metni kopyala
            </div>
          )}
          <footer className="statusbar">
            <div className="status-left">
              <span
                className={`status-dot ${saveStatus === "Kaydedildi" ? "done" : "review"}`}
              />
              {saveStatus}
              <span className="separator" />
              {page.marks.length} çizim
              <span className="status-dim">
                {Math.round(pageSize[0])} × {Math.round(pageSize[1])} pt
              </span>
            </div>
            <div className="pagination">
              <Button
                icon={ChevronLeft}
                label="Önceki sayfa"
                disabled={desk.study.mode === "free" && state.page === 1}
                onClick={() =>
                  desk.study.mode === "free"
                    ? go(state.page - 1)
                    : desk.next(-1)
                }
              />
              <input
                aria-label="Sayfa numarası"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={() => {
                  const n = parseInt(pageInput);
                  if (Number.isFinite(n)) go(n);
                  else setPageInput(String(state.page));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
              />
              <span>/ {state.pageCount}</span>
              <Button
                icon={ChevronRight}
                label="Sonraki sayfa"
                disabled={
                  desk.study.mode === "free" && state.page === state.pageCount
                }
                onClick={() =>
                  desk.study.mode === "free" ? go(state.page + 1) : desk.next(1)
                }
              />
            </div>
            <div className="zoom-controls">
              <button
                className="paper-mode-button"
                onClick={() =>
                  setAppearance((a) => ({
                    ...a,
                    paper: a.paper === "original" ? "night" : "original",
                  }))
                }
                title="Sayfanın özgün renklerini aç / kapat"
              >
                <Moon size={14} />
                {appearance.paper === "original"
                  ? "Koyu sayfa"
                  : "Özgün renkler"}
              </button>
              <Button
                icon={ZoomOut}
                label="Uzaklaştır"
                onClick={() =>
                  setState((s) => ({
                    ...s,
                    zoom: Math.max(0.2, s.zoom - 0.15),
                  }))
                }
              />
              <span>%{Math.round(state.zoom * 100)}</span>
              <Button
                icon={ZoomIn}
                label="Yakınlaştır"
                onClick={() =>
                  setState((s) => ({ ...s, zoom: Math.min(4, s.zoom + 0.15) }))
                }
              />
              <Button
                icon={Maximize}
                label="Genişliğe sığdır"
                onClick={() => {
                  setState((s) => ({ ...s, zoom: 1 }));
                  workspace.current?.scrollTo({ left: 0, top: 0 });
                }}
              />
              <Button
                icon={RectangleVertical}
                label="Sayfanın tamamını göster"
                onClick={() => {
                  const el = workspace.current;
                  if (!el) return;
                  const scale = (el.clientHeight - 112) / pageSize[1];
                  setState((s) => ({
                    ...s,
                    zoom: Math.max(
                      0.2,
                      Math.min(4, scale / (viewportWidth / pageSize[0])),
                    ),
                  }));
                  el.scrollTo({ top: 0, left: 0 });
                }}
              />
              <Button
                icon={Scan}
                label="Tam ekran (F11)"
                onClick={() => {
                  if (document.fullscreenElement) document.exitFullscreen();
                  else
                    document.documentElement
                      .requestFullscreen()
                      .catch(() => {});
                }}
              />
            </div>
          </footer>
        </>
      )}
      {(!doc || !pdf || todayOpen) && (
        <StudyPanel
          desk={desk}
          color={actualColor}
          setTool={setTool}
          markLayer={state.markLayer || "first"}
          isolateLayer={state.isolateLayer || false}
          onLayerChange={setMarkLayer}
        />
      )}
      {learning.running && (
        <div
          className="session-chip"
          role="group"
          aria-label="Etkin çalışma sayacı"
        >
          <Clock3 size={15} />
          <span>
            {learning.running.kind === "study" ? "Çalışma" : "Mola"} ·{" "}
            {Math.ceil(
              Math.max(
                0,
                learning.running.limit -
                  (learning.now - learning.running.start) / 1000,
              ) / 60,
            )}{" "}
            dk
          </span>
          <button onClick={learning.stop}>Durdur</button>
        </div>
      )}
      {tutor && !tutorLocked && (
        <TutorPanel
          selection={tutor}
          onClose={() => setTutor(null)}
          onReselect={pickTutorArea}
          onSave={(reply) => {
            desk.makeCard({
              title: tutor.number
                ? `Asistan · Soru ${tutor.number}`
                : "Soru asistanı",
              body: [reply.reading, ...reply.steps, reply.answer, reply.caveat]
                .filter(Boolean)
                .join("\n"),
              tags: "asistan, tekrar",
              image: tutor.image,
              page: tutor.page,
              question: tutor.question,
            });
            setTutor(null);
          }}
        />
      )}
      {reviewOpen && (
        <ReviewRun
          initial={reviewQueue(desk.cards, learning.now)}
          onGrade={desk.patchCard}
          onClose={() => setReviewOpen(false)}
          onSource={(id, page) =>
            void openSource(id, page).then((ok) => {
              if (ok) setReviewOpen(false);
            })
          }
        />
      )}
      {learningOpen && (
        <LearningPanel
          l={learning}
          d={desk}
          doc={doc}
          page={state.page}
          onClose={() => setLearningOpen(false)}
          notify={notify}
          openSource={async (id, p) => {
            if (current.current.doc?.id !== id) {
              await open(id);
              await new Promise<void>((resolve) =>
                requestAnimationFrame(() => resolve()),
              );
            }
            if (p && current.current.doc?.id === id) go(p);
          }}
        />
      )}
      {pdf && !todayOpen && (
        <div className="layout-float">
          <button
            title="Ekran düzeni"
            aria-label="Ekran düzeni"
            onClick={() => setLayoutOpen(!layoutOpen)}
          >
            <Settings2 size={16} />
          </button>
          {layoutOpen && (
            <div className="layout-menu">
              <button
                onClick={() => setVisibleEdges((v) => ({ ...v, top: !v.top }))}
              >
                Üst · {visibleEdges.top ? "açık" : "kapalı"}
              </button>
              <button onClick={() => setLeft(!left)}>
                Sol · {left ? "açık" : "kapalı"}
              </button>
              <button
                onClick={() => {
                  const any = desk.open || right || quickNoteOpen;
                  setRight(false);
                  setQuickNoteOpen(false);
                  desk.setOpen(!any);
                }}
              >
                Sağ · {desk.open || right || quickNoteOpen ? "açık" : "kapalı"}
              </button>
              <button
                onClick={() =>
                  setVisibleEdges((v) => ({ ...v, bottom: !v.bottom }))
                }
              >
                Alt · {visibleEdges.bottom ? "açık" : "kapalı"}
              </button>
              <button
                onClick={() => {
                  setFocus(!focus);
                  setLayoutOpen(false);
                }}
              >
                {focus ? "Odaktan çık" : "Yalnız PDF"}
              </button>
            </div>
          )}
        </div>
      )}
      {comfortOpen && (
        <ComfortPanel
          value={appearance}
          onChange={setAppearance}
          onClose={() => setComfortOpen(false)}
        />
      )}
      {busy && (
        <div className="busy-overlay">
          <div>
            <span className="spinner" /> Dosyan hazırlanıyor…
          </div>
        </div>
      )}
      {message && (
        <div role="status" className="toast">
          <CircleAlert size={18} />
          <span>{message}</span>
          <button onClick={() => setMessage("")} aria-label="Bildirimi kapat">
            <X size={16} />
          </button>
        </div>
      )}
      {help && (
        <div className="modal-backdrop" onClick={() => setHelp(false)}>
          <div
            className="help-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Kullanım rehberi"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setHelp(false)}
              aria-label="Yardımı kapat"
            >
              <X size={20} />
            </button>
            <span className="eyebrow">ELİN ALIŞSIN</span>
            <h2>Masandaki küçük kolaylıklar.</h2>
            <div className="shortcut-grid">
              <div>
                <span>Komut kutusu</span>
                <kbd>Ctrl K</kbd>
              </div>
              <div>
                <span>Sesli komut aç / kapat</span>
                <kbd>F8</kbd>
              </div>
              <div>
                <span>Seçili çizimi kopyala / sil</span>
                <kbd>Ctrl D / Delete</kbd>
              </div>
              {tools.map((t) => (
                <div key={t.id}>
                  <span>{t.name}</span>
                  <kbd>{t.key}</kbd>
                </div>
              ))}
              <div>
                <span>Geri al / yinele</span>
                <kbd>Ctrl Z / Y</kbd>
              </div>
              <div>
                <span>Geçici silgi</span>
                <kbd>Sağ tık</kbd>
              </div>
              <div>
                <span>Geçici taşıma</span>
                <kbd>Boşluk + sürükle</kbd>
              </div>
              <div>
                <span>Düz fosforlu çizgi / eşit şekil</span>
                <kbd>Shift</kbd>
              </div>
              <div>
                <span>Sonraki / önceki sayfa</span>
                <kbd>→ / ←</kbd>
              </div>
            </div>
            <p>
              YKS merkezinde ders araçlarını, kalıcı Defter’i, soru taramasını,
              deneme optiğini ve kısa sesli komutları bulabilirsin. Formül veya
              Rakam ile oluşturduğun ifadeyi PDF’ye tıklayarak yerleştir; Seç
              aracıyla taşı, köşesinden boyutlandır veya Simge ile Defter’e
              kaydet.
            </p>
            <p>
              Çizimler PDF koordinatlarında tutulur; yakınlaştırınca yerleri
              değişmez. Silgi dokunduğun çizginin tamamını kaldırır. Ctrl+Z ile
              geri alabilirsin.
            </p>
            <p>
              <strong>PDF dışa aktar:</strong> Çizimleri PDF’ye vektör olarak
              işler. <strong>Yedek al:</strong> Notlarını, işaretlerini ve
              düzenlenebilir çizimlerini PDF ile birlikte .yks dosyasına koyar.
              Kenar notları PDF dışa aktarmaya eklenmez.
            </p>
            <button className="button primary" onClick={() => setHelp(false)}>
              Çalışmaya dön <ArrowUpRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
