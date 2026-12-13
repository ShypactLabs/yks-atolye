import {
  voiceCapture,
  ambient,
  bindSheet,
  updateMetrics,
} from "./studioActivity";
import { numericFormula } from "./liveFormula";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  pomodoro: "Soru ve Pomodoro",
  hedefler: "Günlük hedefler",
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
type Props = {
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
  answer: (value: string) => void;
  nextQuestion: () => void;
  question?: { number: number; answer?: string };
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
  ["Soru & Pomodoro", "pomodoro"],
  ["Günlük Hedefler", "hedefler"],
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
  const exportWorking = async () => {
    const data = edit.current;
    if (data.processing || !data.working.length) return;
    setProcessing(true);
    try {
      const bytes = await writeWorkingPages(data.working, data.numbered);
      if (
        await window.desktop?.exportPdf("Atölye - Düzenlenen sayfalar", bytes)
      )
        latest.current.notify("Yeni PDF kaydedildi.");
    } catch (error) {
      latest.current.notify((error as Error).message);
    } finally {
      setProcessing(false);
    }
  };
  const [inner, setInner] = useState<Document | null>(null);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [list, setList] = useState(false);
  const opticalKey =
    "studio-optical:" +
    JSON.stringify([props.documentId || "free", props.pdfPage]);
  const [sheetAnswers, setSheetAnswers] = useState<
    Record<string, { index: number; answers: string[] }>
  >({});
  const readAnswers = () => {
    try {
      const value = JSON.parse(localStorage.getItem(opticalKey) || "null");
      if (
        Number.isInteger(value?.index) &&
        value.index >= 0 &&
        value.index < 200 &&
        Array.isArray(value.answers)
      )
        return value as { index: number; answers: string[] };
    } catch {}
    return { index: 0, answers: [] as string[] };
  };
  const optical = sheetAnswers[opticalKey] || readAnswers();
  const changeAnswer = (update: (old: typeof optical) => typeof optical) => {
    const next = update(optical);
    setSheetAnswers((old) => ({ ...old, [opticalKey]: next }));
    try {
      localStorage.setItem(opticalKey, JSON.stringify(next));
    } catch {
      props.notify("Optik yanıtları diske kaydedilemedi.");
    }
  };
  const setOptical = useRef(changeAnswer);
  setOptical.current = changeAnswer;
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
    put("splash-status", "Atölye hazır");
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
      node.addEventListener("click", run);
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
      if (count) count.textContent = "4 klasör · " + library.length + " PDF";
      const groups = [
        /fen|biyo|kimya|fizik/i,
        /mat|geometri/i,
        /not|özet/i,
        /deneme/i,
      ];
      const folders =
        inner.querySelectorAll<HTMLButtonElement>("button.h-full");
      folders.forEach((b, i) => {
        if (!groups[i]) return;
        const matches = library.filter((f) =>
          groups[i].test(f.name.toLocaleLowerCase("tr")),
        );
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
            ? groups[Number(filter.slice(6))]?.test(
                file.name.toLocaleLowerCase("tr"),
              )
            : filter === "tyt" || filter === "ayt"
              ? file.name.toLowerCase().includes(filter)
              : filter === "card"
                ? cards.some(
                    (card) =>
                      card.docId === file.id && (card.image || card.reviews),
                  )
                : filter === "drawn"
                  ? cards.some((card) => card.docId === file.id && card.stamp)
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
        grid.append(article);
      }
      if (!working.length)
        grid.textContent = "Düzenlemek için PDF dosyası ekle.";
      if (insert) grid.append(insert);
      for (const id of [
        "export-merged-btn",
        "compress-btn",
        "rotate-selected-btn",
        "delete-selected-btn",
      ]) {
        const button = inner.getElementById(id) as HTMLButtonElement | null;
        if (button)
          button.disabled =
            processing ||
            (id.includes("selected") ? !selected.length : !working.length);
      }
      const counter = inner.getElementById("watermark-btn");
      counter?.setAttribute("aria-pressed", String(numbered));
    }
  }, [inner, working, selected, numbered, processing]);
  useEffect(() => {
    if (!inner || screen !== "pomodoro") return;
    const number = inner.getElementById("q-number");
    if (number)
      number.textContent = props.question
        ? `Soru ${props.question.number}`
        : "Serbest optik · " + (optical.index + 1);
    const note = inner.querySelector<HTMLTextAreaElement>("#quick-sol-note");
    if (note && note !== inner.activeElement) note.value = props.quickNote;
    for (const node of inner.querySelectorAll<HTMLButtonElement>("button")) {
      const letter = node.textContent?.trim() || "";
      if (/^[A-E]$/.test(letter)) {
        node.disabled = false;
        node.setAttribute(
          "aria-pressed",
          String(
            (props.question
              ? props.question.answer
              : optical.answers[optical.index]) === letter,
          ),
        );
      }
    }
  }, [inner, screen, props.question, props.quickNote, optical]);
  useEffect(() => {
    if (!inner) return;
    if (screen === "pdf") {
      const notes =
        inner.querySelector<HTMLTextAreaElement>("#clean-note-editor");
      if (notes && notes !== inner.activeElement) notes.value = props.quickNote;
    }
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
  useEffect(() => {
    if (!inner || screen !== "pdf") return;
    const zoom = inner.querySelector(
      '[aria-label="Yakınlaştır"]',
    )?.previousElementSibling;
    if (zoom) zoom.textContent = "%" + Math.round(props.zoom * 100);
    inner.querySelectorAll<HTMLButtonElement>("[data-color]").forEach((b) => {
      b.style.outline =
        b.dataset.color === props.penColor ? "2px solid currentColor" : "none";
      b.setAttribute(
        "aria-pressed",
        String(b.dataset.color === props.penColor),
      );
    });
    const value = props.question
      ? props.question.answer
      : optical.answers[optical.index];
    const counter = inner.getElementById("studio-current-q");
    if (counter)
      counter.textContent = props.question
        ? "Soru " + props.question.number
        : "Optik " + (optical.index + 1);
    inner
      .querySelectorAll<HTMLElement>("[data-answer-letter]")
      .forEach((button) => {
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.answerLetter === value),
        );
      });
    const link = inner.getElementById("jump-to-q3-btn");
    const source = props.cards.find(
      (c) => c.region && c.docId === props.documentId,
    );
    if (link) {
      link.textContent = source
        ? "↗ " + source.title + " · s. " + source.page
        : "Alıntı kırp";
      link.title = link.textContent;
    }
    const tabs = inner
      .querySelector('[aria-label="Yeni PDF sekmesi"]')
      ?.parentElement?.querySelectorAll(":scope > span");
    if (tabs?.length === 3) {
      tabs[0].textContent =
        (props.pdfName || "PDF aç") +
        " · " +
        props.pdfPage +
        " · " +
        props.markCount +
        " çizim";
      tabs[1].textContent = "Kaynaklar";
      tabs[2].textContent = "Defter";
      tabs.forEach((tab, i) => {
        const t = tab as HTMLElement;
        t.tabIndex = 0;
        t.setAttribute("role", "button");
        t.onclick = () => {
          if (i === 1) latest.current.navigate("kutuphane");
          else latest.current.action(i === 2 ? "notebook" : "import");
        };
        t.onkeydown = (e) => {
          if (e.key === "Enter") t.click();
        };
      });
    }
    const title = inner.getElementById("active-pdf-heading");
    if (title) title.textContent = props.pdfName || "PDF aç";
    const site = inner.getElementById("pdf-sheet");
    if (site) {
      for (const child of Array.from(site.children)) {
        if (
          child.id !== "studio-pdf-board" &&
          child instanceof inner.defaultView!.HTMLElement
        )
          child.hidden = true;
      }
    }
    const next = inner.querySelector('[aria-label="Sonraki sayfa"]');
    if (next?.previousElementSibling)
      next.previousElementSibling.textContent = props.pdfName
        ? `${props.pdfPage} / ${props.pdfCount}`
        : "—";
  }, [
    inner,
    screen,
    props.pdfName,
    props.pdfPage,
    props.pdfCount,
    props.markCount,
    props.question,
    optical.index,
    optical.answers[optical.index],
    props.cards,
    props.documentId,
    props.zoom,
    props.penColor,
  ]);
  useEffect(() => {
    if (!inner || screen !== "pdf" || !inner.getElementById("clean-sheet-box"))
      return;
    return bindSheet(
      inner,
      "sheet:" + JSON.stringify([props.documentId, props.pdfPage]),
      () => latest.current.penColor,
      props.notify,
    );
  }, [inner, screen, props.documentId, props.pdfPage]);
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
    if (latest.current.screen === "pomodoro") {
      ambient(doc);
      const prev = doc.createElement("button");
      prev.textContent = "Önceki";
      prev.className = "font-label text-dark-primary";
      prev.onclick = () =>
        setOptical.current((old) => ({
          ...old,
          index: Math.max(0, old.index - 1),
        }));
      if (!latest.current.question)
        doc.getElementById("q-number")?.before(prev);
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
          const key = ["", "studio-score", "studio-atlas", "studio-f9"][i];
          b.setAttribute(
            "aria-label",
            b.previousElementSibling?.firstElementChild?.textContent || key,
          );
          b.setAttribute(
            "aria-checked",
            String(localStorage.getItem(key) !== "off"),
          );
          b.onclick = () => {
            const on = b.getAttribute("aria-checked") !== "true";
            localStorage.setItem(key, on ? "on" : "off");
            b.setAttribute("aria-checked", String(on));
          };
        });
    }
    if (latest.current.screen === "pdf") {
      const paper = doc.getElementById("clean-sheet-box")!;
      paper.classList.remove("paper-lined-dark");
      paper.classList.add(
        [
          "paper-dots-dark",
          "paper-grid-dark",
          "paper-lined-dark",
          "paper-plain",
        ][Number(localStorage.getItem("studio-paper") || 0)] || "paper-plain",
      );
      doc.getElementById("formula-preview")!.style.display = "none";
      const show = localStorage.getItem("studio-atlas") !== "off";
      doc.getElementById("formula-atlas")!.hidden = !show;
      doc
        .getElementById("toggle-atlas-btn")!
        .setAttribute("aria-pressed", String(show));

      for (const sheet of Array.from(document.styleSheets)) {
        if (!sheet.href || !sheet.href.startsWith(location.origin + "/"))
          continue;
        const link = doc.createElement("link");
        link.rel = "stylesheet";
        link.href = sheet.href;
        doc.head.append(link);
      }
      const rail = doc.getElementById("pdf-left-rail")!;
      rail.replaceChildren();
      const answers = doc.querySelector<HTMLElement>(
        '[aria-label="Hızlı şık seçimi"]',
      )!;
      const counter = doc.createElement("span");
      counter.id = "studio-current-q";
      answers.prepend(counter);
      for (const b of answers.querySelectorAll("button")) {
        b.dataset.answerLetter = b.textContent!.trim()[1];
        b.className = "opt-btn px-1.5 py-1 rounded-sm font-mono text-mono-sm";
      }
      const next = doc.createElement("button");
      next.setAttribute("aria-label", "Sonraki soru");
      next.textContent = "›";
      next.onclick = () => {
        if (latest.current.question) latest.current.nextQuestion();
        else
          setOptical.current((old) => ({
            ...old,
            index: Math.min(199, old.index + 1),
          }));
      };
      answers.append(next);
      doc.getElementById("pdf-sheet")!.before(answers);

      rail.style.justifyContent = "flex-start";
      bindReader(doc, () => latest.current);
      voiceCapture(
        doc,
        (text) => {
          const editor =
            doc.querySelector<HTMLTextAreaElement>("#clean-note-editor")!;
          editor.value = [editor.value, text].filter(Boolean).join("\n");
          latest.current.saveQuickNote(editor.value);
        },
        latest.current.notify,
      );
      const host = doc.createElement("div");
      host.id = "studio-pdf-board";
      host.style.cssText =
        "position:relative;z-index:25;max-width:100%;overflow:auto";
      doc.getElementById("pdf-sheet")?.append(host);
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
    };
    doc.addEventListener("submit", (event) => {
      event.preventDefault();
      if ((event.target as Element)?.id === "add-task-form") addTask();
    });
    doc.addEventListener("keydown", (event) => {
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
        setFilter("all");
        setQuery("");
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
      if (p.screen === "pdf") {
        if (target.dataset.answerLetter) {
          const letter = target.dataset.answerLetter;
          if (p.question) p.answer(letter);
          else
            setOptical.current((old) => {
              const answers = old.answers.slice();
              answers[old.index] = answers[old.index] === letter ? "" : letter;
              return { ...old, answers };
            });
          return;
        }
        if (target.id === "jump-to-q3-btn" || label.includes("Alıntı Kırp")) {
          const source = p.cards.find(
            (c) => c.region && c.docId === p.documentId,
          );
          if (source && target.id === "jump-to-q3-btn") p.openNote(source);
          else if (p.pdfName) p.pdfTool("clip");
          else p.action("import");
          return;
        }
        if (target.id === "ai-solve-btn") {
          if (!p.pdfName) {
            p.action("import");
            return;
          }
          if (!p.locked) p.action("solve");
          return;
        }
        if (target.dataset.color) {
          p.colorChange(target.dataset.color);
          return;
        }
        if (label === "Yeni PDF sekmesi") {
          p.action("import");
          return;
        }
        if (label === "Yakınlaştır" || label === "Uzaklaştır") {
          p.zoomBy(label === "Yakınlaştır" ? 0.15 : -0.15);
          return;
        }
        if (target.dataset.tool) {
          p.pdfTool(target.dataset.tool);
          return;
        }
        if (label === "undo" || label === "Geri al") {
          p.pdfUndo();
          return;
        }
        if (label === "redo" || label === "Yinele") {
          p.pdfRedo();
          return;
        }
        if (label === "Önceki sayfa") {
          p.changePage(p.pdfPage - 1);
          return;
        }
        if (label === "Sonraki sayfa") {
          p.changePage(p.pdfPage + 1);
          return;
        }
        const input =
          doc.querySelector<HTMLTextAreaElement>("#clean-note-editor");
        if (
          target.id === "note-to-todo-btn" ||
          target.id === "create-flashcard-btn"
        ) {
          const body = input?.value.trim();
          if (!body) {
            p.notify("Önce bir not yaz.");
            return;
          }
          if (target.id === "note-to-todo-btn")
            p.addTask(body.split("\n")[0], "PDF görev");
          else p.addCard(body);
          return;
        }
      }
      if (p.screen === "duzenleyici") {
        const data = edit.current;
        if (target.id === "add-pdf-btn") {
          fileInput.current?.click();
          return;
        }
        if (target.id === "export-merged-btn" || target.id === "compress-btn") {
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
                  "Atölye - OCR çalışma kopyası.pdf",
                  { type: "application/pdf" },
                ),
              ),
            )
            .catch((error) => p.notify(error.message))
            .finally(() => setProcessing(false));
          return;
        }
      }
      if (p.screen === "pomodoro") {
        if (/^[A-E]$/.test(label)) {
          if (p.question) p.answer(label);
          else
            setOptical.current((old) => {
              const answers = old.answers.slice();
              answers[old.index] = answers[old.index] === label ? "" : label;
              return { ...old, answers };
            });
          return;
        }
        if (target.id === "next-q-btn") {
          if (p.question) p.nextQuestion();
          else
            setOptical.current((old) => ({
              ...old,
              index: Math.min(199, old.index + 1),
            }));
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
      if (
        label.includes("Matematik Atlası") ||
        label.includes("Formül & Özet")
      ) {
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
        p.navigate("pdf");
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
    <section className="stitch-workspace" aria-label="Atölye çalışma alanı">
      <details
        className="screen-menu"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget))
            e.currentTarget.open = false;
        }}
      >
        <summary>Menü</summary>
        <nav
          aria-label="Atölye ekranları"
          onClick={(e) => {
            if ((e.target as Element).closest("button"))
              e.currentTarget.closest("details")!.open = false;
          }}
        >
          {(Object.entries(screens) as [StudioScreen, string][]).map(
            ([id, title]) => (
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
            ),
          )}
          <button onClick={() => props.action("demo")}>
            Özgün örnek PDF’yi aç
          </button>
          <button onClick={() => props.action("notebook")}>Defter</button>
          <button onClick={() => props.action("question")}>Soru seç</button>
          {screen === "acilis" && (
            <button onClick={() => props.navigate("masa")}>
              Çalışma masasına geç
            </button>
          )}
          {screen === "pdf" && props.pdfName && (
            <>
              <button onClick={() => props.pdfTool("clip")}>
                Kesiti nota al
              </button>
              <button onClick={() => props.action("export")}>
                PDF dışa aktar
              </button>
            </>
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
      {screen === "pdf" &&
        inner?.getElementById("studio-pdf-board") &&
        createPortal(props.pdfBoard, inner.getElementById("studio-pdf-board")!)}
      {screen === "pdf" &&
        inner?.getElementById("pdf-left-rail") &&
        props.pdfName &&
        createPortal(props.readerRail, inner.getElementById("pdf-left-rail")!)}
      <iframe
        key={screen}
        ref={frame}
        onLoad={attach}
        title={screens[screen]}
        sandbox="allow-same-origin"
        src={`./stitch/${screen}.html`}
      />
    </section>
  );
}
function bindReader(doc: Document, current: () => Props) {
  const editor = doc.querySelector<HTMLTextAreaElement>("#clean-note-editor")!;
  const search = doc.querySelector<HTMLInputElement>("#atlas-search")!;
  const atlas = doc.getElementById("formula-atlas")!;
  const grid = doc.getElementById("workspace-grid")!;
  const style = doc.createElement("style");
  style.textContent =
    "[hidden]{display:none!important} #workspace-grid.focus{display:block} #workspace-grid.focus aside,#workspace-grid.focus #formula-atlas{display:none} #workspace-grid main{min-width:0} .atlas-tab[aria-pressed=true],.tool-btn[aria-pressed=true]{background:#79db8d;color:#123520}.atlas-tab[aria-pressed=false],.tool-btn[aria-pressed=false]{background:transparent;color:#dfe4db}";
  doc.head.append(style);
  doc.addEventListener("change", (event) => {
    const input = event.target as HTMLInputElement;
    if (input.id.startsWith("layer-"))
      current().layerChange(input.id, input.checked);
  });
  doc.addEventListener("keydown", (event) => {
    if (
      (event.target as HTMLElement)?.closest(
        "input,textarea,select,[contenteditable]",
      )
    )
      return;
    if (event.ctrlKey && ["z", "y"].includes(event.key.toLowerCase())) {
      event.preventDefault();
      if (event.shiftKey || event.key.toLowerCase() === "y")
        current().pdfRedo();
      else current().pdfUndo();
    }
    if (!event.ctrlKey && !event.altKey && !event.metaKey) {
      const tool = (
        { p: "pen", h: "highlighter", s: "clip", e: "eraser" } as Record<
          string,
          string
        >
      )[event.key.toLowerCase()];
      if (tool) {
        if (tool === "clip") current().pdfTool(tool);
        else
          doc
            .querySelector<HTMLButtonElement>('[data-tool="' + tool + '"]')
            ?.click();
      }
    }
    if (event.key === "Escape" && grid.classList.contains("focus"))
      doc.getElementById("focus-mode-btn")?.click();
  });
  doc.getElementById("math-eval-btn")?.addEventListener("click", async () => {
    if (current().locked)
      return current().notify("Deneme sırasında hesaplama kapalı.");
    const original = editor.value;
    const last = original
      .trimEnd()
      .split("\n")
      .pop()!
      .trim()
      .replace(/=$/, "")
      .replaceAll("×", "*")
      .replaceAll("÷", "/")
      .replaceAll("√", "sqrt")
      .replaceAll("²", "^2")
      .replaceAll("³", "^3")
      .replaceAll(",", ".");
    const result = await numericFormula(last);
    if (
      original !== editor.value ||
      current().locked ||
      !editor.isConnected ||
      doc.defaultView?.document !== doc
    )
      return;
    if (result === null)
      return current().notify("Son satıra 2+3 veya √(25) gibi bir işlem yaz.");
    editor.value =
      original.trimEnd().replace(/=$/, "").trimEnd() + " = " + result;
    current().saveQuickNote(editor.value);
  });
  const slash = doc.getElementById("slash-menu")!;
  editor.addEventListener("input", () => {
    slash.hidden = !/(^|\s)\/$/.test(
      editor.value.slice(0, editor.selectionStart),
    );
  });
  editor.addEventListener("keydown", (event) => {
    if (event.key === "Escape") slash.hidden = true;
  });
  let cat = "all";
  function filter() {
    for (const card of doc.querySelectorAll<HTMLElement>(".atlas-card"))
      card.hidden =
        (cat !== "all" && cat !== card.dataset.cat) ||
        !(
          card.textContent +
          " " +
          card.querySelector<HTMLElement>("[data-formula]")?.dataset.formula
        )
          .toLocaleLowerCase("tr")
          .includes(search.value.trim().toLocaleLowerCase("tr"));
  }
  search.addEventListener("input", filter);
  doc.addEventListener("click", (e) => {
    const b = (e.target as Element)?.closest("button");
    if (!b) return;
    const data = b.dataset;
    if (data.tool && data.tool !== "formula")
      for (const t of doc.querySelectorAll("[data-tool]"))
        t.setAttribute("aria-pressed", String(t === b));
    if (b.id === "layers-btn") {
      const pop = doc.getElementById("layers-popover")!;
      pop.hidden = !pop.hidden;
      b.setAttribute("aria-expanded", String(!pop.hidden));
    }
    if (data.cat) {
      cat = data.cat;
      filter();
      for (const t of doc.querySelectorAll(".atlas-tab"))
        t.setAttribute("aria-pressed", String(t === b));
    }
    if (b.id === "toggle-atlas-btn") {
      atlas.hidden = !atlas.hidden;
      b.setAttribute("aria-pressed", String(!atlas.hidden));
    }
    if (b.id === "focus-mode-btn")
      b.setAttribute("aria-pressed", String(grid.classList.toggle("focus")));
    if (data.paper) {
      for (const t of doc.querySelectorAll("[data-paper]"))
        t.setAttribute("aria-pressed", String(t === b));
      const paper = doc.getElementById("pdf-sheet")!;
      paper.classList.remove("paper-grid-dark", "paper-dots-dark");
      if (data.paper !== "plain")
        paper.classList.add("paper-" + data.paper + "-dark");
    }
    if (b.id === "ai-summary-btn") {
      if (current().locked) return;
      const lines = editor.value
        .split(/[.!?\n]+/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (!lines.length) return current().notify("Önce bir not yaz.");
      const words = (x: string) =>
        x.toLocaleLowerCase("tr").match(/[a-zçğıöşü]{4,}/g) || [];
      const counts = new Map<string, number>();
      for (const word of words(editor.value))
        counts.set(word, (counts.get(word) || 0) + 1);
      const rank = (x: string) =>
        words(x).reduce((v, w) => v + (counts.get(w) || 0), 0) /
        Math.sqrt(1 + x.length);
      const preview = doc.getElementById("formula-preview")!;
      preview.style.cssText = "display:block";
      preview.textContent = lines
        .sort((a, b) => rank(b) - rank(a))
        .slice(0, 2)
        .join(". ");
    }
    if (b.id === "new-clean-sheet-btn") {
      if (editor.value.trim()) current().addCard(editor.value);
      editor.value = "";
      current().saveQuickNote("");
      editor.focus();
    }
    const insert =
      data.insert ||
      data.formula ||
      (
        {
          latex: "$  $",
          gorev: "\n- [ ] ",
          card: " #card",
          "4blok": "\nVerilenler\nİstenen\nÇözüm\nKontrol\n",
        } as Record<string, string>
      )[b.id === "insert-template-btn" ? "4blok" : data.cmd || ""];
    if (insert) {
      if (
        data.cmd &&
        !slash.hidden &&
        editor.value[editor.selectionStart - 1] === "/"
      )
        editor.selectionStart--;
      slash.hidden = true;
      editor.setRangeText(
        insert,
        editor.selectionStart,
        editor.selectionEnd,
        "end",
      );
      current().saveQuickNote(editor.value);
      editor.focus();
    }
  });
}
