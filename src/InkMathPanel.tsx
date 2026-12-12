import { useEffect, useRef, useState } from "react";
import { X, Check, RotateCcw, Loader2 } from "lucide-react";
import type { Mark } from "./types";
import { rankReadings } from "./mathAssist";
import { visiblePluses } from "./ink/operators";
import { formulaSvg, formulaStamp } from "./math";
import { cancelInkRecognition, inkPreview, recognizeInk } from "./ink/client";
export type InkCapture = {
  docId: string;
  page: number;
  marks: Mark[];
  initial?: string;
};
export default function InkMathPanel({
  capture,
  onClose,
  onApply,
}: {
  capture: InkCapture;
  onClose: () => void;
  onApply: (
    latex: string,
    stamp: { image: string; width: number; height: number },
  ) => void | Promise<void>;
}) {
  const [text, setText] = useState(capture.initial || ""),
    [candidates, setCandidates] = useState<string[]>([]),
    [busy, setBusy] = useState(!capture.initial),
    [applying, setApplying] = useState(false),
    [error, setError] = useState(""),
    [svg, setSvg] = useState(""),
    [valid, setValid] = useState(false),
    [elapsed, setElapsed] = useState(0);
  const alive = useRef(true),
    generation = useRef(0);
  const preview = useRef(
    capture.marks[0]?.tool === "stamp"
      ? capture.marks[0]?.image
      : inkPreview(capture.marks),
  );
  async function run() {
    const id = ++generation.current;
    setBusy(true);
    setError("");
    try {
      const r = await recognizeInk(capture.marks);
      if (alive.current && id === generation.current) {
        const plusCount = visiblePluses(capture.marks).length;
        const candidates = plusCount
          ? rankReadings(r.readings, false, false, plusCount).map(
              (reading) => reading.latex,
            )
          : r.candidates;
        setCandidates(candidates);
        setText(candidates[0] || "");
        if (!candidates.length)
          setError(
            "Artı işaretleri görüldü. İfadeyi kontrol edip yazabilirsin.",
          );
        setElapsed(r.totalMs);
      }
    } catch (e) {
      if (alive.current && id === generation.current)
        setError((e as Error).message);
    } finally {
      if (alive.current && id === generation.current) setBusy(false);
    }
  }
  useEffect(() => {
    alive.current = true;
    if (!capture.initial) void run();
    return () => {
      alive.current = false;
      generation.current++;
      cancelInkRecognition();
    };
  }, []);
  useEffect(() => {
    let dead = false;
    setValid(false);
    const timer = setTimeout(() => {
      if (!text.trim()) {
        setSvg("");
        return;
      }
      formulaSvg(text, capture.marks[0]?.color || "#202020")
        .then((r) => {
          if (!dead) {
            setSvg(r.svg);
            setValid(true);
          }
        })
        .catch((e) => {
          if (!dead) {
            setSvg("");
            setError("Formülü kontrol et: " + e.message);
          }
        });
    }, 180);
    return () => {
      dead = true;
      clearTimeout(timer);
    };
  }, [text]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !applying) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [applying]);
  return (
    <div
      className="modal-backdrop"
      onClick={() => {
        if (!applying) onClose();
      }}
    >
      <section
        className="studio-dialog ink-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="El yazısını formüle dönüştür"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <span className="eyebrow">PDF ÜZERİNDE EL YAZISI</span>
            <h2>Formüle dönüştür</h2>
          </div>
          <button
            className="icon-button"
            disabled={applying}
            onClick={onClose}
            aria-label="Dönüştürmeyi kapat"
          >
            <X size={20} />
          </button>
        </header>
        <p className="studio-hint">
          Yalnızca seçtiğin kalem çizgileri okunur. Sonucu kontrol et; Uygula
          ile aynı yere geçer. Ctrl+Z el yazısını geri getirir.
        </p>
        <div className="ink-comparison">
          <div>
            <span>El yazın</span>
            <div className="ink-source">
              <img src={preview.current} alt="Seçilen matematik el yazısı" />
            </div>
          </div>
          <div>
            <span>Formül önizlemesi</span>
            <div
              className="ink-render"
              aria-label="El yazısı formül önizlemesi"
            >
              {svg ? (
                <div dangerouslySetInnerHTML={{ __html: svg }} />
              ) : busy ? (
                <Loader2 className="spin" />
              ) : (
                "Sonuç burada görünecek"
              )}
            </div>
          </div>
        </div>
        {busy && (
          <p role="status">
            <Loader2 size={16} className="spin" /> Yerel matematik modeli
            okuyor… İptal edebilirsin.
          </p>
        )}
        <label className="field-label">
          Formül (LaTeX) — gerekiyorsa düzelt
          <textarea
            autoFocus
            aria-label="Algılanan matematik ifadesi"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError("");
            }}
            placeholder="\\frac{x+1}{2}=\\sqrt{9}"
          />
        </label>
        {candidates.length > 1 && (
          <div className="ink-candidates">
            {candidates.map((c, i) => (
              <button
                key={i}
                className={c === text ? "active" : ""}
                onClick={() => setText(c)}
                title={c}
              >
                Alternatif {i + 1}
              </button>
            ))}
          </div>
        )}
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <p className="studio-hint">
          Denklem, kesir, kök, üs ve alt indisler desteklenir; el yazısına göre
          hatalar olabilir. Tanıma otomatik olarak çizimini silmez.
          {elapsed > 0 ? ` İşlem: ${(elapsed / 1000).toFixed(1)} sn.` : ""}
        </p>
        <footer>
          <button
            className="button secondary"
            disabled={busy || applying || !!capture.initial}
            onClick={() => void run()}
          >
            <RotateCcw size={16} /> Tekrar oku
          </button>
          <button
            className="button secondary"
            disabled={applying}
            onClick={onClose}
          >
            İptal
          </button>
          <button
            className="button primary"
            disabled={busy || applying || !valid}
            onClick={async () => {
              setApplying(true);
              try {
                const stamp = await formulaStamp(
                  text,
                  capture.marks[0]?.color || "#202020",
                );
                if (alive.current) await onApply(text, stamp);
              } catch (e) {
                if (alive.current) setError((e as Error).message);
              } finally {
                if (alive.current) setApplying(false);
              }
            }}
          >
            <Check size={16} />
            {applying ? "Hazırlanıyor…" : "Aynı yere uygula"}
          </button>
        </footer>
      </section>
    </div>
  );
}
