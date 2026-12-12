import { useEffect, useRef, useState } from "react";
import { X, Check, PenLine, RotateCcw, Bookmark, Loader2 } from "lucide-react";
import { formulaStamp, formulaSvg, textStamp, templates } from "./math";
import type { PendingStamp } from "./Board";
import type { Subject } from "./types";
export default function FormulaPanel({
  initial = "math",
  subject,
  color,
  onClose,
  onPlace,
  onSave,
}: {
  initial?: "math" | "text" | "digit" | "graph";
  subject: Subject;
  color: string;
  onClose: () => void;
  onPlace: (stamp: PendingStamp) => void;
  onSave: (stamp: PendingStamp) => void;
}) {
  const [mode, setMode] = useState(initial),
    [value, setValue] = useState(
      initial === "text" ? "" : templates[subject]?.[0]?.tex || "x^2",
    ),
    [size, setSize] = useState(28),
    [svg, setSvg] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [digits, setDigits] = useState<{ digit: number; confidence: number }[]>([]),
    [digitText, setDigitText] = useState(""),
    [graph, setGraph] = useState("sin(x)"),
    [graphRange, setGraphRange] = useState(10);
  const pad = useRef<HTMLCanvasElement>(null),
    drawing = useRef(false),
    serial = useRef(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const clearPad = () => {
    if (!pad.current) return;
    const ctx = pad.current.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 320, 220);
    setDigits([]);
  };
  useEffect(() => {
    if (mode === "digit") clearPad();
  }, [mode]);
  useEffect(() => {
    if (mode !== "math") return;
    const id = ++serial.current;
    const timer = setTimeout(() => {
      formulaSvg(value || "\\square", color)
        .then((r) => {
          if (id === serial.current) {
            setSvg(r.svg);
            setError("");
          }
        })
        .catch((e) => {
          if (id === serial.current) {
            setError(e.message);
            setSvg("");
          }
        });
    }, 180);
    return () => clearTimeout(timer);
  }, [mode, value, color]);
  const graphStamp = async () => {
    if (graph.length > 200 || !/^[\w\s+\-*/^().,]+$/.test(graph))
      throw new Error(
        "Yalnızca sayılar, x ve sin/cos/sqrt/log gibi matematik ifadeleri kullan.",
      );
    const { compile } = await import("mathjs"),
      fn = compile(graph),
      c = document.createElement("canvas");
    c.width = 1000;
    c.height = 700;
    const ctx = c.getContext("2d")!,
      r = graphRange;
    ctx.strokeStyle = "#9298a5";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 350);
    ctx.lineTo(1000, 350);
    ctx.moveTo(500, 0);
    ctx.lineTo(500, 700);
    ctx.stroke();
    ctx.font = "22px Segoe UI";
    ctx.fillStyle = color;
    for (let i = -r; i <= r; i++) {
      if (i === 0) continue;
      const x = 500 + (i / r) * 480;
      ctx.fillText(String(i), x - 8, 377);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    let previous: number | null = null,
      valid = 0;
    for (let i = 0; i <= 800; i++) {
      const x = -r + (2 * r * i) / 800;
      let y: number;
      try {
        y = Number(fn.evaluate({ x, pi: Math.PI, e: Math.E }));
      } catch {
        continue;
      }
      const px = 500 + (x / r) * 480,
        py = 350 - (y / r) * 320;
      if (!Number.isFinite(y) || Math.abs(py) > 10000) {
        previous = null;
        continue;
      }
      if (previous === null || Math.abs(py - previous) > 400)
        ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
      previous = py;
      valid++;
    }
    ctx.stroke();
    if (valid < 2)
      throw new Error("Grafik çizilemedi. Örnek: sin(x), x^2, sqrt(x).");
    return {
      image: c.toDataURL("image/png"),
      width: 450,
      height: 315,
      content: graph,
      contentType: "image" as const,
    };
  };
  const build = async (): Promise<PendingStamp> => {
    if (mode === "graph") return graphStamp();
    const content = mode === "digit" ? digitText : value;
    if (!content.trim()) throw new Error("Önce bir ifade yaz.");
    const r =
      mode === "math"
        ? await formulaStamp(content, color)
        : await textStamp(content, color, size);
    const factor = mode === "math" ? size / 22 : 1;
    return {
      image: r.image,
      width: r.width * factor,
      height: r.height * factor,
      content,
      contentType: mode === "math" ? "math" : "text",
    };
  };
  const place = async (save = false) => {
    setBusy(true);
    setError("");
    try {
      const stamp = await build();
      if (!alive.current) return;
      if (save) onSave(stamp);
      else await onPlace(stamp);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const recognize = async () => {
    if (!pad.current) return;
    setBusy(true);
    setError("");
    try {
      const { recognizeDigit } = await import("./recognition");
      const result = await recognizeDigit(pad.current);
      setDigits(result);
      setDigitText(String(result[0].digit));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="formula-panel studio-dialog"
        role="dialog"
        aria-label="İfade atölyesi"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <span className="eyebrow">DÜŞÜNCENİ SAYFAYA TAŞI</span>
            <h2>İfade atölyesi</h2>
          </div>
          <button
            className="icon-button"
            onClick={onClose}
            aria-label="İfade atölyesini kapat"
          >
            <X />
          </button>
        </header>
        <div className="studio-tabs">
          {(
            [
              ["math", "Formül"],
              ["text", "Metin"],
              ["digit", "Rakam"],
              ["graph", "Grafik"],
            ] as const
          ).map(([id, title]) => (
            <button
              key={id}
              className={mode === id ? "active" : ""}
              onClick={() => {
                setMode(id);
                setError("");
              }}
            >
              {title}
            </button>
          ))}
        </div>
        {mode === "math" && (
          <>
            <div className="template-list">
              {(templates[subject] || []).map((t) => (
                <button key={t.name} onClick={() => setValue(t.tex)}>
                  {t.name}
                </button>
              ))}
            </div>
            <label className="field-label">
              Matematik / kimya ifadesi
              <textarea
                aria-label="Matematik ifadesi"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                spellCheck={false}
              />
            </label>
            <div
              className="formula-preview"
              aria-label="Formül önizlemesi"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
            <p className="studio-hint">
              Kesir: \frac&#123;a&#125;&#123;b&#125; · Kök: \sqrt&#123;x&#125; ·
              Kimya: \ce&#123;H2O&#125;. Şablonu seçip değerlerini
              değiştirebilirsin.
            </p>
          </>
        )}
        {mode === "text" && (
          <label className="field-label">
            Sayfaya ekleyeceğin metin
            <textarea
              aria-label="Sayfa metni"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Çözüm, açıklama veya bir hatırlatma…"
            />
          </label>
        )}
        {mode === "digit" && (
          <>
            <div className="digit-area">
              <canvas
                ref={pad}
                width={320}
                height={220}
                aria-label="Rakam çizim alanı"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drawing.current = true;
                  const r = e.currentTarget.getBoundingClientRect(),
                    ctx = e.currentTarget.getContext("2d")!;
                  ctx.beginPath();
                  ctx.moveTo(
                    ((e.clientX - r.left) * 320) / r.width,
                    ((e.clientY - r.top) * 220) / r.height,
                  );
                  ctx.strokeStyle = "black";
                  ctx.lineWidth = 15;
                  ctx.lineCap = "round";
                  ctx.lineJoin = "round";
                }}
                onPointerMove={(e) => {
                  if (!drawing.current) return;
                  const r = e.currentTarget.getBoundingClientRect(),
                    ctx = e.currentTarget.getContext("2d")!;
                  ctx.lineTo(
                    ((e.clientX - r.left) * 320) / r.width,
                    ((e.clientY - r.top) * 220) / r.height,
                  );
                  ctx.stroke();
                }}
                onPointerUp={(e) => {
                  drawing.current = false;
                  e.currentTarget.releasePointerCapture(e.pointerId);
                  recognize();
                }}
                onPointerCancel={() => {
                  drawing.current = false;
                }}
              />
              <div>
                <h3>Bir rakam çiz</h3>
                <p>
                  0–9 arasından tek rakam. El yazısı modeli öneri verir; sonucu
                  düzeltip yerleştirebilirsin.
                </p>
                <button className="button secondary" onClick={clearPad}>
                  <RotateCcw size={15} /> Temizle
                </button>
              </div>
            </div>
            <div className="digit-results">
              {digits.map((d) => (
                <button
                  onClick={() => setDigitText(String(d.digit))}
                  key={d.digit}
                >
                  <strong>{d.digit}</strong>
                  <small>%{Math.round(d.confidence * 100)}</small>
                </button>
              ))}
            </div>
            <label className="field-label">
              Yerleştirilecek sonuç
              <input
                aria-label="Rakam sonucu"
                value={digitText}
                onChange={(e) => setDigitText(e.target.value)}
              />
            </label>
          </>
        )}
        {mode === "graph" && (
          <>
            <label className="field-label">
              f(x)
              <input
                aria-label="Grafik fonksiyonu"
                value={graph}
                onChange={(e) => setGraph(e.target.value)}
                placeholder="sin(x), x^2, sqrt(x)"
              />
            </label>
            <label className="field-label">
              Eksen aralığı ±
              <input
                aria-label="Grafik aralığı"
                type="number"
                min="1"
                max="100"
                value={graphRange}
                onChange={(e) =>
                  setGraphRange(Math.min(100, Math.max(1, +e.target.value)))
                }
              />
            </label>
            <p className="studio-hint">
              Grafik hesaplanır ve sayfaya yerleştirilebilir bir görsele
              dönüşür. sin/cos radyan kullanır.
            </p>
          </>
        )}
        {mode !== "graph" && (
          <label className="field-label inline-field">
            Yazı boyutu{" "}
            <input
              aria-label="İfade boyutu"
              type="number"
              min="12"
              max="96"
              value={size}
              onChange={(e) =>
                setSize(Math.max(12, Math.min(96, +e.target.value)))
              }
            />
          </label>
        )}
        {error && (
          <p role="alert" className="studio-error">
            {error}
          </p>
        )}
        <footer>
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => place(true)}
          >
            <Bookmark size={16} /> Simgeye kaydet
          </button>
          <button
            className="button primary"
            disabled={busy || (!!error && mode === "math")}
            onClick={() => place()}
          >
            {busy ? (
              <Loader2 className="spinner-icon" size={16} />
            ) : (
              <PenLine size={16} />
            )}{" "}
            Sayfaya yerleştir
          </button>
        </footer>
      </section>
    </div>
  );
}
