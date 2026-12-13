import { lazy, Suspense } from "react";
import type { MarkLayer } from "./types";
import {
  noteConnections,
  similarNotes,
  noteMarkdown,
  noteOutline,
} from "./noteTools";
import { explainExpression, type Explanation } from "./mathAssist";
import { useEffect, useState } from "react";
import {
  X,
  BookOpen,
  NotebookPen,
  Shapes,
  Mic,
  MicOff,
  ScanLine,
  ChevronLeft,
  ChevronRight,
  Plus,
  Bookmark,
  Trash2,
  Copy,
  ArrowUpRight,
  Download,
  Upload,
  Play,
  Pause,
  Check,
  Search,
  Command as CommandIcon,
  Scissors,
  Sigma,
  PenLine,
} from "lucide-react";
import AudioNote from "./AudioNote";
import type { StudyDesk } from "./useStudyDesk";
import {
  commandNames,
  examScore,
  examSections,
  scheduleReview,
  remainingExam,
  shapeNames,
  subjects,
} from "./study";
import type { Subject, Tool } from "./types";
import FormulaPanel from "./FormulaPanel";
import InkMathPanel from "./InkMathPanel";
import type { PendingStamp } from "./Board";
import { formulaSvg, textStamp } from "./math";
import { errorReasons, wrongEntries } from "./learning";
import { bounds } from "./drawing";
const shortTime = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
export function StudyBar({
  desk: d,
  setTool,
  tool,
}: {
  desk: StudyDesk;
  setTool: (tool: Tool) => void;
  tool: Tool;
}) {
  return (
    <div className="study-bar">
      <div className="mode-switch" aria-label="Çalışma ortamı">
        {(
          [
            ["free", "Serbest"],
            ["bank", "Kitap"],
            ["exam", "Deneme"],
          ] as const
        ).map(([id, name]) => (
          <button
            key={id}
            className={d.study.mode === id ? "active" : ""}
            onClick={() => d.mode(id)}
          >
            {name}
          </button>
        ))}
      </div>
      <select
        aria-label="Çalışılan ders"
        value={d.study.subject}
        onChange={(e) => d.patchStudy({ subject: e.target.value as Subject })}
      >
        {subjects.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <span className="separator" />
      {d.pendingStamp ? (
        <div className="placing-hint">
          PDF’de yerleştireceğin yere tıkla{" "}
          <button
            onClick={() => {
              d.setPendingStamp(null);
              setTool("select");
            }}
          >
            İptal
          </button>
        </div>
      ) : d.selected ? (
        <div className="selected-actions">
          <span>Seçili çizim</span>
          {d.canEditMath && <button onClick={d.editMath}>Düzenle</button>}
          <button onClick={d.duplicate} title="Kopyala (Ctrl+D)">
            <Copy size={14} /> Kopya
          </button>
          <button
            onClick={d.restoreStroke}
            disabled={!d.canRestore}
            title="Algılanan şekli ilk çizime döndür"
          >
            Özgün
          </button>
          <button onClick={d.saveSelection}>
            <Bookmark size={14} /> Simge
          </button>
          <button onClick={d.removeSelected} title="Sil (Delete)">
            <Trash2 size={14} /> Sil
          </button>
        </div>
      ) : (
        <div className="study-shortcuts">
          <button
            onClick={() => setTool("inkMath")}
            className={tool === "inkMath" ? "active" : ""}
            title="El yazısının çevresini seçip formüle dönüştür (M)"
          >
            <Sigma size={15} />
            Dönüştür
          </button>
          <button onClick={() => d.setFormula("math")} title="Formül">
            <Sigma size={15} /> Formül
          </button>
          <button onClick={() => d.setFormula("digit")} title="Rakam">
            <PenLine size={15} /> Rakam
          </button>
          <button
            onClick={() => setTool("clip")}
            className={tool === "clip" ? "active" : ""}
            title="Kesit kaydet"
          >
            <Scissors size={15} /> Kes
          </button>
          <button
            onClick={() => {
              d.setOpen(true);
              d.setTab("notes");
            }}
            title="Defter"
          >
            <NotebookPen size={15} /> Defter
          </button>
        </div>
      )}
      <div className="study-bar-end">
        {d.study.mode !== "free" && (
          <div className="question-nav">
            <button aria-label="Önceki soru" onClick={() => d.next(-1)}>
              <ChevronLeft size={17} />
            </button>
            <button
              onClick={() => {
                d.setOpen(true);
                d.setTab("questions");
              }}
            >
              {d.activeQuestion ? `Soru ${d.activeQuestion.number}` : "Sorular"}
            </button>
            <button aria-label="Sonraki soru" onClick={() => d.next(1)}>
              <ChevronRight size={17} />
            </button>
          </div>
        )}
        {d.exam?.deadline && (
          <button
            className="exam-clock"
            onClick={() => {
              d.setOpen(true);
              d.setTab("exam");
            }}
          >
            {shortTime(remainingExam(d.exam, d.clock))}
          </button>
        )}
        <button
          aria-label="Komut kutusu (Ctrl+K)"
          title="Komut (Ctrl+K)"
          onClick={() => d.setPalette(true)}
        >
          <CommandIcon size={16} />
        </button>
        <button
          aria-label="Sesli komut (F8)"
          title="Ses (F8)"
          className={d.voiceOn ? "listening" : ""}
          onClick={() => {
            d.setOpen(true);
            d.setTab("voice");
          }}
        >
          {d.voiceOn ? <Mic size={16} /> : <MicOff size={16} />}
        </button>
        <button
          className="yks-hub-button"
          onClick={() => {
            d.setOpen((v) => !v);
          }}
        >
          <BookOpen size={15} /> YKS
        </button>
      </div>
    </div>
  );
}
const NotePreview = lazy(() => import("./NotePreview"));
export default function StudyPanel({
  desk: d,
  color,
  setTool,
  onCloseFormula,
  hideDock = false,
  onExtract,
  markLayer,
  isolateLayer,
  onLayerChange,
}: {
  desk: StudyDesk;
  color: string;
  setTool: (tool: Tool) => void;
  onCloseFormula?: () => void;
  hideDock?: boolean;
  onExtract?: (range: string) => void;
  markLayer: MarkLayer;
  isolateLayer: boolean;
  onLayerChange: (layer: MarkLayer, isolate: boolean) => void;
}) {
  const [notebookPassword, setNotebookPassword] = useState("");
  const [notebookBusy, setNotebookBusy] = useState(false);
  const [markdownOpen, setMarkdownOpen] = useState(false);
  const [showOutline, setShowOutline] = useState(false);
  const exportNotebook = async (
    format: "md" | "json",
    cards: typeof d.cards,
  ) => {
    try {
      if (window.desktop)
        await window.desktop.exportCoachReport(
          "Yaprak-Defter",
          format === "md"
            ? noteMarkdown(cards)
            : JSON.stringify({ version: 1, cards }, null, 2),
          format,
        );
    } catch (error) {
      d.reportError((error as Error).message);
    }
  };
  const [scanFirst, setScanFirst] = useState("1");
  const [scanLast, setScanLast] = useState("");
  const [examType, setExamType] = useState<"TYT" | "AYT" | "YDT" | "Özel">(
      "TYT",
    ),
    [duration, setDuration] = useState(165),
    [count, setCount] = useState(120),
    [showDue, setShowDue] = useState(false),
    [wrongSelection, setWrongSelection] = useState<Record<number, boolean>>({}),
    [wrongReason, setWrongReason] = useState(""),
    [importingWrong, setImportingWrong] = useState(false),
    [range, setRange] = useState(""),
    [calculator, setCalculator] = useState(""),
    [calculated, setCalculated] = useState(""),
    [calculationSteps, setCalculationSteps] = useState<Explanation | null>(
      null,
    ),
    [aliasTarget, setAliasTarget] = useState("kalem"),
    [deleted, setDeleted] = useState<import("./types").NoteCard | null>(null);
  const selectedCard = d.cards.find((c) => c.id === d.noteId),
    notes = d.cards.filter(
      (c) =>
        (!showDue || c.dueAt <= Date.now()) &&
        `${c.title} ${c.body} ${c.tags}`
          .toLocaleLowerCase("tr")
          .includes(d.noteQuery.toLocaleLowerCase("tr")),
    );
  const shapeButtons = (ids: Tool[]) => (
    <div className="subject-shapes">
      {ids.map((id) => (
        <button key={id} onClick={() => setTool(id)}>
          {shapeNames[id]}
        </button>
      ))}
    </div>
  );
  const labelText = async (value: string) => {
    const r = await textStamp(value, color, 26);
    d.place({ ...r, content: value, contentType: "text" });
  };
  const applySymbol = (
    stamp: NonNullable<import("./types").NoteCard["stamp"]>,
  ) => {
    const box = bounds(stamp);
    d.place({
      image:
        stamp.image ||
        d.cards.find((c) => c.stamp?.id === stamp.id)?.image ||
        "",
      width: box.width,
      height: box.height,
      content: stamp.content || "",
      contentType: stamp.contentType,
      template: stamp.tool === "stamp" ? undefined : stamp,
    });
  };
  return (
    <>
      {d.open && !hideDock && (
        <aside className="studio-notebook" aria-label="Çalışma paneli">
          <header>
            <span>
              {
                {
                  tools: "Çizim araçları",
                  notes: "Defter",
                  questions: "Sorular",
                  exam: "Deneme",
                  voice: "Ses",
                }[d.tab]
              }
            </span>
            <button
              aria-label="Paneli kapat"
              className="icon-button"
              onClick={() => d.setOpen(false)}
            >
              <X size={16} />
            </button>
          </header>
          <nav className="yks-tabs">
            {(
              [
                ["tools", "Araç", Shapes],
                ["notes", "Defter", NotebookPen],
                ["questions", "Soru", ScanLine],
                ["exam", "Deneme", BookOpen],
                ["voice", "Ses", Mic],
              ] as const
            ).map(([id, name, Icon]) => (
              <button
                className={d.tab === id ? "active" : ""}
                onClick={() => d.setTab(id)}
                key={id}
              >
                <Icon size={16} />
                {name}
              </button>
            ))}
          </nav>
          <div className="yks-panel-content">
            {d.tab === "tools" && (
              <>
                <details
                  className="quick-extra"
                  hidden={d.study.mode === "exam" && d.study.strictExam}
                >
                  <summary>Matematik yardımcısı</summary>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setCalculationSteps(null);
                      try {
                        if (calculator.includes("=")) {
                          const result = await explainExpression(
                            calculator.trim(),
                          );
                          setCalculationSteps(result);
                          setCalculated(
                            result?.result ||
                              "Tek değişkenli, en fazla ikinci derece bir denklem yaz.",
                          );
                          return;
                        }
                        if (
                          !/^(?:[0-9.()+*\/ ^-]|sqrt|sin|cos|tan|log|pi){1,100}$/.test(
                            calculator,
                          )
                        )
                          throw new Error();
                        const { evaluate } = await import("mathjs");
                        const n = evaluate(calculator);
                        setCalculated(
                          typeof n === "number" && Number.isFinite(n)
                            ? new Intl.NumberFormat("tr-TR", {
                                maximumFractionDigits: 10,
                              }).format(n)
                            : "Geçerli bir sayı bulunamadı",
                        );
                      } catch {
                        setCalculated("İfadeyi kontrol et");
                      }
                    }}
                  >
                    <input
                      aria-label="Hesap makinesi ifadesi"
                      placeholder="2x+3=7 veya sqrt(4)+3"
                      value={calculator}
                      onChange={(e) => setCalculator(e.target.value)}
                    />
                    <button type="submit">Hesapla</button>
                  </form>
                  <output>{calculated}</output>
                  {calculationSteps && (
                    <ol>
                      {calculationSteps.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  )}
                </details>
                <details className="studio-hint">
                  <summary>İşaretleme katmanları</summary>
                  <label className="field-label">
                    Yazılan katman
                    <select
                      value={markLayer}
                      onChange={(e) =>
                        onLayerChange(e.target.value as MarkLayer, isolateLayer)
                      }
                    >
                      <option value="first">İlk geçiş</option>
                      <option value="review1">Tekrar 1</option>
                      <option value="review2">Tekrar 2</option>
                    </select>
                  </label>
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={isolateLayer}
                      onChange={(e) =>
                        onLayerChange(markLayer, e.target.checked)
                      }
                    />{" "}
                    Yalnız bu katmanı göster
                  </label>
                  {onExtract && (
                    <button
                      className="button secondary"
                      onClick={() => onExtract("flagged")}
                    >
                      Tekrar ve yanlış PDF paketi
                    </button>
                  )}
                </details>
                {onExtract && (
                  <details className="quick-extra">
                    <summary>Sayfa aralığını çıkar</summary>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onExtract(range);
                      }}
                    >
                      <input
                        placeholder="3-8"
                        aria-label="Dışa aktarılacak sayfa aralığı"
                        value={range}
                        onChange={(e) => setRange(e.target.value)}
                      />
                      <button type="submit">PDF çıkar</button>
                    </form>
                  </details>
                )}

                <div className="panel-heading">
                  <h3>
                    {subjects.find((s) => s.id === d.study.subject)?.name}{" "}
                    masası
                  </h3>
                  <select
                    aria-label="Araç dersi"
                    value={d.study.subject}
                    onChange={(e) =>
                      d.patchStudy({ subject: e.target.value as Subject })
                    }
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="big-tool-grid">
                  <button onClick={() => d.setFormula("math")}>
                    <Sigma size={22} />
                    <strong>Formül</strong>
                    <small>Kesir, kök, integral, kimya</small>
                  </button>
                  <button onClick={() => d.setFormula("text")}>
                    <PenLine size={22} />
                    <strong>Metin</strong>
                    <small>Sayfaya açıklama ekle</small>
                  </button>
                  <button onClick={() => d.setFormula("digit")}>
                    <Shapes size={22} />
                    <strong>Rakam</strong>
                    <small>El yazısından 0–9 önerisi</small>
                  </button>
                  <button onClick={() => d.setFormula("graph")}>
                    <ScanLine size={22} />
                    <strong>Grafik</strong>
                    <small>f(x) fonksiyonunu çiz</small>
                  </button>
                </div>
                <h3 className="small-heading">Şekiller</h3>
                {shapeButtons([
                  "line",
                  "arrow",
                  "doubleArrow",
                  "rect",
                  "ellipse",
                  "triangle",
                  "rightTriangle",
                  "diamond",
                  "trapezoid",
                  "hexagon",
                  "axes",
                  "angle",
                ])}
                <div className="field-row">
                  <label>
                    Çizgi
                    <select
                      aria-label="Şekil çizgi stili"
                      value={d.dash}
                      onChange={(e) =>
                        d.setDash(e.target.value as typeof d.dash)
                      }
                    >
                      <option value="solid">Düz</option>
                      <option value="dash">Kesikli</option>
                      <option value="dot">Noktalı</option>
                    </select>
                  </label>
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={d.fill}
                      onChange={(e) => d.setFill(e.target.checked)}
                    />{" "}
                    İçini boya
                  </label>
                </div>
                <label className="smart-toggle">
                  <input
                    type="checkbox"
                    checked={d.smart}
                    onChange={(e) => d.setSmart(e.target.checked)}
                  />
                  <div>
                    <strong>Düzelt</strong>
                    <small>
                      Geometrik şekli çizerken önizle. Seç → Özgün ile geri
                      dönebilirsin.
                    </small>
                  </div>
                </label>
                <label className="smart-toggle">
                  <input
                    type="checkbox"
                    checked={d.readWords}
                    onChange={(e) => d.setReadWords(e.target.checked)}
                  />
                  <span>El yazısını metin olarak ayır</span>
                </label>
                <div className="subject-kit">
                  <h3>Derse özel</h3>
                  {d.study.subject === "fizik" ? (
                    <>
                      {shapeButtons([
                        "arrow",
                        "axes",
                        "angle",
                        "spring",
                        "resistor",
                        "lens",
                      ])}
                      <p>
                        Kuvvet yönleri, grafik eksenleri, basit devre ve optik
                        çizimleri. Formül menüsünde hareket, enerji ve elektrik
                        şablonları var.
                      </p>
                    </>
                  ) : d.study.subject === "kimya" ? (
                    <>
                      <p>
                        Formül atölyesi \ce&#123;…&#125; ile tepkime, iyon yükü
                        ve denge oku yazar. Katsayıları sen belirleyebilirsin.
                      </p>
                      <div className="symbol-list">
                        {[
                          "H",
                          "He",
                          "Li",
                          "Be",
                          "B",
                          "C",
                          "N",
                          "O",
                          "F",
                          "Ne",
                          "Na",
                          "Mg",
                          "Al",
                          "Si",
                          "P",
                          "S",
                          "Cl",
                          "Ar",
                          "K",
                          "Ca",
                          "Fe",
                          "Cu",
                          "Zn",
                          "Ag",
                          "Au",
                        ].map((s) => (
                          <button onClick={() => labelText(s)} key={s}>
                            {s}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : d.study.subject === "biyo" ? (
                    <>
                      {shapeButtons([
                        "venn",
                        "arrow",
                        "doubleArrow",
                        "rect",
                        "ellipse",
                      ])}
                      <p>
                        Venn ile karşılaştırma, oklarla süreç şeması; Formül →
                        Çaprazlama ile Punnett karesi oluştur.
                      </p>
                    </>
                  ) : d.study.subject === "turkce" ? (
                    <>
                      <div className="subject-shapes">
                        {[
                          "Özne",
                          "Yüklem",
                          "Nesne",
                          "Dolaylı tümleç",
                          "Zarf tümleci",
                          "Ana düşünce",
                          "Yardımcı düşünce",
                          "Neden–sonuç",
                          "Karşılaştırma",
                        ].map((s) => (
                          <button key={s} onClick={() => labelText(s)}>
                            {s}
                          </button>
                        ))}
                      </div>
                      <p>
                        Cümle ögelerini veya paragraf ipuçlarını sayfaya
                        etiketle. Kes ile paragrafı defterine al.
                      </p>
                    </>
                  ) : (
                    <p>
                      Üçgen, eksen ve açı araçlarını; Formül bölümündeki TYT/AYT
                      şablonlarını ve Grafik aracını birlikte kullan.
                    </p>
                  )}
                </div>
                <button
                  className="button secondary full-width"
                  onClick={() => setTool("select")}
                >
                  Seç → taşı / boyutlandır
                </button>
              </>
            )}
            {d.tab === "notes" && (
              <>
                <div className="panel-heading">
                  <h3>
                    Defterim <small>{d.cards.length}</small>
                  </h3>
                  <button
                    className="button primary"
                    disabled={!d.notesReady}
                    onClick={() => d.makeCard()}
                  >
                    <Plus size={15} /> Not
                  </button>
                </div>
                <div className="notebook-search">
                  <Search size={16} />
                  <input
                    aria-label="Defterde ara"
                    placeholder="Not, etiket, formül ara…"
                    value={d.noteQuery}
                    onChange={(e) => d.setNoteQuery(e.target.value)}
                  />
                </div>
                <div className="notebook-actions">
                  <button
                    className={showDue ? "active" : ""}
                    onClick={() => setShowDue((v) => !v)}
                  >
                    Bugün tekrar
                  </button>
                  <button onClick={() => void d.backupNotes()}>
                    <Download size={13} /> Yedek
                  </button>
                  <button onClick={() => void d.restoreNotes()}>
                    <Upload size={13} /> Yükle
                  </button>
                </div>
                <details className="studio-hint">
                  <summary>Not görevleri</summary>
                  <ul className="note-task-list">
                    {d.cards.flatMap((card) =>
                      card.body.split("\n").flatMap((line, index) => {
                        const task = line.match(
                          /^\s*(?:[-*]\s+)?\[([ xX])\]\s+(.+)$/,
                        );
                        if (!task) return [];
                        return [
                          <li key={card.id + ":" + index}>
                            <label>
                              <input
                                type="checkbox"
                                checked={task[1] !== " "}
                                onChange={(event) => {
                                  const lines = card.body.split("\n");
                                  lines[index] = line.replace(
                                    /\[[ xX]\]/,
                                    event.target.checked ? "[x]" : "[ ]",
                                  );
                                  d.patchCard(card.id, {
                                    body: lines.join("\n"),
                                  });
                                }}
                              />
                              {task[2]}
                            </label>
                            <button
                              onClick={() =>
                                card.docId
                                  ? void d.jumpCard(card)
                                  : d.setNoteId(card.id)
                              }
                            >
                              {card.title}
                            </button>
                          </li>,
                        ];
                      }),
                    )}
                  </ul>
                </details>
                <details className="studio-hint">
                  <summary>Yerel dosyalar</summary>
                  <div className="notebook-actions local-note-tools">
                    <AudioNote onNote={d.makeCard} />
                    <button
                      disabled={d.markdown.busy}
                      onClick={() => void d.markdown.choose()}
                    >
                      {d.markdown.folder
                        ? "Klasörü değiştir"
                        : "Markdown klasörü"}
                    </button>
                    {d.markdown.folder && (
                      <>
                        <button
                          disabled={d.markdown.busy}
                          onClick={() => void d.markdown.sync()}
                        >
                          Eşitle
                        </button>
                        <button
                          disabled={d.markdown.busy}
                          onClick={() => void d.markdown.disconnect()}
                        >
                          Bağlantıyı kes
                        </button>
                      </>
                    )}
                    {(d.markdown.folder || d.markdown.message) && (
                      <small
                        className="note-local-status"
                        title={d.markdown.folder ?? ""}
                      >
                        {d.markdown.folder?.split(/[\\/]/).at(-1)}{" "}
                        {d.markdown.busy
                          ? "· Eşitleniyor"
                          : d.markdown.message && "· " + d.markdown.message}
                      </small>
                    )}
                  </div>
                  <div className="notebook-actions">
                    <button
                      disabled={!d.cards.length}
                      onClick={() =>
                        void exportNotebook(
                          "md",
                          selectedCard ? [selectedCard] : d.cards,
                        )
                      }
                    >
                      Markdown
                    </button>
                    <button
                      disabled={!d.cards.length}
                      onClick={() => void exportNotebook("json", d.cards)}
                    >
                      JSON
                    </button>
                  </div>
                  <label className="field-label">
                    Şifreli yedek parolası
                    <input
                      type="password"
                      autoComplete="off"
                      minLength={8}
                      maxLength={256}
                      value={notebookPassword}
                      onChange={(e) => setNotebookPassword(e.target.value)}
                    />
                  </label>
                  <div className="notebook-actions">
                    {(
                      [
                        [true, "Şifreli yedekle"],
                        [false, "Şifreli yedeği aç"],
                      ] as const
                    ).map(([save, label]) => (
                      <button
                        key={label}
                        disabled={
                          notebookBusy ||
                          notebookPassword.length < 8 ||
                          (save && !d.cards.length)
                        }
                        onClick={async () => {
                          setNotebookBusy(true);
                          try {
                            await (save
                              ? d.backupNotes(notebookPassword)
                              : d.restoreNotes(notebookPassword));
                          } finally {
                            setNotebookPassword("");
                            setNotebookBusy(false);
                          }
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </details>
                {selectedCard && (
                  <article className="note-editor">
                    <div className="panel-heading">
                      <span className="saved">
                        <Check size={13} /> Ctrl + S ile kaydet
                      </span>
                      <button
                        className="icon-button"
                        title="Notu kapat"
                        onClick={() => d.setNoteId(null)}
                      >
                        <X size={15} />
                      </button>
                    </div>
                    <input
                      className="note-title"
                      aria-label="Not başlığı"
                      value={selectedCard.title}
                      onChange={(e) =>
                        d.patchCard(selectedCard.id, { title: e.target.value })
                      }
                    />
                    {selectedCard.image && (
                      <>
                        {selectedCard.docId ? (
                          <button
                            className="note-source-image"
                            onClick={() => void d.jumpCard(selectedCard)}
                            aria-label="PDF kesitini kaynağında aç"
                          >
                            <img
                              src={selectedCard.image}
                              alt="Kaydedilen PDF kesiti"
                            />
                          </button>
                        ) : (
                          <img
                            src={selectedCard.image}
                            alt="Kaydedilen görsel"
                          />
                        )}
                        <button
                          className="button secondary"
                          onClick={() =>
                            void window.desktop
                              ?.copyNoteImage(selectedCard.image!)
                              .then(() =>
                                d.reportError("Not görseli panoya kopyalandı."),
                              )
                              .catch((e) => d.reportError(e.message))
                          }
                        >
                          Görseli kopyala
                        </button>
                      </>
                    )}
                    <textarea
                      aria-label="Defter notu"
                      placeholder="Çözümünü, nerede takıldığını veya hatırlaman gerekeni yaz…"
                      value={selectedCard.body}
                      onChange={(e) =>
                        d.patchCard(selectedCard.id, { body: e.target.value })
                      }
                    />
                    <div className="field-row">
                      <select
                        aria-label="Not dersi"
                        value={selectedCard.subject}
                        onChange={(e) =>
                          d.patchCard(selectedCard.id, {
                            subject: e.target.value as Subject,
                          })
                        }
                      >
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <input
                        aria-label="Not etiketleri"
                        placeholder="Etiket: limit, yanlış…"
                        value={selectedCard.tags}
                        onChange={(e) =>
                          d.patchCard(selectedCard.id, { tags: e.target.value })
                        }
                      />
                    </div>
                    <details
                      className="studio-hint"
                      onToggle={(e) => setMarkdownOpen(e.currentTarget.open)}
                    >
                      <summary>Markdown önizlemesi</summary>
                      {markdownOpen && (
                        <Suspense fallback={<p>Önizleme hazırlanıyor…</p>}>
                          <NotePreview body={selectedCard.body} />
                        </Suspense>
                      )}
                    </details>
                    <input
                      aria-label="Tetikleyici kuralı"
                      className="note-trigger"
                      value={selectedCard.trigger || ""}
                      placeholder="Şu ifade görülürse → şu koşulu kontrol et"
                      onChange={(e) =>
                        d.patchCard(selectedCard.id, {
                          trigger: e.target.value,
                        })
                      }
                    />
                    <div className="notebook-actions">
                      <button
                        onClick={() => {
                          const field =
                            document.querySelector<HTMLTextAreaElement>(
                              ".note-editor textarea",
                            );
                          const a =
                              field?.selectionStart ?? selectedCard.body.length,
                            b = field?.selectionEnd ?? a;
                          const text = selectedCard.body.slice(a, b) || "yanıt";
                          d.patchCard(selectedCard.id, {
                            body:
                              selectedCard.body.slice(0, a) +
                              "{{" +
                              text +
                              "}}" +
                              selectedCard.body.slice(b),
                          });
                        }}
                      >
                        Seçimi gizle
                      </button>
                      <button
                        aria-expanded={showOutline}
                        onClick={() => setShowOutline(!showOutline)}
                      >
                        Özeti göster
                      </button>
                    </div>
                    {showOutline &&
                      (() => {
                        const outline = noteOutline(selectedCard.body);
                        return (
                          <section
                            className="note-outline"
                            aria-label="Not iskeleti"
                          >
                            <p>
                              {outline.summary || "Özet için kısa bir not yaz."}
                            </p>
                            {!!outline.details.length && (
                              <ul>
                                {outline.details.map((point) => (
                                  <li key={point}>{point}</li>
                                ))}
                              </ul>
                            )}
                            {!!outline.questions.length && (
                              <ul>
                                {[...new Set(outline.questions)].map((q) => (
                                  <li key={q}>{q}</li>
                                ))}
                              </ul>
                            )}
                          </section>
                        );
                      })()}
                    <details className="studio-hint">
                      <summary>Bağlantılar</summary>
                      {(() => {
                        const { links, backlinks } = noteConnections(
                          selectedCard,
                          d.cards,
                        );
                        const related = similarNotes(selectedCard, d.cards);
                        return (
                          <>
                            <p>Not bağlamak için [[not başlığı]] yaz.</p>
                            {(
                              [
                                ["Giden", links],
                                ["Bu nota bağlanan", backlinks],
                                ["Benzer notlar", related],
                              ] as const
                            ).map(
                              ([label, cards]) =>
                                cards.length > 0 && (
                                  <div key={label}>
                                    <strong>{label}</strong>
                                    {cards.map((c) => (
                                      <button
                                        key={c.id}
                                        onClick={() => d.setNoteId(c.id)}
                                      >
                                        {c.title}
                                      </button>
                                    ))}
                                  </div>
                                ),
                            )}
                          </>
                        );
                      })()}
                    </details>
                    <div className="note-card-actions">
                      {selectedCard.docId && (
                        <button onClick={() => d.jumpCard(selectedCard)}>
                          <ArrowUpRight size={14} /> Kaynağa git · s.
                          {selectedCard.page}
                        </button>
                      )}
                      {selectedCard.stamp && (
                        <button
                          onClick={() => applySymbol(selectedCard.stamp!)}
                        >
                          Yerleştir
                        </button>
                      )}
                      <label className="field-label">
                        Hata nedeni
                        <select
                          aria-label="Kart hata nedeni"
                          value={selectedCard.errorReason || ""}
                          onChange={(e) =>
                            d.patchCard(selectedCard.id, {
                              errorReason: e.target.value || undefined,
                            })
                          }
                        >
                          <option value="">Belirtilmedi</option>
                          {errorReasons.map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                      </label>
                      {!!selectedCard.attempts?.length && (
                        <small>
                          {selectedCard.attempts
                            .map(
                              (a) =>
                                `${new Date(a.at).toLocaleDateString("tr-TR")} · ${a.selected} → ${a.expected}`,
                            )
                            .join(" | ")}
                        </small>
                      )}
                      <label className="field-label">
                        Çözüm sayfası
                        <input
                          aria-label="Çözüm sayfası"
                          inputMode="numeric"
                          value={selectedCard.solutionPage || ""}
                          onChange={(e) =>
                            d.patchCard(selectedCard.id, {
                              solutionPage: Number(e.target.value) || undefined,
                            })
                          }
                        />
                      </label>
                      {selectedCard.solutionPage && selectedCard.docId && (
                        <button
                          onClick={() =>
                            d.jumpCard({
                              ...selectedCard,
                              page: selectedCard.solutionPage,
                            })
                          }
                        >
                          Çözüme git
                        </button>
                      )}
                      {(
                        [
                          [2, "Zor"],
                          [3, "Orta"],
                          [5, "Kolay"],
                        ] as const
                      ).map(([grade, label]) => (
                        <button
                          key={grade}
                          onClick={() => {
                            d.patchCard(
                              selectedCard.id,
                              scheduleReview(selectedCard, grade),
                            );
                            if (showDue) d.setNoteId(null);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                      <button
                        aria-label="Notu sil"
                        onClick={() => {
                          setDeleted(selectedCard);
                          d.setCards((old) =>
                            old.filter((c) => c.id !== selectedCard.id),
                          );
                          d.setNoteId(null);
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </article>
                )}
                {deleted && (
                  <div className="undo-note">
                    Not silindi.{" "}
                    <button
                      onClick={() => {
                        d.setCards((old) => [deleted, ...old]);
                        setDeleted(null);
                      }}
                    >
                      Geri al
                    </button>
                  </div>
                )}
                {showDue && (
                  <button
                    className="button secondary"
                    disabled={!notes.length}
                    onClick={() => {
                      const pool = notes.filter((c) => c.id !== d.noteId);
                      const available = pool.length ? pool : notes;
                      d.setNoteId(
                        available[Math.floor(Math.random() * available.length)]
                          ?.id || null,
                      );
                    }}
                  >
                    Rastgele kart
                  </button>
                )}
                <div className="note-grid">
                  {notes.map((card) => (
                    <button
                      className={d.noteId === card.id ? "active" : ""}
                      key={card.id}
                      onClick={() => d.setNoteId(card.id)}
                    >
                      {card.image && <img src={card.image} alt="" />}
                      <strong>{card.title || "İsimsiz not"}</strong>
                      <p>
                        {card.body.slice(0, 100) ||
                          card.tags ||
                          "Not eklemek için aç"}
                      </p>
                      <small>
                        {subjects.find((s) => s.id === card.subject)?.name} ·{" "}
                        {card.page ? `s.${card.page} · ` : ""}
                        {new Date(card.dueAt).toLocaleDateString("tr-TR")}
                      </small>
                    </button>
                  ))}
                </div>
                {!notes.length && (
                  <p className="studio-empty">
                    Notlarını, soru kesitlerini ve simgelerini burada sakla.
                    Kaynak sayfaya tek tıkla dönebilirsin.
                  </p>
                )}
              </>
            )}
            {d.tab === "questions" && (
              <>
                <div className="panel-heading">
                  <h3>Soru gezintisi</h3>
                  <button
                    className="button primary"
                    disabled={d.scanProgress !== null}
                    onClick={d.scan}
                  >
                    <ScanLine size={16} />{" "}
                    {d.scanProgress === null
                      ? "Tara"
                      : `%${Math.round(d.scanProgress * 100)}`}
                  </button>
                </div>
                <p className="studio-hint">
                  Önce PDF metni denenir; taranmış sayfalarda yerel OCR çalışır.
                  Sonuçlar adaydır: numarayı düzenleyebilir ve eksik soruyu elle
                  ekleyebilirsin.
                </p>
                <details className="studio-hint">
                  <summary>Kitap veya sayfa aralığı tara</summary>
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void d.scanRange(
                        Number(scanFirst),
                        Number(scanLast || d.pageCount),
                      );
                    }}
                  >
                    <label className="field-label">
                      İlk sayfa
                      <input
                        type="number"
                        min="1"
                        max={d.pageCount}
                        required
                        value={scanFirst}
                        onChange={(e) => setScanFirst(e.target.value)}
                      />
                    </label>
                    <label className="field-label">
                      Son sayfa
                      <input
                        type="number"
                        min="1"
                        max={d.pageCount}
                        placeholder={String(d.pageCount)}
                        value={scanLast}
                        onChange={(e) => setScanLast(e.target.value)}
                      />
                    </label>
                    <button
                      className="button secondary"
                      disabled={d.scanProgress !== null}
                    >
                      Aralığı tara
                    </button>
                    {d.bookScan && (
                      <button
                        type="button"
                        className="button secondary"
                        onClick={d.stopBookScan}
                      >
                        Bu sayfadan sonra durdur
                      </button>
                    )}
                  </form>
                  <p>
                    Taranmış sayfalar atlanır. Sonuçlar ilerledikçe kaydedilir.
                  </p>
                </details>
                <label className="check-field">
                  <input
                    type="checkbox"
                    checked={d.study.autoQuestions}
                    onChange={(e) =>
                      d.patchStudy({ autoQuestions: e.target.checked })
                    }
                  />{" "}
                  Yeni sayfaları otomatik tara
                </label>
                <div className="question-actions">
                  <button
                    className="button secondary"
                    onClick={() => setTool("question")}
                  >
                    <Plus size={15} /> Elle ekle
                  </button>
                  <button className="button secondary" onClick={d.pinQuestion}>
                    <Bookmark size={15} /> Deftere al
                  </button>
                </div>
                {d.activeQuestion && (
                  <div className="question-answer">
                    <strong>Soru {d.activeQuestion.number}</strong>
                    <div className="answer-options">
                      {"ABCDE".split("").map((c) => (
                        <button
                          key={c}
                          className={
                            d.activeQuestion?.answer === c ? "selected" : ""
                          }
                          onClick={() => d.answer(c)}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                    <div className="question-statuses">
                      {(
                        [
                          ["review", "Tekrar"],
                          ["wrong", "Yanlış"],
                          ["done", "Tamam"],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          className={
                            d.activeQuestion?.status === id ? "active" : ""
                          }
                          onClick={() => d.flagQuestion(id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="question-list">
                  {d.pageQuestions.map((q) => (
                    <div
                      key={q.id}
                      className={q.id === d.study.active ? "active" : ""}
                    >
                      <button onClick={() => d.focusQuestion(q)}>
                        <span>Soru {q.number}</span>
                        <small>
                          Sayfa {q.page} ·{" "}
                          {q.source === "ocr"
                            ? "OCR"
                            : q.source === "manual"
                              ? "Elle"
                              : "Metin"}
                          {q.answer ? ` · ${q.answer}` : ""}
                        </small>
                      </button>
                      <input
                        aria-label={`Soru numarasını düzenle ${q.id}`}
                        type="number"
                        min="1"
                        max="180"
                        value={q.number}
                        onChange={(e) =>
                          d.patchStudy({
                            questions: d.study.questions.map((v) =>
                              v.id === q.id
                                ? {
                                    ...v,
                                    number: Math.max(
                                      1,
                                      Math.min(180, +e.target.value),
                                    ),
                                  }
                                : v,
                            ),
                          })
                        }
                      />
                      <button
                        aria-label={`Soru alanını kaldır ${q.number}`}
                        onClick={() =>
                          d.patchStudy({
                            questions: d.study.questions.filter(
                              (v) => v.id !== q.id,
                            ),
                            active:
                              d.study.active === q.id ? null : d.study.active,
                          })
                        }
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
                {!d.study.questions.length && (
                  <p className="studio-empty">
                    Tara düğmesiyle bu sayfanın sorularını bul veya “Elle ekle”
                    ile bir soru alanı çiz.
                  </p>
                )}
              </>
            )}
            {d.tab === "exam" && (
              <>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={!!d.study.strictExam}
                    onChange={(e) =>
                      d.patchStudy({ strictExam: e.target.checked })
                    }
                  />{" "}
                  Sınav disiplini · formül ve hesap araçlarını kapat
                </label>

                <h3>Deneme ortamı</h3>
                {!d.exam || d.exam.finished ? (
                  <div className="exam-create">
                    <div className="mode-switch">
                      {(["TYT", "AYT", "YDT", "Özel"] as const).map((t) => (
                        <button
                          className={examType === t ? "active" : ""}
                          key={t}
                          onClick={() => {
                            setExamType(t);
                            setDuration(
                              { TYT: 165, AYT: 180, YDT: 120, Özel: 180 }[t],
                            );
                            setCount(t === "TYT" ? 120 : 80);
                          }}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                    <div className="field-row">
                      <label>
                        Süre (dk)
                        <input
                          aria-label="Deneme süresi"
                          type="number"
                          min="1"
                          max="360"
                          value={duration}
                          onChange={(e) =>
                            setDuration(
                              Math.max(1, Math.min(360, +e.target.value)),
                            )
                          }
                        />
                      </label>
                      <label>
                        Soru
                        <input
                          aria-label="Deneme soru sayısı"
                          type="number"
                          min="1"
                          max="240"
                          value={count}
                          onChange={(e) =>
                            setCount(
                              Math.max(1, Math.min(240, +e.target.value)),
                            )
                          }
                        />
                      </label>
                    </div>
                    <button
                      className="button primary full-width"
                      onClick={() => d.startExam(examType, duration, count)}
                    >
                      Deneme oluştur
                    </button>
                    <p className="studio-hint">
                      Süre ve soru sayısını değiştirebilirsin. Cevapların, süre
                      ve ilerlemen belgeyle birlikte kaydedilir.
                    </p>
                  </div>
                ) : null}
                {d.exam && (
                  <div className="exam-session">
                    <div className="exam-timer">
                      {shortTime(remainingExam(d.exam, d.clock))}
                    </div>
                    <div className="exam-session-actions">
                      <button
                        className="button primary"
                        disabled={d.exam.finished}
                        onClick={() =>
                          d.exam!.deadline
                            ? d.patchExam({
                                remaining: remainingExam(d.exam!),
                                deadline: null,
                              })
                            : d.patchExam({
                                deadline: Date.now() + d.exam!.remaining * 1000,
                              })
                        }
                      >
                        {d.exam.deadline ? (
                          <Pause size={15} />
                        ) : (
                          <Play size={15} />
                        )}{" "}
                        {d.exam.deadline ? "Duraklat" : "Başlat"}
                      </button>
                      <button
                        className="button secondary"
                        disabled={d.exam.finished}
                        onClick={() =>
                          d.patchExam({
                            remaining: remainingExam(d.exam!),
                            deadline: null,
                            finished: true,
                          })
                        }
                      >
                        Bitir
                      </button>
                    </div>
                    <div className="exam-cursor">
                      <button
                        onClick={() =>
                          d.patchExam({
                            cursor: Math.max(1, d.exam!.cursor - 1),
                          })
                        }
                      >
                        <ChevronLeft size={18} />
                      </button>
                      <strong>
                        Soru {d.exam.cursor} / {d.exam.count}
                      </strong>
                      <button
                        onClick={() =>
                          d.patchExam({
                            cursor: Math.min(d.exam!.count, d.exam!.cursor + 1),
                          })
                        }
                      >
                        <ChevronRight size={18} />
                      </button>
                    </div>
                    <div className="answer-options">
                      {"ABCDE".split("").map((c) => (
                        <button
                          key={c}
                          className={
                            d.exam!.answers[d.exam!.cursor] === c
                              ? "selected"
                              : ""
                          }
                          onClick={() => d.answer(c)}
                          disabled={d.exam!.finished}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                    <div className="optical-grid">
                      {Array.from(
                        { length: d.exam.count },
                        (_, i) => i + 1,
                      ).map((n) => (
                        <button
                          aria-label={`Optik soru ${n}`}
                          key={n}
                          className={`${d.exam!.cursor === n ? "current" : ""} ${d.exam!.answers[n] ? "answered" : ""}`}
                          onClick={() => d.patchExam({ cursor: n })}
                        >
                          <span>{n}</span>
                          <strong>{d.exam!.answers[n] || "·"}</strong>
                        </button>
                      ))}
                    </div>
                    <label className="field-label">
                      Cevap anahtarı (isteğe bağlı)
                      <textarea
                        aria-label="Deneme cevap anahtarı"
                        value={d.exam.key}
                        onChange={(e) =>
                          d.patchExam({
                            key: e.target.value
                              .toUpperCase()
                              .replace(/[^ABCDE\s-]/g, ""),
                          })
                        }
                        placeholder="ABCDE… Bilinmeyen soru için - kullan."
                      />
                    </label>
                    {!!d.exam.key.trim() &&
                      examSections(d.exam).map((section) => (
                        <div className="exam-section" key={section.name}>
                          <span>{section.name}</span>
                          <strong>{section.net.toFixed(2)} net</strong>
                        </div>
                      ))}
                    {(() => {
                      const s = examScore(d.exam!);
                      return (
                        <div className="exam-results">
                          <div>
                            <strong>{s.correct}</strong>Doğru
                          </div>
                          <div>
                            <strong>{s.wrong}</strong>Yanlış
                          </div>
                          <div>
                            <strong>{s.blank}</strong>Boş
                          </div>
                          <div>
                            <strong>{s.net.toFixed(2)}</strong>Net
                          </div>
                          {s.ungraded > 0 && (
                            <p>
                              {s.ungraded} cevap henüz anahtarla eşleşmedi; nete
                              dahil değil.
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
                {d.exam?.finished && wrongEntries(d.exam).length > 0 && (
                  <details className="quick-extra" key={d.exam.id}>
                    <summary>Yanlışları tekrar kuyruğuna aktar</summary>
                    <p>Aktarılacak soruları seç.</p>
                    {wrongEntries(d.exam).map((e) => (
                      <label className="check-row" key={e.n}>
                        <input
                          type="checkbox"
                          aria-label={`Yanlış soru ${e.n}`}
                          checked={!!wrongSelection[e.n]}
                          onChange={(v) =>
                            setWrongSelection((old) => ({
                              ...old,
                              [e.n]: v.target.checked,
                            }))
                          }
                        />{" "}
                        Soru {e.n} · {e.chosen} → {e.answer}
                      </label>
                    ))}
                    <label className="field-label">
                      Ortak hata nedeni
                      <select
                        aria-label="Aktarılan hata nedeni"
                        value={wrongReason}
                        onChange={(e) => setWrongReason(e.target.value)}
                      >
                        <option value="">Sonra sınıflandır</option>
                        {errorReasons.map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      disabled={
                        importingWrong ||
                        !wrongEntries(d.exam).some((e) => wrongSelection[e.n])
                      }
                      onClick={async () => {
                        setImportingWrong(true);
                        try {
                          await d.bulkWrong(
                            Object.keys(wrongSelection)
                              .filter((n) => wrongSelection[Number(n)])
                              .map(Number),
                            wrongReason,
                          );
                          setWrongSelection({});
                        } finally {
                          setImportingWrong(false);
                        }
                      }}
                    >
                      Seçilen yanlışları aktar
                    </button>
                  </details>
                )}
                {d.study.examHistory.length > 0 && (
                  <div className="exam-history">
                    <h3>Önceki denemeler</h3>
                    {d.study.examHistory.map((e) => (
                      <div key={e.id}>
                        <strong>{e.name}</strong>
                        <meter
                          aria-label="Deneme neti"
                          min={-e.count / 4}
                          max={e.count}
                          value={examScore(e).net}
                        />
                        <span>
                          {new Date(e.startedAt).toLocaleDateString("tr-TR")} ·{" "}
                          {examScore(e).net.toFixed(2)} net ·{" "}
                          {shortTime(e.duration - remainingExam(e))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
            {d.tab === "voice" && (
              <>
                <div className={`voice-card ${d.voiceOn ? "listening" : ""}`}>
                  <Mic size={32} />
                  <h3>{d.voiceStatus}</h3>
                  <p>
                    F8 ile aç veya kapat. “Kalem”, “silgi” veya “düz çizgi” de. Türkçe ses modeli bu
                    bilgisayarda çalışır.
                  </p>
                  <button className="button primary" onClick={d.startVoice}>
                    {d.voiceOn ? <MicOff size={16} /> : <Mic size={16} />}{" "}
                    {d.voiceOn ? "Durdur" : "Dinle · F8"}
                  </button>
                  {d.heard && (
                    <div className="heard-text">Duyulan: “{d.heard}”</div>
                  )}
                  {d.voicePartial && (
                    <p className="voice-partial">Şu an: {d.voicePartial}</p>
                  )}
                  {d.heard && (
                    <p className="voice-decision">
                      {d.voiceDecision} · sözcük güveni %
                      {Math.round(d.voiceConfidence * 100)}
                    </p>
                  )}
                  <div
                    className="voice-meter"
                    role="meter"
                    aria-label="Mikrofon ses seviyesi"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(
                      Math.min(1, d.voiceSignal.level * 5) * 100,
                    )}
                  >
                    <span
                      style={{
                        width: `${Math.min(100, d.voiceSignal.level * 500)}%`,
                        background: d.voiceSignal.clipped
                          ? "#e99a80"
                          : undefined,
                      }}
                    />
                  </div>
                  <p className="studio-hint">
                    {d.voiceSignal.clipped
                      ? "Ses çok yüksek; kazancı azalt."
                      : d.voiceOn && d.voiceSignal.level < 0.004
                        ? "Seviye düşükse doğru mikrofonu seç veya kazancı artır."
                        : "Konuşurken göstergenin hareket etmesi gerekir."}
                  </p>
                </div>
                <fieldset className="voice-settings" disabled={d.voiceOn}>
                  <legend>Mikrofon ve tanıma</legend>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={d.voiceSettings.autoStart}
                      onChange={(e) =>
                        d.patchVoice({ autoStart: e.target.checked })
                      }
                    />{" "}
                    Açılışta dinle
                  </label>

                  <label className="field-label">
                    Mikrofon
                    <select
                      aria-label="Komut mikrofonu"
                      value={d.voiceSettings.deviceId}
                      onChange={(e) =>
                        d.patchVoice({ deviceId: e.target.value })
                      }
                    >
                      <option value="">Windows varsayılanı</option>
                      {d.microphones
                        .filter(
                          (m) =>
                            m.deviceId !== "default" &&
                            m.deviceId !== "communications",
                        )
                        .map((m, i) => (
                          <option key={m.deviceId} value={m.deviceId}>
                            {m.label || `Mikrofon ${i + 1}`}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="field-label">
                    Kazanç · {d.voiceSettings.gain.toFixed(1)}×
                    <input
                      aria-label="Mikrofon kazancı"
                      type="range"
                      min="0.5"
                      max="3"
                      step="0.1"
                      value={d.voiceSettings.gain}
                      onChange={(e) =>
                        d.patchVoice({ gain: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label className="field-label">
                    En düşük sözcük güveni · %
                    {Math.round(d.voiceSettings.confidence * 100)}
                    <input
                      aria-label="Ses güven eşiği"
                      type="range"
                      min="0.4"
                      max="0.95"
                      step="0.05"
                      value={d.voiceSettings.confidence}
                      onChange={(e) =>
                        d.patchVoice({ confidence: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={d.voiceSettings.commandsOnly}
                      onChange={(e) =>
                        d.patchVoice({ commandsOnly: e.target.checked })
                      }
                    />{" "}
                    Yalnız uygulama komutlarına odaklan
                  </label>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={d.voiceSettings.prefix}
                      onChange={(e) =>
                        d.patchVoice({ prefix: e.target.checked })
                      }
                    />{" "}
                    Önce “atölye” dememi bekle
                  </label>
                </fieldset>
                <p className="studio-hint">
                  Ayarları değiştirmek için dinlemeyi durdur. Daha yüksek güven
                  eşiği belirsiz komutları eler; kısık sesi yükseltmez. İlk
                  açılışta mikrofon adları izin verilince görünür.
                </p>
                {d.heard && (
                  <div className="voice-alias">
                    <h3>Bu sözü eşleştir</h3>
                    <p>“{d.heard}” duyulduğunda şu komutu kullan:</p>
                    <select
                      aria-label="Ses eşleştirme komutu"
                      value={aliasTarget}
                      onChange={(e) => setAliasTarget(e.target.value)}
                    >
                      {commandNames.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                    <button
                      className="button secondary"
                      disabled={d.voiceOn}
                      onClick={() =>
                        d.patchVoice({
                          aliases: {
                            ...d.voiceSettings.aliases,
                            [d.voiceKey(d.heard.replace(/^atölye\s+/i, ""))]:
                              aliasTarget,
                          },
                        })
                      }
                    >
                      Eşleştirmeyi kaydet
                    </button>
                    <p className="studio-hint">
                      Bu kişisel bir kelime eşleştirmesidir; akustik model
                      eğitimi değildir. Yeni eşleştirme için dinlemeyi yeniden
                      aç.
                    </p>
                  </div>
                )}
                {Object.keys(d.voiceSettings.aliases).length > 0 && (
                  <div className="voice-alias-list">
                    {Object.entries(d.voiceSettings.aliases).map(
                      ([word, target]) => (
                        <div key={word}>
                          <span>
                            {word} → {target}
                          </span>
                          <button
                            disabled={d.voiceOn}
                            aria-label={`${word} eşleştirmesini sil`}
                            onClick={() => {
                              const aliases = { ...d.voiceSettings.aliases };
                              delete aliases[word];
                              d.patchVoice({ aliases });
                            }}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ),
                    )}
                  </div>
                )}
                <h3 className="small-heading">Kısa komutlar</h3>
                <p className="studio-hint">
                  Şık seçmek için “cevap Adana”, “cevap Bursa”, “cevap Ceyhan”,
                  “cevap Denizli” veya “cevap Edirne” söyle.
                </p>
                <div className="command-chips">
                  {commandNames.map((c) => (
                    <button key={c} onClick={() => d.command(c)}>
                      {c}
                    </button>
                  ))}
                </div>
                <p className="studio-hint">
                  Komutu tek başına veya “atölye kalem” gibi söyle. Algılama
                  mikrofon ve ortam gürültüsüne bağlıdır. Yanlış algılanan
                  işlemler için “geri” diyebilirsin.
                </p>
                <button
                  className="button secondary full-width"
                  onClick={() => d.setPalette(true)}
                >
                  <CommandIcon size={15} /> Yazılı komut · Ctrl+K
                </button>
              </>
            )}
          </div>
        </aside>
      )}
      {d.formula && !(d.study.mode === "exam" && d.study.strictExam) && (
        <FormulaPanel
          key={d.formula}
          initial={d.formula}
          subject={d.study.subject}
          color={color}
          onClose={() => {
            d.setFormula(null);
            onCloseFormula?.();
          }}
          onPlace={d.place}
          onSave={d.saveSymbol}
        />
      )}
      {d.inkCapture && !(d.study.mode === "exam" && d.study.strictExam) && (
        <InkMathPanel
          key={d.inkCapture.marks.map((m) => m.id).join("-")}
          capture={d.inkCapture}
          onClose={() => d.setInkCapture(null)}
          onApply={d.applyInk}
        />
      )}
      {d.palette && (
        <div className="modal-backdrop" onClick={() => d.setPalette(false)}>
          <form
            className="command-palette studio-dialog"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              d.command(d.commandText);
              d.setPalette(false);
              d.setCommandText("");
            }}
          >
            <header>
              <h2>Komut</h2>
              <button
                type="button"
                className="icon-button"
                onClick={() => d.setPalette(false)}
                aria-label="Komutu kapat"
              >
                <X size={18} />
              </button>
            </header>
            <input
              autoFocus
              aria-label="Kısa komut"
              value={d.commandText}
              onChange={(e) => d.setCommandText(e.target.value)}
              placeholder="kalem, silgi, formül, sayfa 12…"
            />
            <div className="palette-suggestions">
              {commandNames
                .filter((c) =>
                  c
                    .toLocaleLowerCase("tr")
                    .includes(d.commandText.toLocaleLowerCase("tr")),
                )
                .slice(0, 12)
                .map((c) => (
                  <button
                    type="button"
                    key={c}
                    onClick={() => {
                      d.command(c);
                      d.setPalette(false);
                      d.setCommandText("");
                    }}
                  >
                    {c}
                    <ArrowUpRight size={13} />
                  </button>
                ))}
            </div>
            <p className="studio-hint">
              Enter ile uygula · F8 ile sesli komut · Ctrl+Z geri al
            </p>
          </form>
        </div>
      )}
    </>
  );
}

export function QuickStudy({
  desk: d,
  noteOpen,
  setNoteOpen,
  tool,
  onTutor,
}: {
  desk: StudyDesk;
  noteOpen: boolean;
  setNoteOpen: (open: boolean) => void;
  tool: Tool;
  onTutor: () => void;
}) {
  const [showSteps, setShowSteps] = useState(false);
  const assistance =
    d.study.mode === "exam" && d.study.strictExam
      ? null
      : d.live?.explanation || d.lastExplanation;
  const [svg, setSvg] = useState("");
  const latex = d.live?.latex;
  useEffect(() => {
    let current = true;
    setSvg("");
    if (latex && !d.live?.text)
      formulaSvg(latex, "currentColor")
        .then((r) => {
          if (current) setSvg(r.svg);
        })
        .catch(() => {});
    return () => {
      current = false;
    };
  }, [latex, d.live?.text]);
  const q =
    d.activeQuestion?.page === d.pageQuestions[0]?.page
      ? d.activeQuestion
      : null;
  return (
    <div className="quick-study">
      <select
        aria-label="Canlı formül modu"
        title="PDF üzerindeki el yazısı"
        value={d.liveMode}
        onChange={(e) => d.setLiveMode(e.target.value as "suggest" | "off")}
      >
        <option value="suggest">El yazısını dönüştürmeden sor</option>
        <option value="off">Canlı formül kapalı</option>
      </select>
      <button aria-pressed={noteOpen} onClick={() => setNoteOpen(!noteOpen)}>
        Çalışma notum
      </button>
      {!(d.study.mode === "exam" && d.study.strictExam) && (
        <button onClick={onTutor}>Soru asistanı</button>
      )}
      {tool === "aiRegion" && (
        <span role="status">
          Sorunun çevresini sürükleyerek seç · Esc ile iptal
        </span>
      )}
      {q && (
        <div className="quick-options" aria-label="Hızlı soru cevabı">
          <button
            aria-pressed={d.practice}
            onClick={() => d.setPractice(!d.practice)}
            title="1–5 ile cevap ver ve sıradaki boş soruya geç"
          >
            Seri çözüm
          </button>

          <span>Soru {q.number}</span>
          {"ABCDE".split("").map((letter) => (
            <button
              key={letter}
              aria-label={"Hızlı cevap " + letter}
              aria-pressed={(d.exam?.answers[q.number] || q.answer) === letter}
              onClick={() => d.answer(letter, q.number)}
              disabled={d.study.mode === "exam" && d.exam?.finished}
            >
              {letter}
            </button>
          ))}
        </div>
      )}
      {!q && d.scanProgress !== null && (
        <span className="quick-muted">Sorular aranıyor…</span>
      )}
      {tool === "inkMath" && <span>İfadenin çevresini seç</span>}
      {!d.live && d.lastFormula && (
        <span className="quick-muted">{d.lastFormula} · Ctrl+Z</span>
      )}
      {d.liveReading && (
        <span role="status" className="quick-muted">
          El yazısı okunuyor…
        </span>
      )}
      {d.live && (
        <div className="quick-formula" aria-label="Canlı formül önerisi">
          {svg ? (
            <span dangerouslySetInnerHTML={{ __html: svg }} />
          ) : (
            <code>{d.live.latex}</code>
          )}
          <span>
            {d.live.label}
            {d.live.result !== null ? " · ≈ " + d.live.result : ""}
          </span>
          {d.live.uncertain && (
            <small title="Model kararsız; PDF’deki çizgi korunuyor">
              Kontrol et
            </small>
          )}
          {d.live.alternatives.length > 1 && (
            <select
              aria-label="Diğer formül okumaları"
              value={d.live.latex}
              onChange={(e) => void d.chooseReading(e.target.value)}
            >
              {d.live.alternatives.map((a, i) => (
                <option key={a.latex} value={a.latex}>
                  {i + 1} · {a.latex}
                </option>
              ))}
            </select>
          )}
          <button className="quick-apply" onClick={d.smoothLive}>
            Yazımı yumuşat
          </button>
          <button onClick={() => void d.applyLive()}>
            {d.live.text ? "Metne dönüştür" : "Formüle dönüştür"}
          </button>
          {!d.live.text && <button onClick={d.editLive}>Düzelt</button>}
          <button aria-label="Öneriyi kapat" onClick={d.clearLive}>
            ×
          </button>
        </div>
      )}
      {assistance && (
        <div className="assistant-steps">
          <button
            aria-expanded={showSteps}
            onClick={() => setShowSteps((v) => !v)}
          >
            Çözüm adımları
          </button>
          {showSteps && (
            <section aria-label="İşlem açıklaması">
              <strong>{assistance.title}</strong>
              <ol>
                {assistance.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <strong>{assistance.result}</strong>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
