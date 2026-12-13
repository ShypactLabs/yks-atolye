import { useState, useEffect } from "react";
import {
  SlidersHorizontal,
  Mic,
  MicOff,
  PanelLeft,
  FilePlus2,
  Download,
  Undo2,
  Redo2,
  MousePointer2,
  Hand,
  PenLine,
  Highlighter,
  Eraser,
  Type,
  Scissors,
  NotebookPen,
  Sun,
  Moon,
  Minus,
  Plus,
  ChevronLeft,
  ChevronRight,
  Layers,
  Sigma,
  Maximize2,
  Minimize2,
} from "lucide-react";
import type { Props } from "./StitchWorkspace";
export function Reader(p: Props) {
  const [left, showLeft] = useState(false),
    [notes, showNotes] = useState(
      () => localStorage.getItem("leaf-notes") === "on",
    ),
    [focus, setFocus] = useState(false),
    [layers, showLayers] = useState(false);
  const [local, setLocal] = useState(false);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "F6") {
        e.preventDefault();
        setFocus((v) => !v);
        setMore(false);
        showLayers(false);
      }
      if (e.key === "Escape") {
        setFocus(false);
        setMore(false);
        showLayers(false);
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);
  const note = local ? p.pageNote : p.quickNote;
  const button = (
    label: string,
    Icon: typeof Download,
    fn: () => void,
    active?: boolean,
  ) => (
    <button
      key={label}
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={fn}
    >
      <Icon size={18} />
    </button>
  );
  if (!p.pdfName)
    return (
      <div className="leaf-empty">
        <button onClick={() => p.paperDialog("new")}>Yeni defter</button>
        <button onClick={() => p.action("import")}>PDF aç</button>
      </div>
    );
  return (
    <div className="leaf" data-reading={focus}>
      {focus && (
        <button
          className="leaf-return"
          aria-label="Panelleri göster"
          title="Odaktan çık · F6"
          onClick={() => setFocus(false)}
        >
          <Minimize2 size={17} />
        </button>
      )}
      {!focus && (
        <div className="leaf-top">
          {button("Sayfalar", PanelLeft, () => showLeft(!left), left)}
          {button("PDF aç", FilePlus2, () => p.action("import"))}
          {button(
            p.voiceOn ? "Mikrofonu kapat" : "Mikrofonu aç",
            p.voiceOn ? Mic : MicOff,
            p.toggleMic,
            p.voiceOn,
          )}
          <strong title={p.pdfName}>{p.pdfName}</strong>
          <small>{p.dirty ? "Kaydedilmedi" : "Kaydedildi"}</small>

          <i />
          {button("Geri al", Undo2, p.pdfUndo)}
          {button("Yinele", Redo2, p.pdfRedo)}
          <b />
          {button(
            "Taşı",
            Hand,
            () => p.pdfTool("hand"),
            p.activeTool === "hand",
          )}
          {button(
            "Kalem",
            PenLine,
            () => p.pdfTool("pen"),
            p.activeTool === "pen",
          )}
          {button(
            "Fosforlu kalem",
            Highlighter,
            () => p.pdfTool("highlighter"),
            p.activeTool === "highlighter",
          )}
          {button(
            "Silgi",
            Eraser,
            () => p.pdfTool("eraser"),
            p.activeTool === "eraser",
          )}
          {button(
            "Metin",
            Type,
            () => p.pdfTool("text"),
            p.activeTool === "text",
          )}
          <input
            type="color"
            aria-label="Mürekkep"
            value={p.penColor}
            onChange={(e) => p.colorChange(e.target.value)}
          />
          {button(
            "Diğer araçlar",
            SlidersHorizontal,
            () => {
              setMore(!more);
              showLayers(false);
            },
            more,
          )}
          <i />
          {button("Önceki sayfa", ChevronLeft, () =>
            p.changePage(Math.max(1, p.pdfPage - 1)),
          )}
          <input
            className="leaf-page"
            aria-label="Sayfa numarası"
            key={p.pdfPage}
            type="number"
            min={1}
            max={p.pdfCount}
            defaultValue={p.pdfPage}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                e.currentTarget.value = String(p.pdfPage);
                e.currentTarget.blur();
              }
            }}
            onBlur={(e) => {
              const n = e.target.valueAsNumber;
              if (Number.isInteger(n) && n >= 1 && n <= p.pdfCount)
                p.changePage(n);
              else e.target.value = String(p.pdfPage);
            }}
          />
          <span>/ {p.pdfCount}</span>
          {button("Sonraki sayfa", ChevronRight, () =>
            p.changePage(Math.min(p.pdfCount, p.pdfPage + 1)),
          )}
          {button("Uzaklaştır", Minus, () => p.zoomBy(-0.1))}
          <button
            title="Genişliğe sığdır · Ctrl+0 / Tam sayfa · Ctrl+9"
            onClick={() => p.zoomBy(1 - p.zoom)}
          >
            %{Math.round(p.zoom * 100)}
          </button>
          {button("Yakınlaştır", Plus, () => p.zoomBy(0.1))}
          {button(
            p.paperDark ? "Açık sayfa" : "Koyu sayfa",
            p.paperDark ? Sun : Moon,
            p.flipPaper,
          )}
          {button("Notlar", NotebookPen, () => showNotes(!notes), notes)}
          {button("Panelleri gizle", Maximize2, () => {
            setFocus(true);
            setMore(false);
            showLayers(false);
          })}
        </div>
      )}
      <div hidden={!more || focus} className="leaf-tools">
        {button("PDF dışa aktar", Download, () => p.action("export"))}

        <button onClick={() => p.paperDialog("change")}>Kâğıt</button>
        <button onClick={() => p.paperDialog("append")}>+ Sayfa</button>
        {(
          [
            ["select", "Seç", MousePointer2],
            ["clip", "Kesiti nota al", Scissors],
            ["formula", "Formül", Sigma],
          ] as const
        ).map(([id, name, icon]) =>
          button(name, icon, () => p.pdfTool(id), p.activeTool === id),
        )}
        <select
          aria-label="Şekil"
          value={
            [
              "line",
              "triangle",
              "rect",
              "ellipse",
              "trapezoid",
              "arrow",
            ].includes(p.activeTool)
              ? p.activeTool
              : ""
          }
          onChange={(e) => p.pdfTool(e.target.value)}
        >
          <option value="" disabled>
            Şekil
          </option>
          <option value="line">Çizgi</option>
          <option value="triangle">Üçgen</option>
          <option value="rect">Dikdörtgen</option>
          <option value="ellipse">Elips</option>
          <option value="trapezoid">Yamuk</option>
          <option value="arrow">Ok</option>
        </select>
        <b />
        {["#79db8d", "#917cf6", "#ff9579", "#fac841", "#202434"].map((c) => (
          <button
            key={c}
            aria-label={c}
            aria-pressed={p.penColor === c}
            onClick={() => p.colorChange(c)}
          >
            <span style={{ background: c }} />
          </button>
        ))}
        <input
          aria-label="Kalınlık"
          type="range"
          min=".5"
          max={p.activeTool === "highlighter" ? 50 : 14}
          step=".1"
          value={p.penSize}
          onChange={(e) => p.changePen(+e.target.value)}
        />
        <small>{p.penSize} pt</small>
        {button("Katmanlar", Layers, () => showLayers(!layers), layers)}
      </div>
      <div hidden={!layers} className="leaf-layers">
        {["drawings", "highlights", "tapes"].map((v, i) => (
          <label key={v}>
            <input
              type="checkbox"
              defaultChecked
              onChange={(e) => p.layerChange("layer-" + v, e.target.checked)}
            />
            {["Çizimler", "Vurgular", "Bantlar"][i]}
          </label>
        ))}
      </div>
      {p.activeTool === "stamp" && (
        <div className="leaf-layers">
          Yerleştirmek için sayfaya tıkla · Esc ile vazgeç
        </div>
      )}
      <div className="leaf-body">
        {left && !focus && <aside>{p.readerRail}</aside>}
        <div className="workspace" ref={p.workspaceRef}>
          {p.pdfBoard}
        </div>
        {notes && !focus && (
          <aside className="leaf-notes">
            <div className="rail-switch">
              <button aria-pressed={!local} onClick={() => setLocal(false)}>
                Ortak not
              </button>
              <button aria-pressed={local} onClick={() => setLocal(true)}>
                Sayfa notu · {p.pdfPage}
              </button>
            </div>
            <textarea
              data-pattern={localStorage.getItem("studio-paper") || "0"}
              placeholder="Düşüncelerini yaz…"
              value={note}
              onChange={(e) =>
                (local ? p.editPageNote : p.saveQuickNote)(e.target.value)
              }
            />
            <button
              disabled={!note.trim()}
              onClick={() => {
                p.addTask(note.trim().split("\n")[0], "PDF");
              }}
            >
              Görev oluştur
            </button>
            <button
              disabled={!note.trim()}
              onClick={() => {
                p.addCard(note);
                p.notify("Tekrar kartı eklendi");
              }}
            >
              Tekrar kartı oluştur
            </button>
          </aside>
        )}
      </div>
    </div>
  );
}
