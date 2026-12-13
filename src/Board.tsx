import { paintPaper } from "./paper";
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { bounds, drawMark, hitMark, loadStamp, snapPoint } from "./drawing";
import { smartShape } from "./study";
import type { Mark, MarkLayer, Point, Question, Tool } from "./types";
export type PendingStamp = {
  image: string;
  width: number;
  height: number;
  content: string;
  contentType: Mark["contentType"];
  template?: Mark;
};
type Box = { x: number; y: number; width: number; height: number };
type Props = {
  sourceRegion?: import("./types").PdfRegion;
  onClearSource?: () => void;
  pdf: PDFDocumentProxy;
  page: number;
  pattern?: import("./types").Pattern;
  zoom: number;
  width: number;
  marks: Mark[];
  layer?: MarkLayer;
  isolateLayer?: boolean;
  tool: Tool;
  color: string;
  size: number;
  opacity: number;
  smoothing: number;
  pressure: boolean;
  night: boolean;
  dash?: Mark["dash"];
  fill?: string;
  fillOpacity?: number;
  smart?: boolean;
  selected?: string | null;
  allSelected?: boolean;
  onSelect?: (id: string | null) => void;
  stamp?: PendingStamp | null;
  onPlaced?: () => void;
  onRegion?: (
    box: Box,
    kind: "clip" | "question" | "inkMath" | "aiRegion",
  ) => void;
  questions?: Question[];
  activeQuestion?: string | null;
  onQuestion?: (q: Question) => void;
  onCommit: (marks: Mark[]) => void;
  onInk?: (mark: Mark) => void;
  onAnswerInk?: (mark: Mark) => boolean;
  onInkStart?: () => void;
  onError: (text: string) => void;
  onSize: (size: [number, number]) => void;
};
type Gesture = {
  pointer: number;
  mode:
    | "draw"
    | "erase"
    | "pan"
    | "move"
    | "resize"
    | "clip"
    | "question"
    | "inkMath"
    | "aiRegion";
  before: Mark[];
  remaining: Mark[];
  draft: Mark | null;
  start: Point;
  last: Point;
  client: [number, number];
  moved: boolean;
  preview?: ReturnType<typeof smartShape>;
};
export default function Board(p: Props) {
  const paper = useRef<HTMLCanvasElement>(null),
    ink = useRef<HTMLCanvasElement>(null),
    live = useRef<HTMLCanvasElement>(null),
    gesture = useRef<Gesture | null>(null),
    space = useRef(false),
    raf = useRef(0),
    latest = useRef(p);
  latest.current = p;
  const hasFrame = useRef(false);
  const [dimensions, setDimensions] = useState<[number, number]>([595, 842]),
    [rendering, setRendering] = useState(true),
    [moving, setMoving] = useState(false);
  const scale = Math.max(0.05, p.width / dimensions[0]) * p.zoom,
    width = dimensions[0] * scale,
    height = dimensions[1] * scale,
    dpr = Math.min(devicePixelRatio || 1, 2),
    pixelScale = Math.min(
      scale * dpr,
      Math.sqrt(24_000_000 / (dimensions[0] * dimensions[1])),
    );
  const setup = (canvas: HTMLCanvasElement) => {
    const w = Math.ceil(dimensions[0] * pixelScale),
      h = Math.ceil(dimensions[1] * pixelScale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
    return ctx;
  };
  const visible = (mark: Mark) =>
    !p.isolateLayer || (mark.layer || "first") === (p.layer || "first");
  const repaint = (marks: Mark[]) => {
    if (ink.current) {
      const ctx = setup(ink.current);
      for (const m of marks.filter(visible)) drawMark(ctx, m, p.night);
    }
  };
  const paintDraft = () => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      if (!live.current) return;
      const ctx = setup(live.current),
        g = gesture.current;
      if (g?.draft) {
        g.preview =
          p.smart && g.mode === "draw" ? smartShape(g.draft, scale) : null;
        live.current.dataset.shapePreview = g.preview?.name || "";
        drawMark(ctx, g.preview?.mark ?? g.draft, p.night);
        if (
          [
            "move",
            "resize",
            "clip",
            "question",
            "inkMath",
            "aiRegion",
          ].includes(g.mode)
        ) {
          const b = bounds(g.draft);
          ctx.strokeStyle = "#b9a3f2";
          ctx.lineWidth = 1.5 / scale;
          ctx.setLineDash([5 / scale, 4 / scale]);
          ctx.strokeRect(b.x, b.y, b.width, b.height);
        }
      }
    });
  };
  useEffect(() => {
    let cancelled = false;
    let task: { cancel(): void; promise: Promise<void> } | null = null;
    if (!hasFrame.current) setRendering(true);
    (async () => {
      const page = await p.pdf.getPage(p.page);
      if (cancelled) return;
      const base = page.getViewport({ scale: 1 });
      setDimensions([base.width, base.height]);
      latest.current.onSize([base.width, base.height]);
      const desired = (p.width / base.width) * p.zoom * dpr,
        renderScale = Math.min(
          desired,
          Math.sqrt(24_000_000 / (base.width * base.height)),
        ),
        viewport = page.getViewport({ scale: renderScale }),
        buffer = document.createElement("canvas");
      buffer.width = Math.ceil(viewport.width);
      buffer.height = Math.ceil(viewport.height);
      task = page.render({
        canvas: buffer,
        canvasContext: buffer.getContext("2d")!,
        viewport,
      });
      await task.promise;
      if (cancelled || !paper.current) return;
      paintPaper(buffer, p.pattern, base.width, base.height);
      paper.current.width = buffer.width;
      paper.current.height = buffer.height;
      paper.current.getContext("2d")!.drawImage(buffer, 0, 0);
      hasFrame.current = true;
      setRendering(false);
    })().catch((e) => {
      if (!cancelled && e.name !== "RenderingCancelledException") {
        setRendering(false);
        latest.current.onError("Sayfa açılamadı: " + e.message);
      }
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [p.pdf, p.page, p.width, p.zoom, dpr, p.pattern]);
  useEffect(() => {
    let cancelled = false;
    repaint(p.marks);
    Promise.all(p.marks.filter((m) => m.image).map((m) => loadStamp(m.image!)))
      .then(() => {
        if (!cancelled) repaint(latest.current.marks);
      })
      .catch(() => {});
    if (live.current) setup(live.current);
    return () => {
      cancelled = true;
    };
  }, [
    p.marks,
    p.night,
    p.layer,
    p.isolateLayer,
    scale,
    pixelScale,
    dimensions,
  ]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement;
        if (
          e.code === "Space" &&
          !target.matches("input,textarea,select,[contenteditable=true]")
        ) {
          space.current = true;
          e.preventDefault();
        }
      },
      up = (e: KeyboardEvent) => {
        if (e.code === "Space") space.current = false;
      },
      blur = () => {
        space.current = false;
      };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      cancelAnimationFrame(raf.current);
    };
  }, []);
  const point = (e: {
    clientX: number;
    clientY: number;
    pressure: number;
    pointerType?: string;
  }): Point => {
    const r = live.current!.getBoundingClientRect();
    return [
      ((e.clientX - r.left) * dimensions[0]) / r.width,
      ((e.clientY - r.top) * dimensions[1]) / r.height,
      e.pointerType === "pen" ? e.pressure : 0.5,
    ];
  };
  const reset = () => {
    cancelAnimationFrame(raf.current);
    if (live.current) delete live.current.dataset.shapePreview;
    gesture.current = null;
    setMoving(false);
    if (live.current) setup(live.current);
  };
  const make = (tool: Mark["tool"], points: Point[]): Mark => ({
    id: crypto.randomUUID(),
    layer: p.layer,
    tool,
    points,
    color: p.color,
    size: p.size,
    opacity: p.opacity,
    smoothing: p.smoothing,
    pressure: p.pressure && tool === "pen",
    dash: p.dash,
    fill: p.fill,
    fillOpacity: p.fillOpacity,
  });
  const sourceMarker = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!p.sourceRegion || rendering || !sourceMarker.current) return;
    const frame = requestAnimationFrame(() =>
      sourceMarker.current?.scrollIntoView({
        block: "center",
        inline: "center",
        behavior: "instant",
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [p.sourceRegion, rendering]);
  return (
    <div className="paper-wrap" style={{ width, height }}>
      <canvas
        ref={paper}
        className="pdf-layer"
        style={{ width, height }}
        aria-label={`PDF sayfa ${p.page}`}
      />
      <canvas ref={ink} className="ink-layer" style={{ width, height }} />
      <canvas
        ref={live}
        className={`live-layer cursor-${p.tool}`}
        style={{ width, height }}
        aria-label="Çizim alanı"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (gesture.current || !hasFrame.current) return;
          e.preventDefault();
          const pt = point(e),
            pan = p.tool === "hand" || space.current || e.button === 1,
            erase = p.tool === "eraser" || e.button === 2;
          e.currentTarget.setPointerCapture(e.pointerId);
          if (!pan && !erase && p.tool === "stamp") {
            if (p.stamp) {
              const s = p.stamp,
                w = Math.min(s.width, dimensions[0] * 0.8),
                h = (s.height * w) / s.width,
                mark = {
                  ...make("stamp", [pt, [pt[0] + w, pt[1] + h, 0.5]]),
                  opacity: 1,
                  image: s.image,
                  content: s.content,
                  contentType: s.contentType,
                };
              if (s.template) {
                const source = s.template,
                  b = bounds(source),
                  sx = w / b.width,
                  sy = h / b.height;
                Object.assign(mark, {
                  ...source,
                  id: mark.id,
                  layer: p.layer,
                  points: source.points.map((q) => [
                    pt[0] + (q[0] - b.x) * sx,
                    pt[1] + (q[1] - b.y) * sy,
                    q[2],
                  ]),
                });
              }
              p.onCommit([...p.marks, mark]);
              p.onSelect?.(mark.id);
              p.onPlaced?.();
            }
            e.currentTarget.releasePointerCapture(e.pointerId);
            return;
          }
          if (!pan && !erase && p.tool === "select") {
            const selected = p.marks.find(
                (m) => m.id === p.selected && visible(m),
              ),
              box = selected ? bounds(selected) : null,
              resize =
                box &&
                Math.hypot(
                  pt[0] - box.x - box.width,
                  pt[1] - box.y - box.height,
                ) <
                  14 / scale,
              hit = resize
                ? selected
                : [...p.marks]
                    .reverse()
                    .find((m) => visible(m) && hitMark(m, pt, 7 / scale));
            p.onSelect?.(hit?.id || null);
            if (!hit) {
              e.currentTarget.releasePointerCapture(e.pointerId);
              return;
            }
            gesture.current = {
              pointer: e.pointerId,
              mode: resize ? "resize" : "move",
              before: p.marks,
              remaining: p.marks,
              draft: { ...hit, points: hit.points.map((q) => [...q] as Point) },
              start: pt,
              last: pt,
              client: [e.clientX, e.clientY],
              moved: false,
            };
            setMoving(true);
            repaint(p.marks.filter((m) => m.id !== hit.id));
            paintDraft();
            return;
          }
          if (!pan && !erase && p.tool === "pen") p.onInkStart?.();
          const region =
              p.tool === "clip" ||
              p.tool === "question" ||
              p.tool === "inkMath" ||
              p.tool === "aiRegion",
            draft =
              pan || erase
                ? null
                : make(region ? "rect" : (p.tool as Mark["tool"]), [pt]);
          if (region && draft) {
            draft.fill = "#9680d6";
            draft.fillOpacity = 0.1;
            draft.dash = "dash";
          }
          const g: Gesture = {
            pointer: e.pointerId,
            mode: pan
              ? "pan"
              : erase
                ? "erase"
                : region
                  ? (p.tool as "clip" | "question" | "inkMath" | "aiRegion")
                  : "draw",
            before: p.marks,
            remaining: p.marks,
            draft,
            start: pt,
            last: pt,
            client: [e.clientX, e.clientY],
            moved: false,
          };
          gesture.current = g;
          if (erase) {
            g.remaining = g.remaining.filter(
              (m) => !visible(m) || !hitMark(m, pt, 10 / scale),
            );
            repaint(g.remaining);
          }
          paintDraft();
        }}
        onPointerMove={(e) => {
          const g = gesture.current;
          if (!g || g.pointer !== e.pointerId) return;
          if (g.mode === "pan") {
            const scroller = e.currentTarget.closest(".workspace")!;
            scroller.scrollLeft -= e.clientX - g.client[0];
            scroller.scrollTop -= e.clientY - g.client[1];
            g.client = [e.clientX, e.clientY];
            return;
          }
          const pt = point(e);
          if ((g.mode === "move" || g.mode === "resize") && g.draft) {
            const source = g.before.find((m) => m.id === g.draft!.id)!;
            if (g.mode === "move") {
              const dx = pt[0] - g.start[0],
                dy = pt[1] - g.start[1];
              g.draft.points = source.points.map((q) => [
                q[0] + dx,
                q[1] + dy,
                q[2],
              ]);
              if (source.originalPoints)
                g.draft.originalPoints = source.originalPoints.map((q) => [
                  q[0] + dx,
                  q[1] + dy,
                  q[2],
                ]);
            } else {
              const b = bounds(source),
                sx = Math.max(5, pt[0] - b.x) / b.width,
                sy = Math.max(5, pt[1] - b.y) / b.height;
              g.draft.points = source.points.map((q) => [
                b.x + (q[0] - b.x) * sx,
                b.y + (q[1] - b.y) * sy,
                q[2],
              ]);
            }
            g.moved = true;
            paintDraft();
            return;
          }
          const coalesced = e.nativeEvent.getCoalescedEvents?.(),
            events = coalesced?.length ? coalesced : [e.nativeEvent];
          for (const event of events) {
            const q = point(event);
            if (g.mode === "erase") {
              const steps = Math.max(
                1,
                Math.ceil(
                  Math.hypot(q[0] - g.last[0], q[1] - g.last[1]) / (7 / scale),
                ),
              );
              for (let i = 1; i <= steps; i++) {
                const test: Point = [
                  g.last[0] + ((q[0] - g.last[0]) * i) / steps,
                  g.last[1] + ((q[1] - g.last[1]) * i) / steps,
                  0.5,
                ];
                g.remaining = g.remaining.filter(
                  (m) => !visible(m) || !hitMark(m, test, 10 / scale),
                );
              }
            } else if (g.draft) {
              if (
                !["pen", "highlighter"].includes(g.draft.tool) ||
                (g.draft.tool === "highlighter" && e.shiftKey)
              ) {
                let end = q;
                if (
                  e.shiftKey &&
                  ["line", "arrow", "doubleArrow"].includes(g.draft.tool)
                )
                  end = snapPoint(g.start, q);
                if (e.shiftKey && ["rect", "ellipse"].includes(g.draft.tool)) {
                  const d = Math.max(
                    Math.abs(q[0] - g.start[0]),
                    Math.abs(q[1] - g.start[1]),
                  );
                  end = [
                    g.start[0] + Math.sign(q[0] - g.start[0]) * d,
                    g.start[1] + Math.sign(q[1] - g.start[1]) * d,
                    0.5,
                  ];
                }
                if (g.draft.tool === "highlighter")
                  end = [q[0], g.start[1], 0.5];
                g.draft.points = [g.start, end];
              } else if (
                Math.hypot(q[0] - g.last[0], q[1] - g.last[1]) >
                0.15 / scale
              )
                g.draft.points.push(q);
            }
            g.last = q;
            g.moved = true;
          }
          if (g.mode === "erase") repaint(g.remaining);
          else paintDraft();
        }}
        onPointerUp={(e) => {
          const g = gesture.current;
          if (!g || g.pointer !== e.pointerId) return;
          cancelAnimationFrame(raf.current);
          let next = g.before;
          if (
            g.mode === "clip" ||
            g.mode === "question" ||
            g.mode === "inkMath" ||
            g.mode === "aiRegion"
          ) {
            if (g.draft) {
              const b = bounds(g.draft);
              if (b.width > 10 && b.height > 10) p.onRegion?.(b, g.mode);
            }
          } else if (g.mode === "erase") next = g.remaining;
          else if ((g.mode === "move" || g.mode === "resize") && g.draft)
            next = g.moved
              ? g.before.map((m) => (m.id === g.draft!.id ? g.draft! : m))
              : g.before;
          else if (g.mode === "draw" && g.draft) {
            if (
              g.draft.points.length === 1 &&
              !["pen", "highlighter"].includes(g.draft.tool)
            )
              g.draft.points.push(point(e));
            const answered = g.draft.tool === "pen" && p.onAnswerInk?.(g.draft);
            if (p.smart && !answered) {
              const suggestion = smartShape(g.draft, scale);
              if (suggestion) {
                g.draft = suggestion.mark;
              }
            }
            next = [...g.before, g.draft];
            if (
              !answered &&
              (g.draft.tool === "pen" || g.draft.tool === "line")
            )
              p.onInk?.(g.draft);
          }
          if (next !== g.before) p.onCommit(next);
          repaint(next);
          reset();
          e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onPointerCancel={() => {
          const g = gesture.current;
          if (g) repaint(g.before);
          reset();
        }}
        onLostPointerCapture={() => {
          const g = gesture.current;
          if (g) {
            repaint(g.before);
            reset();
          }
        }}
      />
      {p.allSelected && (
        <div className="page-selection-outline" aria-hidden="true" />
      )}
      {p.allSelected &&
        p.marks.filter(visible).map((mark) => {
          const b = bounds(mark);
          return (
            <div
              key={mark.id}
              className="selection-box page-mark-selection"
              aria-hidden="true"
              style={{
                left: b.x * scale - 4,
                top: b.y * scale - 4,
                width: b.width * scale + 8,
                height: b.height * scale + 8,
              }}
            />
          );
        })}
      {!moving &&
        p.selected &&
        (() => {
          const mark = p.marks.find((m) => m.id === p.selected && visible(m));
          if (!mark) return null;
          const b = bounds(mark);
          return (
            <div
              className="selection-box"
              style={{
                left: b.x * scale - 4,
                top: b.y * scale - 4,
                width: b.width * scale + 8,
                height: b.height * scale + 8,
              }}
            >
              <i />
            </div>
          );
        })()}
      {p.questions?.flatMap((q) =>
        (q.options || [])
          .filter((o) => o.letter === q.answer)
          .map((o) => (
            <span
              key={q.id}
              className="pdf-answer-mark"
              aria-label={`PDF soru ${q.number} cevap ${o.letter}`}
              style={{
                left: (o.x + o.width / 2) * scale,
                top: (o.y + o.height / 2) * scale,
                width: Math.max(15, o.width * scale + 8),
                height: Math.max(15, o.height * scale + 8),
              }}
            />
          )),
      )}
      {p.questions?.map((q) => (
        <div
          className={`question-box ${p.activeQuestion === q.id ? "active" : ""}`}
          key={q.id}
          style={{
            left: q.x * scale,
            top: q.y * scale,
            width: q.width * scale,
            height: q.height * scale,
          }}
        >
          <button
            aria-label={`Soru ${q.number}`}
            onClick={() => p.onQuestion?.(q)}
          >
            {q.number}
            {q.answer && ` · ${q.answer}`}
          </button>
        </div>
      ))}
      {p.sourceRegion && (
        <button
          type="button"
          ref={sourceMarker}
          className="pdf-region-anchor"
          aria-label="Bağlı PDF kesiti · işareti kapat"
          title="İşareti kapat"
          onClick={p.onClearSource}
          style={{
            left: p.sourceRegion.x * scale,
            top: p.sourceRegion.y * scale,
            width: p.sourceRegion.width * scale,
            height: p.sourceRegion.height * scale,
          }}
        >
          <span>PDF kesiti ×</span>
        </button>
      )}
      {rendering && (
        <div className="rendering">
          <span className="spinner" /> Sayfa hazırlanıyor
        </div>
      )}
    </div>
  );
}
