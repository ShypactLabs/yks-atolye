import { PaperDialog, type PaperChoice } from "./PaperDialog";
import { blankBook, extendBook } from "./paper";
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
    [sideTab, setSideTab] = useState<"pages" | "marked" | "drawn">("pages");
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
  const questionMode = useRef(false);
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
  const [editorDirty, setEditorDirty] = useState(false);
  const editor = useRef({
    dirty: () => false as boolean,
    save: async () => true as boolean,
  });
  const savedStudy = useRef(state.study);
  const savedPages = useRef(state.pages),
    notesDirty = useRef<() => boolean>(() => false);
  const persist = useCallback(async () => {
    clearTimeout(saveTimer.current);
    const { doc, state } = current.current;
    if (!doc || !window.desktop) return;
    const saveState = { ...state, history: history.current.snapshot() };
    const serialized = JSON.stringify(saveState);
    if (latestSaved.current === doc.id + serialized) {
      savedStudy.current = state.study;
      savedPages.current = state.pages;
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
        savedStudy.current = saveState.study;
        savedPages.current = saveState.pages;
        latestSaved.current = doc.id + serialized;
        setSaveStatus("Kaydedildi");
      }
    } catch (e) {
      setSaveStatus("Kayıt hatası");
      notify(
        "Kayıt başarısız. Yedek alarak çalışmanı koru. " + (e as Error).message,
      );
      throw e;
    }
  }, [notify]);
  const [, refreshSaved] = useState(0);
  const dirty = useCallback(
    () =>
      !!current.current.doc &&
      (current.current.state.pages !== savedPages.current ||
        current.current.state.study !== savedStudy.current),
    [],
  );
  const saveAll = useCallback(async () => {
    try {
      if (editor.current.dirty() && !(await editor.current.save()))
        throw new Error("Düzenlenen PDF dışa aktarılmadı.");
      await Promise.all([
        persist(),
        studyFlush.current(),
        learningFlush.current(),
      ]);
      await loadLibrary();
      refreshSaved((v) => v + 1);
      notify("Kaydedildi");
    } catch (e) {
      notify("Kaydedilemedi · " + (e as Error).message);
      throw e;
    }
  }, [persist, notify, loadLibrary]);
  useEffect(
    () =>
      window.desktop?.onClosing?.(async () => {
        if (dirty() || notesDirty.current() || editor.current.dirty()) {
          const answer = await window.desktop!.askSave();
          if (answer === 2) throw new Error("İptal");
          if (answer === 0) await saveAll();
        }
      }),
    [dirty, saveAll],
  );
  const [paperDialog, setPaperDialog] = useState<PaperChoice["mode"] | null>(
    null,
  );
  const open = useCallback(
    async (id: string, initial?: PaperChoice) => {
      if (!window.desktop) return;
      const token = ++openToken.current;
      setBusy(true);
      searchToken.current++;
      setSearching(false);
      try {
        if (dirty()) {
          const answer = await window.desktop.askSave(true);
          if (answer === 2) return;
          if (answer === 0) await saveAll();
        }
        await pendingSave.current.catch(() => {});
        const data = await window.desktop.load(id);
        if (token !== openToken.current) return;
        const source = await extendBook(
          data.bytes,
          data.state?.extraSheets || [],
        );
        const next = await getDocument({
          data: source.slice(),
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

        savedStudy.current = restored.study;
        savedPages.current = restored.pages;
        if (initial) {
          restored.pages = Object.fromEntries(
            Array.from({ length: initial.count }, (_, i) => [
              i + 1,
              { ...emptyPage(), pattern: initial.pattern },
            ]),
          );
        }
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
    [saveAll, dirty, loadLibrary, notify],
  );
  const importPdf = async () => {
    if (!window.desktop) {
      notify("Masaüstü uygulamasını Yaprak.exe ile aç.");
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
    } finally {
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
      before.flag === after.flag &&
      before.pattern === after.pattern
    )
      return;
    history.current.record(s.page, before, after, kind);
    setState((v) => ({ ...v, pages: { ...v.pages, [s.page]: after } }));
    setHistoryVersion((v) => v + 1);
  }, []);
  const applyPaper = async (choice: PaperChoice) => {
    setPaperDialog(null);
    if (choice.mode === "change") {
      updatePage({ pattern: choice.pattern });
      return;
    }
    if (!window.desktop) return;
    setBusy(true);
    try {
      const sheets = Array.from(
        { length: choice.count },
        () => [...choice.size] as [number, number],
      );
      if (choice.mode === "new") {
        const name = choice.title
          .replace(/[<>:"/\\|?*]/g, "-")
          .replace(/\.pdf$/i, "");
        const id = await window.desktop.importPdf(
          name + ".pdf",
          await blankBook(choice.size, choice.count),
        );
        await open(id, choice);
        return;
      }
      if (!pdf || !doc) return;
      if ((state.extraSheets?.length || 0) + choice.count > 1000)
        throw Error("En fazla 1000 ek sayfa kullanılabilir.");
      const src = await extendBook(bytes.current, sheets);
      const next = await getDocument({
        data: src.slice(),
        cMapUrl: new URL("./cmaps/", location.href).href,
        cMapPacked: true,
        standardFontDataUrl: new URL("./standard_fonts/", location.href).href,
        wasmUrl: new URL("./wasm/", location.href).href,
      }).promise;
      if (current.current.pdf !== pdf) {
        await next.loadingTask.destroy();
        return;
      }
      searchToken.current++;
      stopDocumentJob();
      setSearching(false);
      setSearchResults([]);
      setSideTab("pages");
      bytes.current = src;
      setPdf(next);
      setState((old) => ({
        ...old,
        extraSheets: [...(old.extraSheets || []), ...sheets],
        page: pdf.numPages + 1,
        pageCount: next.numPages,
        pages: {
          ...old.pages,
          ...Object.fromEntries(
            sheets.map((_, i) => [
              pdf.numPages + i + 1,
              { ...emptyPage(), pattern: choice.pattern },
            ]),
          ),
        },
      }));
      workspace.current?.scrollTo(0, 0);
      void pdf.loadingTask.destroy().catch(() => {});
    } catch (e) {
      notify("Kâğıt hazırlanamadı · " + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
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
      return {
        ...s,
        page,
        study:
          active === study.active || (!active && !study.active)
            ? study
            : { ...study, active },
      };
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
  }, [doc, left, right, focus, studioScreen]);
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (
        ((e.ctrlKey && e.key.toLowerCase() === "r") || e.key === "F5") &&
        (dirty() || notesDirty.current() || editor.current.dirty())
      ) {
        e.preventDefault();
        notify("Yenilemeden önce Ctrl + S ile kaydet.");
        return;
      }
      const target = e.target instanceof HTMLElement ? e.target : document.body;
      if (target.closest("dialog")) return;
      if (e.ctrlKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        setPaperDialog("new");
        return;
      }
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
        saveAll().catch(() => {});
        return;
      }
      if (mod && e.key.toLowerCase() === "o") {
        e.preventDefault();
        fileInput.current?.click();
        return;
      }
      if (
        mod &&
        !editing &&
        studioScreen === "pdf" &&
        (e.key === "0" || e.key === "9")
      ) {
        const el = workspace.current;
        const paper = el?.querySelector<HTMLElement>(".paper-wrap");
        if (!el || !paper || document.querySelector("dialog[open]")) return;
        e.preventDefault();
        const rect = paper.getBoundingClientRect();
        const fit = Math.min(
          1,
          ((el.clientHeight - 12) * current.current.state.zoom) /
            Math.max(1, rect.height),
        );
        setState((old) => ({
          ...old,
          zoom: e.key === "0" ? 1 : Math.max(0.2, fit),
        }));
        el.scrollTo(0, 0);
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
      if (
        studioScreen !== "pdf" ||
        editing ||
        target.closest('[role="dialog"]')
      )
        return;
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
          questionMode.current &&
          current.current.state.study?.mode &&
          current.current.state.study.mode !== "free"
        )
          studyActions.current.next();
        else go(current.current.state.page + 1);
      }
      if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        if (
          questionMode.current &&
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
  }, [undo, redo, saveAll, go, visitPage, studioScreen]);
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
        if (mode === "literal" && searchOcr && hits.length)
          setSearchResults(hits.slice());
        if (searchOcr || page % 8 === 0)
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
    if (!topic.source?.docId) setStudioScreen("hedefler");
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
  }, [doc?.id, state.page, tutorLocked, studioScreen, focus]);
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
  notesDirty.current = () => desk.notesDirty() || learning.dirty();
  questionMode.current = desk.open && desk.tab === "questions";
  studyFlush.current = desk.flush;
  studyActions.current = {
    selectPage: () => {
      if (
        !doc ||
        !pdf ||
        studioScreen !== "pdf" ||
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
        studioScreen !== "pdf" ||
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
        studioScreen !== "pdf" ||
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
      if (
        pageSelected &&
        studioScreen === "pdf" &&
        !learningOpen &&
        !reviewOpen
      ) {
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
  useEffect(() => {
    function hotkey(e: KeyboardEvent) {
      if (
        e.key !== "F9" ||
        e.repeat ||
        localStorage.getItem("studio-f9") === "off"
      )
        return;
      e.preventDefault();
      if (learning.running) learning.stop();
      else learning.start("studio-pomodoro", "study", 25);
    }
    window.addEventListener("keydown", hotkey);
    return () => window.removeEventListener("keydown", hotkey);
  }, [learning]);
  const [hiddenLayers, setHiddenLayers] = useState<string[]>([]);
  const [tape, setTape] = useState(false);
  const readerActive = studioScreen === "pdf";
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
        pattern={page.pattern}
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
        smart={false}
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
        questions={
          desk.open && desk.tab === "questions" ? desk.pageQuestions : []
        }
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
          <img width={20} height={20} src="./stitch/simge.jpg" alt="" /> Yaprak
        </span>
        <div className="leaf-tabs">
          {(
            [
              ["masa", "Bugün"],
              ["kutuphane", "Belgeler"],
              ["pdf", "PDF"],
              ["hedefler", "Görevler"],
              ["pomodoro", "Pomodoro"],
              ["ayarlar", "Ayarlar"],
            ] as const
          ).map(([id, name]) => (
            <button
              key={id}
              aria-pressed={studioScreen === id}
              onClick={() => {
                desk.setOpen(false);
                desk.setFormula(null);
                setStudioScreen(id);
              }}
            >
              {name}
            </button>
          ))}
          <button
            onClick={() => {
              desk.setFormula(null);
              desk.setTab("notes");
              desk.setOpen(!desk.open || desk.tab !== "notes");
            }}
          >
            Defter
          </button>
          <button onClick={() => void saveAll().catch(() => {})}>
            {dirty() || notesDirty.current() || editorDirty ? "● " : ""}Kaydet
          </button>
        </div>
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
      {paperDialog && (
        <PaperDialog
          mode={paperDialog}
          pattern={page.pattern}
          close={() => setPaperDialog(null)}
          apply={applyPaper}
        />
      )}
      <div className="studio-layout">
        <StitchWorkspace
          paperDialog={setPaperDialog}
          voiceOn={desk.voiceOn}
          voiceStatus={desk.voiceStatus}
          toggleMic={() => void desk.startVoice()}
          editor={editor}
          onEditorDirty={setEditorDirty}
          themeDark={appearance.theme !== "sand"}
          switchTheme={() =>
            setAppearance((a) => ({
              ...a,
              theme: a.theme === "sand" ? "dark" : "sand",
            }))
          }
          screen={studioScreen}
          navigate={(id) => {
            desk.setOpen(false);
            desk.setFormula(null);
            setStudioScreen(id);
          }}
          library={library}
          cards={desk.cards}
          learning={learning}
          reviewCard={desk.patchCard}
          notify={notify}
          pageNote={page.note}
          editPageNote={(note) => updatePage({ note })}
          quickNote={
            studioScreen === "pomodoro" && doc
              ? page.note
              : desk.quickNote?.body || ""
          }
          saveQuickNote={
            studioScreen === "pomodoro" && doc
              ? (note) => updatePage({ note })
              : desk.writeQuickNote
          }
          paperDark={appearance.paper === "night"}
          flipPaper={() =>
            setAppearance((old) => ({
              ...old,
              paper: old.paper === "night" ? "original" : "night",
            }))
          }
          penSize={studioScreen === "pdf" ? actualSize : penSize}
          changePen={
            studioScreen === "pdf" && tool === "highlighter"
              ? setHighlightSize
              : setPenSize
          }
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
              }
            })
          }
          pdfName={doc?.name}
          pdfPage={state.page}
          pdfCount={state.pageCount}
          changePage={go}
          workspaceRef={workspace}
          activeTool={tool}
          save={() => void saveAll().catch(() => {})}
          dirty={dirty() || notesDirty.current()}
          pdfBoard={renderPdfBoard(Math.max(320, viewportWidth))}
          documentId={doc?.id}
          markCount={page.marks.length}
          readerRail={
            <div className="studio-search">
              <div className="rail-switch">
                {(["pages", "marked", "drawn"] as const).map((tab, i) => (
                  <button
                    key={tab}
                    aria-pressed={sideTab === tab}
                    onClick={() => setSideTab(tab)}
                  >
                    {["Sayfa", "Yer İmi", "Çizim"][i]}
                  </button>
                ))}
              </div>
              <button
                aria-label="Yer imi ekle"
                aria-pressed={page.flag === "review"}
                onClick={() =>
                  updatePage({ flag: page.flag === "review" ? "" : "review" })
                }
              >
                {page.flag === "review"
                  ? "★ Yer imini kaldır"
                  : "☆ Yer imi ekle"}
              </button>

              <button
                onClick={() =>
                  updatePage({ flag: page.flag === "done" ? "" : "done" })
                }
              >
                {page.flag === "done" ? "✓ Tamamlandı" : "Sayfayı bitir"}
              </button>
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
              <details className="leaf-advanced">
                <summary>Gelişmiş arama</summary>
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
              </details>
              {documentReply && (
                <section className="pdf-source-reply" aria-label="Belge yanıtı">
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
                  {searching && <small>{indexProgress}</small>}
                  <button
                    onClick={() => {
                      searchToken.current++;
                      stopDocumentJob();
                      setSearching(false);
                      if (!searching) setSearchResults([]);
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
                            .then(() => notify("Kaynak metin kopyalandı."))
                            .catch(() => notify("Kaynak kopyalanamadı."))
                        }
                      >
                        Kopyala
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="studio-thumbs">
                {pdf &&
                  Array.from({ length: state.pageCount }, (_, i) => i + 1)
                    .filter((n) =>
                      sideTab === "pages"
                        ? Math.abs(n - state.page) <= 2
                        : sideTab === "drawn"
                          ? !!state.pages[n]?.marks.length
                          : state.pages[n]?.flag === "review",
                    )
                    .map((n) => (
                      <Thumbnail
                        key={n}
                        pdf={pdf}
                        page={n}
                        data={state.pages[n]}
                        night={appearance.paper === "night"}
                        active={state.page === n}
                        onClick={() => go(n)}
                      />
                    ))}
              </div>
            </div>
          }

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
          pdfTool={(value) => {
            if (value === "formula" || value === "text") {
              if (tutorLocked) {
                notify("Yardım araçları bu oturumda kapalı.");
                return;
              }
              desk.setOpen(false);
            } else desk.setFormula(null);
            if (value !== "formula") setTape(value === "tape");
            if (value === "tape") setTool("rect");
            else if (value === "text") desk.setFormula("text");
            else if (value === "formula") desk.setFormula("math");
            else if (value === "clip") setTool("clip");
            else if (value === "ruler") setTool("line");
            else if (value === "shape") setTool("triangle");
            else if (
              [
                "line",
                "triangle",
                "select",
                "hand",
                "ellipse",
                "rect",
                "arrow",
                "trapezoid",
                "pen",
                "highlighter",
                "eraser",
              ].includes(value)
            )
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
          addTask={(title, tag) => {
            const linked = studioScreen === "pdf" && !!doc;
            const clean = title
              .trim()
              .replace(/^([-*]\s*)?\[[ xX]\]\s*/, "")
              .trim();
            if (!clean) return;
            const task = desk.makeCard(
              {
                title: clean,
                body: "- [ ] " + clean,
                ...(!linked
                  ? { docId: undefined, docName: undefined, page: undefined }
                  : {}),
                tags: tag,
                region:
                  linked &&
                  desk.sourceRegion?.docId === doc?.id &&
                  desk.sourceRegion?.page === state.page
                    ? desk.sourceRegion?.region
                    : undefined,
              },
              false,
            );
            if (task) notify("Görev eklendi · " + clean);
          }}
          editNote={(id, body) => desk.patchCard(id, { body })}
          openScan={async (file) => {
            setSearchOcr(true);
            await ingestFile(file);
          }}
          importFile={(file) => void ingestFile(file)}
          action={(action) => {
            switch (action) {
              case "import":
                void importPdf();
                break;
              case "export":
                if (pdf) void exportPdf();
                else notify("Önce PDF aç.");
                break;
              case "ocr":
                setSearchOcr(true);
                if (pdf) setStudioScreen("pdf");
                else void importPdf();
                break;
              case "solve":
                pickTutorArea();
                notify("Çözüm için sorunun çevresini çiz.");
                break;
              case "question":
                desk.setTab("questions");
                desk.setOpen(true);
                break;
              case "notebook":
                desk.setTab("notes");
                desk.setOpen(true);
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
        <StudyPanel
          hideDock={!!desk.formula}
          desk={desk}
          color={actualColor}
          setTool={setTool}
          markLayer={state.markLayer || "first"}
          isolateLayer={state.isolateLayer || false}
          onLayerChange={setMarkLayer}
        />
      </div>
      {learning.running && studioScreen !== "pomodoro" && (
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
              Çalışma panelinde ders araçlarını, kalıcı Defter’i, soru
              taramasını, deneme optiğini ve kısa sesli komutları bulabilirsin.
              Formül veya Rakam ile oluşturduğun ifadeyi PDF’ye tıklayarak
              yerleştir; Seç aracıyla taşı, köşesinden boyutlandır veya Simge
              ile Defter’e kaydet.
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
