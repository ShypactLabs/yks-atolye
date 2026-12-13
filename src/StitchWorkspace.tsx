import { ambient, updateMetrics } from "./studioActivity";
import { useEffect, useRef, useState } from "react";
import { Reader } from "./Reader";
import { bindFormulaLab } from "./studioFormulaLab";
import { scheduleReview } from "./study";
import type { Meta, NoteCard } from "./types";
import type { LearningDesk } from "./useLearning";
import {
  readWorkingPages,
  writeWorkingPages,
  type WorkingPage,
} from "./studioPages";

export const screens = {
  masa: "Çalışma masası",
  kutuphane: "PDF kütüphanesi",
  pdf: "PDF ve not",
  pomodoro: "Pomodoro",
  hedefler: "Görevler",
  analiz: "Konu ve PDF analizi",
  duzenleyici: "Sayfa düzenleyici",
  formuller: "Formül ve ispat defteri",
  ayarlar: "Ayarlar ve kısayollar",
  acilis: "Açılış",
};
export type StudioScreen = keyof typeof screens;
type Action =
  | "import"
  | "export"
  | "demo"
  | "question"
  | "note"
  | "notebook"
  | "solve"
  | "ocr";
export type Props = {
  paperDialog: (mode: "new" | "change" | "append") => void;
  voiceOn: boolean;
  voiceStatus: string;
  toggleMic: () => void;
  onEditorDirty: (dirty: boolean) => void;
  editor: React.MutableRefObject<{
    dirty: () => boolean;
    save: () => Promise<boolean>;
  }>;
  themeDark: boolean;
  switchTheme: () => void;
  workspaceRef: React.Ref<HTMLDivElement>;
  activeTool: string;
  dirty: boolean;
  save: () => void;
  screen: StudioScreen;
  navigate: (screen: StudioScreen) => void;
  library: Meta[];
  cards: NoteCard[];
  learning: LearningDesk;
  open: (id: string) => void;
  openNote: (card: NoteCard) => void;
  addTask: (title: string, tag: string) => void;
  editNote: (id: string, body: string) => void;
  importFile: (file: File) => void;
  openScan: (file: File) => Promise<void>;
  notify: (text: string) => void;
  pageNote: string;
  editPageNote: (value: string) => void;
  quickNote: string;
  saveQuickNote: (value: string) => void;
  paperDark: boolean;
  flipPaper: () => void;
  penSize: number;
  changePen: (value: number) => void;
  addCard: (body: string) => void;
  reviewCard: (id: string, patch: Partial<NoteCard>) => void;
  pdfName?: string;
  pdfPage: number;
  pdfCount: number;
  changePage: (page: number) => void;
  pdfBoard: React.ReactNode;
  readerRail: React.ReactNode;
  documentId?: string;
  markCount: number;
  layerChange: (id: string, visible: boolean) => void;
  locked: boolean;
  zoom: number;
  zoomBy: (delta: number) => void;
  penColor: string;
  colorChange: (v: string) => void;

  pdfTool: (tool: string) => void;
  pdfUndo: () => void;
  pdfRedo: () => void;
  action: (action: Action) => void;
};
const navigation: [string, StudioScreen][] = [
  ["Bugün", "masa"],
  ["Pomodoro", "pomodoro"],
  ["Görevler", "hedefler"],
  ["Konu & PDF Analiz", "analiz"],
  ["Kaynaklar", "kutuphane"],
  ["Ayarlar", "ayarlar"],
];
function dueCards(cards: NoteCard[], now: number) {
  return cards
    .filter(
      (card) =>
        card.dueAt <= now &&
        (card.reviews ||
          card.errorReason ||
          card.tags.toLocaleLowerCase("tr").includes("tekrar")),
    )
    .sort((a, b) => a.dueAt - b.dueAt);
}
export default function StitchWorkspace(props: Props) {
  const [working, setWorking] = useState<WorkingPage[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [numbered, setNumbered] = useState(false);
  const [processing, setProcessing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const edit = useRef({ working, selected, numbered, processing });
  edit.current = { working, selected, numbered, processing };
  const addFiles = async (files: File[]) => {
    if (edit.current.processing || !files.length) return;
    setProcessing(true);
    try {
      const groups = await Promise.all(files.map(readWorkingPages));
      setWorking((old) => [...old, ...groups.flat()]);
    } catch (error) {
      latest.current.notify((error as Error).message);
    } finally {
      setProcessing(false);
    }
  };
  const exported = useRef({ working, numbered });
  const exportWorking = async () => {
    const data = edit.current;
    if (data.processing || !data.working.length) return false;
    setProcessing(true);
    try {
      const bytes = await writeWorkingPages(data.working, data.numbered);
      if (
        await window.desktop?.exportPdf("Yaprak - Düzenlenen sayfalar", bytes)
      ) {
        exported.current = { working: data.working, numbered: data.numbered };
        latest.current.notify("Yeni PDF kaydedildi.");
        return true;
      }
      return false;
    } catch (error) {
      latest.current.notify((error as Error).message);
    } finally {
      setProcessing(false);
    }
  };
  props.editor.current = {
    dirty: () =>
      edit.current.working.length > 0 &&
      (edit.current.working !== exported.current.working ||
        edit.current.numbered !== exported.current.numbered),
    save: async () => !!(await exportWorking()),
  };
  useEffect(
    () => props.onEditorDirty(props.editor.current.dirty()),
    [working, numbered, processing],
  );
  const [inner, setInner] = useState<Document | null>(null);
  const [filters, setFilters] = useState<Partial<Record<StudioScreen, string>>>(
    {},
  );
  const filter = filters[props.screen] || "all";
  const setFilter = (value: string) =>
    setFilters((old) => ({ ...old, [props.screen]: value }));
  const [query, setQuery] = useState("");
  const [list, setList] = useState(false);
  useEffect(() => {
    if (props.screen === "pdf") {
      if (inner) setInner(null);
      return;
    }
    if (!inner) return;
    inner.documentElement.classList.toggle("day", !props.themeDark);
    const sw = inner.querySelector("button[data-theme-toggle]");
    if (sw) sw.textContent = props.themeDark ? "☀ Açık tema" : "☾ Koyu tema";
  }, [inner, props.themeDark, props.screen]);
  const [minutes, setMinutes] = useState(25);
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const { screen, library, cards, learning } = props;

  useEffect(() => {
    if (!inner) return;
    const put = (id: string, value: string) => {
      const element = inner.getElementById(id);
      if (element) element.textContent = value;
    };
    const timer = learning.running;
    const remaining = timer
      ? Math.max(
          0,
          timer.limit - Math.floor((learning.now - timer.start) / 1000),
        )
      : minutes * 60;
    put(
      "timer-display",
      String(Math.floor(remaining / 60)).padStart(2, "0") +
        ":" +
        String(remaining % 60).padStart(2, "0"),
    );
    for (const b of inner.querySelectorAll<HTMLElement>("[data-mins]"))
      b.setAttribute(
        "aria-pressed",
        String(Number(b.dataset.mins) === minutes),
      );
    put("timer-btn-label", timer ? "Durdur" : "Başlat");
    put("timer-icon", timer ? "pause" : "play_arrow");
    put("splash-status", "Yaprak hazır");
    put("splash-percent", "100%");
    return;
  }, [inner, learning.running, learning.now, minutes]);

  useEffect(() => {
    if (!inner) return;
    const button = (label: string, run: () => void) => {
      const node = inner.createElement("button");
      node.type = "button";
      node.textContent = label;
      node.style.cssText =
        "padding:8px 12px;border:1px solid #546a59;border-radius:7px;text-align:left;color:inherit";
      node.addEventListener("click", (event) => {
        event.stopPropagation();
        run();
      });
      return node;
    };
    const tasks = cards.flatMap((card) =>
      card.body.split("\n").flatMap((line, index) => {
        const match = line.match(/^\s*(?:[-*]\s+)?\[([ xX])\]\s+(.+)$/);
        return match
          ? [{ card, index, done: match[1] !== " ", text: match[2] }]
          : [];
      }),
    );
    const done = tasks.filter((task) => task.done).length;
    for (const id of ["home-todo-badge", "goal-summary"]) {
      const badge = inner.getElementById(id);
      if (badge)
        badge.textContent = `${done} / ${tasks.length} görev tamamlandı`;
    }
    for (const id of ["home-todo-grid", "task-list"]) {
      const grid = inner.getElementById(id);
      if (!grid) continue;
      grid.replaceChildren();
      for (const task of tasks.filter(
        (item) =>
          filter === "all" || (filter === "done" ? item.done : !item.done),
      )) {
        const row = inner.createElement("article");
        row.style.cssText =
          "background:#202e24;border:1px solid #415447;border-radius:9px;padding:14px;display:flex;gap:8px;align-items:center";
        const check = inner.createElement("input");
        check.type = "checkbox";
        check.checked = task.done;
        check.setAttribute("aria-label", task.text);
        check.addEventListener("change", () => {
          const current = latest.current.cards.find(
            (card) => card.id === task.card.id,
          );
          const lines = current?.body.split("\n");
          if (
            !lines ||
            lines[task.index] !== task.card.body.split("\n")[task.index]
          )
            return;
          lines[task.index] = lines[task.index].replace(
            /\[[ xX]\]/,
            check.checked ? "[x]" : "[ ]",
          );
          latest.current.editNote(task.card.id, lines.join("\n"));
        });
        row.append(
          check,
          button(task.text, () => latest.current.openNote(task.card)),
        );
        if (task.card.docId) {
          const origin = inner.createElement("small");
          origin.textContent =
            (task.card.docName || "PDF") + " · s. " + (task.card.page || 1);
          origin.style.cssText =
            "margin-left:auto;max-width:40%;overflow-wrap:anywhere;color:#aacbb3";
          row.append(origin);
        }
        grid.append(row);
      }
      if (!grid.childElementCount) grid.textContent = "Bu görünümde görev yok.";
    }
    for (const b of inner.querySelectorAll<HTMLElement>("button[data-filter]"))
      b.setAttribute("aria-pressed", String(b.dataset.filter === filter));
    const files = inner.querySelector<HTMLElement>(
      '[aria-label="PDF belgeleri"]',
    );
    if (files) {
      files.replaceChildren();
      if (list) files.style.gridTemplateColumns = "1fr";
      else files.style.removeProperty("grid-template-columns");
      const count = inner.getElementById("folder-count");
      if (count) count.textContent = "4 grup · " + library.length + " PDF";
      const groups = [
        (f: Meta) => !!f.completedPages,
        (f: Meta) => cards.some((c) => c.docId === f.id),
        (f: Meta) => (f.pages || 0) <= 20,
        (f: Meta) => (f.pages || 0) > 20,
      ];
      const folders =
        inner.querySelectorAll<HTMLButtonElement>("button.h-full");
      folders.forEach((b, i) => {
        if (!groups[i]) return;
        const matches = library.filter((f) => groups[i](f));
        const label = b.querySelector(".tabular-nums"),
          sub = b.querySelector(".font-body");
        if (label) label.textContent = matches.length + " PDF";
        if (sub)
          sub.textContent =
            cards.filter((c) => matches.some((f) => f.id === c.docId)).length +
            " not";
        b.onclick = () => setFilter("folder" + i);
      });
      const searchBox = inner.querySelector<HTMLInputElement>("#lib-search");
      if (searchBox && inner.activeElement !== searchBox)
        searchBox.value = query;
      const match = library.filter(
        (file) =>
          file.name
            .toLocaleLowerCase("tr")
            .includes(query.toLocaleLowerCase("tr")) &&
          (filter.startsWith("folder")
            ? groups[Number(filter.slice(6))]?.(file)
            : filter === "short" || filter === "long"
              ? groups[filter === "short" ? 2 : 3](file)
              : filter === "card"
                ? cards.some(
                    (card) =>
                      card.docId === file.id && (card.image || card.reviews),
                  )
                : filter === "drawn"
                  ? !!file.drawnPages
                  : true),
      );
      for (const file of match)
        files.append(
          button(file.name + " · s. " + (file.page ?? 1), () =>
            latest.current.open(file.id),
          ),
        );
      if (query.trim())
        for (const card of cards
          .filter((c) =>
            (c.title + " " + c.body)
              .toLocaleLowerCase("tr")
              .includes(query.toLocaleLowerCase("tr")),
          )
          .slice(0, 50)) {
          files.append(
            button("Not · " + card.title, () => latest.current.openNote(card)),
          );
        }
      if (!files.childElementCount)
        files.textContent = "Bu görünümde sonuç bulunamadı.";
    }
    if (screen === "analiz") {
      const replace = (selector: string, text: string) => {
        const el = inner.querySelector(selector);
        if (el) el.textContent = text;
      };
      const exams = learning.data.exams;
      const scored = exams.reduce(
        (sum, exam) => sum + exam.correct + exam.wrong,
        0,
      );
      const correct = exams.reduce((sum, exam) => sum + exam.correct, 0);
      replace(
        'main [data-component-type="badge"] [data-design-text-token]',
        scored
          ? "Genel doğruluk: %" + Math.round((correct / scored) * 100)
          : "Puanlanmış deneme yok",
      );
      const statistics = inner.querySelectorAll(
        "main > section:first-of-type .font-headline",
      );
      [
        cards.filter((c) => /işlem|dikkat/.test(c.errorReason || "")).length,
        cards.filter((c) => /kavram|konu/.test(c.errorReason || "")).length,
        cards.filter((c) => c.reviews > 0).length,
      ].forEach((count, index) => {
        if (statistics[index]) statistics[index].textContent = count + " soru";
      });
      const first = inner.querySelector(".pdf-stat-card");
      const grid =
        inner.getElementById("studio-live-analysis") || first?.parentElement;
      if (grid) {
        grid.id = "studio-live-analysis";
        grid.replaceChildren();
        const enabled = library.filter(
          (file) =>
            filter === "all" ||
            cards.some(
              (card) =>
                card.docId === file.id &&
                (filter === "mat"
                  ? card.subject === "mat"
                  : ["fizik", "kimya", "biyo"].includes(card.subject)),
            ),
        );
        for (const file of enabled)
          grid.append(
            button(
              file.name +
                " · " +
                (file.completedPages ?? 0) +
                " tamamlanan sayfa",
              () => latest.current.open(file.id),
            ),
          );
        if (!enabled.length) grid.textContent = "Bu görünümde PDF bulunamadı.";
      }
      const queue = dueCards(cards, Math.max(learning.now, Date.now()));
      const card = queue[0];
      replace("#fsrs-counter", queue.length + " kart");
      replace("#fsrs-topic", card?.title || "Bekleyen tekrar yok");
      replace("#fsrs-status", card?.docName || (card ? "Defter kartı" : ""));
      replace(
        "#fsrs-question",
        card
          ? card.trigger || card.title
          : "Bir notu tekrar kartı olarak ekleyebilirsin.",
      );
      replace("#fsrs-answer", card?.body || "");
      const answer = inner.getElementById("fsrs-answer");
      const reveal = inner.getElementById(
        "fsrs-reveal-btn",
      ) as HTMLButtonElement | null;
      if (answer && answer.dataset.card !== card?.id) {
        answer.hidden = true;
        answer.dataset.card = card?.id || "";
      }
      if (reveal) {
        reveal.disabled = !card;
        reveal.textContent = answer?.hidden ? "Cevabı göster" : "Cevabı gizle";
      }
      for (const grade of inner.querySelectorAll<HTMLButtonElement>(
        ".fsrs-rate-btn",
      )) {
        grade.disabled = !card;
        const labels: Record<string, string> = {
          "1": "Unuttum",
          "3": "Zor",
          "7": "Kolay",
        };
        grade.textContent =
          labels[grade.dataset.days || ""] || grade.textContent;
      }
    }
    if (screen === "masa") {
      const hero =
        inner.querySelector("main > article") ||
        inner.querySelector("main article");
      const recent = [...inner.querySelectorAll("main section h2")].find((h) =>
        h.textContent?.includes("Son Açılan PDF"),
      );
      const searchGrid = recent?.closest("section")?.lastElementChild;
      if (searchGrid) {
        searchGrid.replaceChildren();
        for (const file of library.slice(0, 6))
          searchGrid.append(
            button(file.name + " · s. " + (file.page ?? 1), () =>
              latest.current.open(file.id),
            ),
          );
        if (!library.length) searchGrid.textContent = "Henüz PDF açılmadı.";
        const count = recent?.nextElementSibling;
        if (count) count.textContent = library.length + " belge";
      }
      const last = library[0];
      if (hero) {
        const cover = hero.querySelector<HTMLElement>("[role=img]");
        if (cover) {
          cover.textContent = last?.name || "PDF";
          cover.setAttribute("aria-label", cover.textContent);
          cover.style.overflowWrap = "anywhere";
          cover.style.overflow = "hidden";
        }
        const meta = hero.querySelector<HTMLElement>(
          ".font-mono:not(.tabular-nums)",
        );
        if (meta)
          meta.textContent = last
            ? new Date(last.updatedAt).toLocaleDateString("tr-TR")
            : "Yerel";
        const percent = last
          ? Math.min(
              100,
              Math.round(((last.page || 1) * 100) / (last.pages || 1)),
            )
          : 0;
        const indicators = hero.querySelectorAll(".tabular-nums");
        if (indicators[0])
          indicators[0].textContent = last
            ? "Sayfa " + last.page + " / " + last.pages
            : "—";
        if (indicators[1]) indicators[1].textContent = "%" + percent;
        hero
          .querySelectorAll<HTMLElement>(".grid-cols-5>div")
          .forEach(
            (bar, i) =>
              (bar.style.background = i * 20 < percent ? "#79db8d" : "#2b392e"),
          );

        const title = hero.querySelector("h2");
        if (title) title.textContent = last?.name || "İlk PDF’ini aç";
        const desc = hero.querySelector("p");
        if (desc)
          desc.textContent = last
            ? cards.filter((c) => c.docId === last.id).length + " bağlı not"
            : "Kendi PDF’ini seçerek çalışmaya başla.";
      }
    }
    updateMetrics(inner, learning.data, cards, library, done, learning.now);
  }, [
    inner,
    screen,
    library,
    cards,
    filter,
    list,
    query,
    learning.data.exams,
    learning.data.sessions,
    Math.floor(learning.now / 60000),
  ]);

  useEffect(() => {
    const grid = inner?.getElementById("page-grid");
    if (grid && inner) {
      const insert = inner.getElementById("insert-clean-page-btn");
      grid.replaceChildren();
      const hint = inner.getElementById("selected-counter");
      if (hint) hint.textContent = `${selected.length} sayfa seçili`;
      for (const [index, item] of working.entries()) {
        const article = inner.createElement("article");
        article.style.cssText =
          "display:grid;gap:10px;padding:18px;border:1px solid #496050;border-radius:10px;background:#243429";
        const label = inner.createElement("label");
        const check = inner.createElement("input");
        check.type = "checkbox";
        check.checked = selected.includes(item.id);
        check.setAttribute("aria-label", item.title);
        check.addEventListener("change", () =>
          setSelected((old) =>
            check.checked
              ? [...old, item.id]
              : old.filter((id) => id !== item.id),
          ),
        );
        label.append(check, inner.createTextNode(" " + item.title));
        const position = inner.createElement("span");
        position.textContent = `Sayfa ${index + 1}${item.turn ? " · " + item.turn + "°" : ""}`;
        article.append(label, position);
        const controls = inner.createElement("div");
        controls.style.cssText = "display:flex;gap:8px";
        for (const delta of [-1, 1]) {
          const move = inner.createElement("button");
          move.type = "button";
          move.textContent = delta < 0 ? "← Önce" : "Sonra →";
          move.disabled =
            processing || index + delta < 0 || index + delta >= working.length;
          move.style.cssText =
            "padding:5px 9px;border:1px solid #58705b;border-radius:7px";
          move.onclick = () =>
            setWorking((old) => {
              const next = old.slice(),
                k = next.findIndex((v) => v.id === item.id);
              if (k < 0 || !next[k + delta]) return old;
              [next[k], next[k + delta]] = [next[k + delta], next[k]];
              return next;
            });
          controls.append(move);
        }
        article.append(controls);
        grid.append(article);
      }
      if (!working.length)
        grid.textContent = "Düzenlemek için PDF dosyası ekle.";
      if (insert) grid.append(insert);
      for (const id of [
        "export-merged-btn",
        "export-selection-btn",
        "rotate-selected-btn",
        "delete-selected-btn",
      ]) {
        const button = inner.getElementById(id) as HTMLButtonElement | null;
        if (button)
          button.disabled =
            processing ||
            (id.includes("selected") || id === "export-selection-btn"
              ? !selected.length
              : !working.length);
      }
      const counter = inner.getElementById("watermark-btn");
      counter?.setAttribute("aria-pressed", String(numbered));
    }
  }, [inner, working, selected, numbered, processing]);
  useEffect(() => {
    if (!inner || screen !== "pomodoro") return;
    const note = inner.querySelector<HTMLTextAreaElement>("#quick-sol-note");
    if (note && note !== inner.activeElement) note.value = props.quickNote;
  }, [inner, screen, props.quickNote]);
  useEffect(() => {
    if (!inner) return;
    if (screen === "ayarlar") {
      const controls = inner.querySelectorAll("button[role=switch]");
      controls[0]?.setAttribute("aria-checked", String(props.paperDark));
      controls[0]?.setAttribute("aria-label", "PDF koyu okuma filtresi");
      const input = inner.querySelector<HTMLInputElement>("#pen-size");
      if (input && input !== inner.activeElement)
        input.value = String(props.penSize);
      const label = inner.getElementById("pen-size-label");
      if (label) label.textContent = props.penSize + " pt";
    }
  }, [inner, screen, props.quickNote, props.paperDark, props.penSize]);
  const attach = () => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    const fakeBar = doc.querySelector<HTMLElement>("body>div>header.h-10");
    if (fakeBar) fakeBar.remove();
    const root = doc.querySelector<HTMLElement>("body>div[data-stitch-vh]");
    if (root) root.style.minHeight = "100vh";
    const style = doc.createElement("style");
    style.textContent =
      "[hidden]{display:none!important}.paper-opt[aria-pressed=true],.timer-mode[aria-pressed=true],.sound-opt[aria-pressed=true],.opt-btn[aria-pressed=true],button[data-filter][aria-pressed=true]{background:#79db8d;color:#102516}.paper-opt[aria-pressed=false],.timer-mode[aria-pressed=false],.opt-btn[aria-pressed=false],.sound-opt[aria-pressed=false],button[data-filter][aria-pressed=false]{background:#23322a;color:#dfe4db}.toggle-btn[aria-checked=false]{background:#4b574d}.toggle-btn[aria-checked=false] span{left:4px;background:white}";
    doc.head.append(style);
    style.textContent +=
      "html.day body,html.day [class*=bg-dark-surface],html.day aside,html.day main{background:#f3f7ef!important;color:#203325!important}html.day [class*=text-dark-on-surface],html.day [class*=text-dark-primary],html.day [class*=text-dark-secondary],html.day button{color:#1a472c!important}html.day button:not([aria-pressed=true]){background:#dfebdf!important}aside{overflow-y:auto;flex-shrink:0}main{min-width:0}";
    style.textContent +=
      "@media(max-width:1050px){body>div[data-stitch-vh]>div:has(>aside){display:block!important}body>div[data-stitch-vh]>div>aside{display:none!important}main{padding:18px!important;overflow:auto}main h1{font-size:28px!important;line-height:1.2!important}}";
    for (const el of doc.querySelectorAll("span")) {
      if (!el.textContent?.includes("Gece Modu") || el.textContent.length > 70)
        continue;
      const b = doc.createElement("button");
      b.dataset.themeToggle = "1";
      b.onclick = (e) => {
        e.stopPropagation();
        latest.current.switchTheme();
      };
      el.replaceWith(b);
      break;
    }
    if (latest.current.screen === "pomodoro") {
      ambient(doc);
    }
    if (latest.current.screen === "ayarlar") {
      const options = doc.querySelectorAll<HTMLButtonElement>(".paper-opt");
      const paper = (i: number) =>
        options.forEach((b, j) =>
          b.setAttribute("aria-pressed", String(i === j)),
        );
      paper(Number(localStorage.getItem("studio-paper") || 0));
      options.forEach(
        (button, i) =>
          (button.onclick = () => {
            localStorage.setItem("studio-paper", String(i));
            paper(i);
          }),
      );
      doc
        .querySelectorAll<HTMLButtonElement>("[role=switch]")
        .forEach((b, i) => {
          if (!i) return;
          const key = ["", "studio-score", "leaf-notes", "studio-f9"][i];
          b.setAttribute(
            "aria-label",
            b.previousElementSibling?.firstElementChild?.textContent || key,
          );
          b.setAttribute(
            "aria-checked",
            String(
              key === "leaf-notes"
                ? localStorage.getItem(key) === "on"
                : localStorage.getItem(key) !== "off",
            ),
          );
          b.onclick = () => {
            const on = b.getAttribute("aria-checked") !== "true";
            localStorage.setItem(key, on ? "on" : "off");
            b.setAttribute("aria-checked", String(on));
          };
        });
    }
    if (latest.current.screen === "kutuphane")
      doc.getElementById("lib-search")?.focus();
    if (latest.current.screen === "formuller")
      bindFormulaLab(doc, (text) => latest.current.addCard(text));
    setInner(doc);
    const addTask = () => {
      const input = doc.querySelector<HTMLInputElement>(
        "#home-todo-input,#new-task-input",
      );
      const title = input?.value.trim();
      if (!input || !title) return;
      latest.current.addTask(
        title,
        doc.querySelector<HTMLSelectElement>("#new-task-tag")?.value || "Görev",
      );
      input.value = "";
      if (
        latest.current.screen === "hedefler" ||
        latest.current.screen === "masa"
      )
        setFilter("all");
    };
    doc.addEventListener("submit", (event) => {
      event.preventDefault();
      if ((event.target as Element)?.id === "add-task-form") addTask();
    });
    doc.addEventListener("keydown", (event) => {
      if (event.ctrlKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        latest.current.paperDialog("new");
        return;
      }
      if (event.ctrlKey && event.key.toLowerCase() === "s") {
        event.preventDefault();
        latest.current.save();
        return;
      }
      if (event.key === "F9" && localStorage.getItem("studio-f9") !== "off") {
        event.preventDefault();
        if (!event.repeat) {
          const l = latest.current.learning;
          if (l.running) l.stop();
          else
            l.start(
              "studio-pomodoro",
              doc.getElementById("timer-display")?.dataset.activeMinutes === "5"
                ? "break"
                : "study",
              Number(
                doc.getElementById("timer-display")?.dataset.activeMinutes,
              ) || 25,
            );
        }
        return;
      }
      if (
        (event.target as HTMLElement).closest(
          "input,textarea,[contenteditable]",
        )
      )
        return;
      if (
        (event.ctrlKey &&
          ["a", "o", "s", "k"].includes(event.key.toLowerCase())) ||
        (event.altKey && ["ArrowLeft", "ArrowRight"].includes(event.key)) ||
        event.key === "Delete"
      ) {
        event.preventDefault();
        window.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: event.key,
            code: event.code,
            ctrlKey: event.ctrlKey,
            altKey: event.altKey,
            bubbles: true,
          }),
        );
      }
    });
    doc.addEventListener("keydown", (event) => {
      if (
        event.key === "Enter" &&
        ["home-todo-input", "new-task-input"].includes(
          (event.target as Element)?.id,
        )
      ) {
        event.preventDefault();
        addTask();
      }
    });
    doc.addEventListener("input", (event) => {
      const target = event.target as HTMLInputElement;
      if (target.id === "lib-search") setQuery(target.value);
      if (target.id === "pen-size")
        latest.current.changePen(Number(target.value));
      if (target.id === "quick-sol-note" || target.id === "clean-note-editor")
        latest.current.saveQuickNote(target.value);
    });
    doc.addEventListener("change", (event) => {
      const input = event.target as HTMLInputElement;
      if (input.type === "file" && input.files?.[0]) {
        latest.current.importFile(input.files[0]);
        input.value = "";
      }
    });
    doc.addEventListener("dragover", (event) => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    });
    doc.addEventListener("drop", (event) => {
      const file = event.dataTransfer?.files[0];
      if (file) {
        event.preventDefault();
        if (latest.current.screen === "duzenleyici") void addFiles([file]);
        else latest.current.importFile(file);
      }
    });
    doc.addEventListener("click", (event) => {
      const target = (
        event.target as Element | null
      )?.closest<HTMLButtonElement>("button,a");
      if (!target) return;
      const label = (
        target.getAttribute("aria-label") ||
        target.textContent ||
        ""
      )
        .trim()
        .replace(/\s+/g, " ");
      const p = latest.current;
      const go = navigation.find(
        ([name]) => label === name || label.endsWith(" " + name),
      );
      if (target.matches("a")) event.preventDefault();
      if (go) {
        p.navigate(go[1]);
        return;
      }
      if (
        p.screen === "analiz" &&
        target.matches("a") &&
        target.closest("main")
      ) {
        if (["İntegral", "Fonksiyonlar", "Türev"].includes(label))
          p.navigate("formuller");
        else {
          setQuery(label);
          p.navigate("kutuphane");
        }
        return;
      }
      if (target.getAttribute("aria-disabled") === "true") return;
      if (p.screen === "ayarlar" && label === "PDF koyu okuma filtresi") {
        p.flipPaper();
        return;
      }
      if (p.screen === "duzenleyici") {
        const data = edit.current;
        if (target.id === "add-pdf-btn") {
          fileInput.current?.click();
          return;
        }
        if (target.id === "export-selection-btn") {
          if (!data.selected.length || data.processing) return;
          setProcessing(true);
          void writeWorkingPages(
            data.working.filter((item) => data.selected.includes(item.id)),
            data.numbered,
          )
            .then(async (bytes) => {
              if (await window.desktop?.exportPdf("Seçili sayfalar.pdf", bytes))
                p.notify("Seçili sayfalar kaydedildi.");
            })
            .catch((e) => p.notify(e.message))
            .finally(() => setProcessing(false));
          return;
        }
        if (target.id === "export-merged-btn") {
          void exportWorking();
          return;
        }
        if (target.id === "insert-clean-page-btn") {
          setWorking((old) => [
            ...old,
            { id: crypto.randomUUID(), title: "Boş not sayfası", turn: 0 },
          ]);
          return;
        }
        if (target.id === "rotate-selected-btn") {
          setWorking((old) =>
            old.map((row) =>
              data.selected.includes(row.id)
                ? { ...row, turn: (row.turn + 90) % 360 }
                : row,
            ),
          );
          return;
        }
        if (target.id === "delete-selected-btn") {
          setWorking((old) =>
            old.filter((row) => !data.selected.includes(row.id)),
          );
          setSelected([]);
          return;
        }
        if (target.id === "watermark-btn") {
          setNumbered((value) => !value);
          p.notify(
            data.numbered
              ? "Sayfa numarası kapatıldı."
              : "Yeni PDF’ye sayfa numarası eklenecek.",
          );
          return;
        }
        if (target.id === "ocr-btn") {
          if (!data.working.length) {
            p.action("ocr");
            return;
          }
          if (data.processing) return;
          setProcessing(true);
          void writeWorkingPages(data.working, data.numbered)
            .then((bytes) =>
              p.openScan(
                new File(
                  [Uint8Array.from(bytes)],
                  "Yaprak - OCR çalışma kopyası.pdf",
                  { type: "application/pdf" },
                ),
              ),
            )
            .catch((error) => p.notify(error.message))
            .finally(() => setProcessing(false));
          return;
        }
      }
      if (target.dataset.subj && target.tagName === "BUTTON") {
        setFilter(target.dataset.subj);
        return;
      }
      if (target.id === "fsrs-reveal-btn") {
        const answer = doc.getElementById("fsrs-answer");
        if (answer) {
          answer.hidden = !answer.hidden;
          target.textContent = answer.hidden ? "Cevabı göster" : "Cevabı gizle";
        }
        return;
      }
      if (target.classList.contains("fsrs-rate-btn")) {
        const card = dueCards(p.cards, Date.now())[0];
        const days = target.dataset.days;
        if (card && (days === "1" || days === "3" || days === "7")) {
          p.reviewCard(
            card.id,
            scheduleReview(card, days === "1" ? 2 : days === "3" ? 3 : 5),
          );
        }
        return;
      }
      if (target.dataset.filter) {
        setFilter(target.dataset.filter);
        return;
      }
      if (target.dataset.mins) {
        const value = Number(target.dataset.mins);
        p.learning.stop();
        setMinutes(value);
        return;
      }
      if (
        target.id === "home-todo-add" ||
        target.matches("#add-task-form button[type=submit]")
      ) {
        event.preventDefault();
        addTask();
        return;
      }
      if (target.id === "timer-toggle") {
        if (p.learning.running) p.learning.stop();
        else {
          const mode =
            Number(
              doc
                .querySelector("[data-active-minutes]")
                ?.getAttribute("data-active-minutes"),
            ) || 25;
          p.learning.start(
            "studio-pomodoro",
            mode === 5 ? "break" : "study",
            mode,
          );
        }
        return;
      }
      if (target.id === "timer-reset") {
        p.learning.stop();
        return;
      }
      if (label.includes("Formüller") || label.includes("Formül & Özet")) {
        p.navigate("formuller");
        return;
      }
      if (label.includes("PDF veya not ara")) {
        setFilter("all");
        setQuery("");
        p.navigate("kutuphane");
        return;
      }
      if (label.includes("Gece Modu")) {
        p.flipPaper();
        return;
      }
      if (label.includes("Temiz Sayfa Aç") || label.includes("Temiz Kâğıt")) {
        p.paperDialog("new");
        return;
      }
      if (label.includes("Dosya Seç")) {
        event.preventDefault();
        p.action("import");
        return;
      }
      if (label.includes("Kaldığın Yerden Aç")) {
        p.library[0] ? p.open(p.library[0].id) : p.action("import");
      } else if (label === "Liste görünümü") setList(true);
      else if (label === "Izgara görünümü") setList(false);
      else if (/PDF ekle|PDF aç|Dosya Ekle/.test(label)) p.action("import");
      else if (label.includes("PDF dışa aktar")) p.action("export");
      else if (
        label.includes("Çalışma Sayfası") ||
        label.includes("Matematik & Geometri")
      )
        p.action("note");
      else if (label.includes("Formül & Özet")) p.navigate("formuller");
    });
  };
  useEffect(() => {
    inner
      ?.getElementById("timer-display")
      ?.setAttribute("data-active-minutes", String(minutes));
  }, [inner, minutes]);

  return (
    <section className="stitch-workspace" aria-label="Yaprak çalışma alanı">
      <details
        className="screen-menu"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget))
            e.currentTarget.open = false;
        }}
      >
        <summary>Menü</summary>
        <nav
          aria-label="Yaprak ekranları"
          onClick={(e) => {
            if ((e.target as Element).closest("button"))
              e.currentTarget.closest("details")!.open = false;
          }}
        >
          {(Object.entries(screens) as [StudioScreen, string][])
            .filter(
              ([id]) =>
                ![
                  "acilis",
                  "masa",
                  "hedefler",
                  "kutuphane",
                  "pomodoro",
                  "ayarlar",
                  "pdf",
                ].includes(id),
            )
            .map(([id, title]) => (
              <button
                key={id}
                aria-current={screen === id ? "page" : undefined}
                onClick={() => {
                  setFilter("all");
                  setQuery("");
                  props.navigate(id);
                }}
              >
                {title}
              </button>
            ))}
          <button onClick={() => props.paperDialog("new")}>
            Yeni defter · Ctrl+N
          </button>
          <button onClick={() => props.action("demo")}>
            Özgün örnek PDF’yi aç
          </button>
          <button onClick={() => props.action("import")}>PDF aç</button>
          <button onClick={() => props.action("question")}>Soru seç</button>
          {screen === "acilis" && (
            <button onClick={() => props.navigate("masa")}>
              Çalışma masasına geç
            </button>
          )}
        </nav>
      </details>
      <input
        type="file"
        ref={fileInput}
        accept="application/pdf,.pdf"
        multiple
        hidden
        aria-label="Düzenlenecek PDF dosyaları"
        onChange={(event) => {
          void addFiles(Array.from(event.currentTarget.files || []));
          event.currentTarget.value = "";
        }}
      />
      {screen === "pdf" ? (
        <Reader {...props} />
      ) : (
        <iframe
          key={screen}
          ref={frame}
          onLoad={attach}
          title={screens[screen]}
          sandbox="allow-same-origin"
          src={`./stitch/${screen}.html`}
        />
      )}
    </section>
  );
}
