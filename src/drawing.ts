import { getStroke } from "perfect-freehand";
import type { Mark, Point } from "./types";
type StrokeCache = {
  source: Mark["points"];
  count: number;
  last: string;
  size: number;
  smoothing: number;
  pressure: boolean;
  points: number[][];
  path?: Path2D;
};
const strokeCache = new WeakMap<Mark, StrokeCache>();
export function outline(mark: Mark): number[][] {
  const existing = strokeCache.get(mark),
    last = mark.points.at(-1)?.join(",") || "";
  if (
    existing &&
    existing.source === mark.points &&
    existing.count === mark.points.length &&
    existing.last === last &&
    existing.size === mark.size &&
    existing.smoothing === mark.smoothing &&
    existing.pressure === mark.pressure
  )
    return existing.points;
  const points = getStroke(mark.points, {
    size: mark.size,
    thinning: mark.pressure ? 0.38 : 0,
    smoothing: mark.smoothing,
    streamline: mark.smoothing * 0.65,
    simulatePressure: mark.pressure,
    last: true,
    start: { cap: true },
    end: { cap: true },
  });
  strokeCache.set(mark, {
    source: mark.points,
    count: mark.points.length,
    last,
    size: mark.size,
    smoothing: mark.smoothing,
    pressure: mark.pressure,
    points,
  });
  return points;
}
export function polygonPath(points: number[][]) {
  return points.length
    ? `M ${points.map((p) => `${p[0]},${p[1]}`).join(" L ")} Z`
    : "";
}
export function geometry(mark: Mark): number[][] {
  if (
    mark.tool === "polygon" ||
    (mark.tool === "rect" && mark.points.length === 4)
  )
    return [...mark.points, mark.points[0]];
  const a = mark.points[0],
    b = mark.points.at(-1)!;
  const x = Math.min(a[0], b[0]),
    y = Math.min(a[1], b[1]),
    w = Math.abs(b[0] - a[0]),
    h = Math.abs(b[1] - a[1]);
  if (mark.tool === "triangle")
    return [
      [x + w / 2, y],
      [x + w, y + h],
      [x, y + h],
      [x + w / 2, y],
    ];
  if (mark.tool === "rightTriangle")
    return [
      [x, y],
      [x, y + h],
      [x + w, y + h],
      [x, y],
    ];
  if (mark.tool === "diamond")
    return [
      [x + w / 2, y],
      [x + w, y + h / 2],
      [x + w / 2, y + h],
      [x, y + h / 2],
      [x + w / 2, y],
    ];
  if (mark.tool === "trapezoid")
    return [
      [x + w * 0.25, y],
      [x + w * 0.75, y],
      [x + w, y + h],
      [x, y + h],
      [x + w * 0.25, y],
    ];
  if (mark.tool === "hexagon")
    return Array.from({ length: 7 }, (_, i) => [
      x + w / 2 + (Math.cos((i * Math.PI) / 3) * w) / 2,
      y + h / 2 + (Math.sin((i * Math.PI) / 3) * h) / 2,
    ]);
  if (mark.tool === "spring" || mark.tool === "resistor")
    return [
      [x, y + h / 2],
      ...Array.from({ length: mark.tool === "spring" ? 45 : 11 }, (_, i) => [
        x + w * 0.1 + (w * 0.8 * i) / (mark.tool === "spring" ? 44 : 10),
        y + h / 2 + (i % 2 ? 1 : -1) * h * 0.35,
      ]),
      [x + w, y + h / 2],
    ];
  if (mark.tool === "rect")
    return [
      [a[0], a[1]],
      [b[0], a[1]],
      [b[0], b[1]],
      [a[0], b[1]],
      [a[0], a[1]],
    ];
  if (mark.tool === "ellipse")
    return Array.from({ length: 81 }, (_, i) => {
      const t = (i / 80) * Math.PI * 2;
      return [
        (a[0] + b[0]) / 2 + ((b[0] - a[0]) / 2) * Math.cos(t),
        (a[1] + b[1]) / 2 + ((b[1] - a[1]) / 2) * Math.sin(t),
      ];
    });
  return [a, b];
}
export function segments(mark: Mark): number[][][] {
  const a = mark.points[0],
    b = mark.points.at(-1)!,
    x = Math.min(a[0], b[0]),
    y = Math.min(a[1], b[1]),
    w = Math.abs(b[0] - a[0]),
    h = Math.abs(b[1] - a[1]);
  const head = (from: number[], to: number[]) => {
    const theta = Math.atan2(to[1] - from[1], to[0] - from[0]),
      len = Math.min(
        18,
        Math.max(7, Math.hypot(to[0] - from[0], to[1] - from[1]) * 0.18),
      );
    return [
      [
        to[0] - Math.cos(theta - 0.45) * len,
        to[1] - Math.sin(theta - 0.45) * len,
      ],
      to,
      [
        to[0] - Math.cos(theta + 0.45) * len,
        to[1] - Math.sin(theta + 0.45) * len,
      ],
    ];
  };
  if (mark.tool === "arrow") return [[a, b], head(a, b)];
  if (mark.tool === "doubleArrow") return [[a, b], head(a, b), head(b, a)];
  if (mark.tool === "axes") {
    const o = [x + w * 0.15, y + h * 0.85],
      ex = [x + w, y + h * 0.85],
      ey = [x + w * 0.15, y];
    return [
      [[x, o[1]], ex],
      [[o[0], y + h], ey],
      head(o, ex),
      head(o, ey),
      ...Array.from({ length: 4 }, (_, i) => [
        [o[0] + w * 0.17 * (i + 1), o[1] - 3],
        [o[0] + w * 0.17 * (i + 1), o[1] + 3],
      ]),
      ...Array.from({ length: 4 }, (_, i) => [
        [o[0] - 3, o[1] - h * 0.17 * (i + 1)],
        [o[0] + 3, o[1] - h * 0.17 * (i + 1)],
      ]),
    ];
  }
  if (mark.tool === "angle")
    return [
      [
        [x + w, y + h],
        [x, y + h],
        [x + w * 0.8, y],
      ],
      Array.from({ length: 25 }, (_, i) => {
        const t = (-Math.atan2(h, w * 0.8) * i) / 24;
        return [
          x + Math.cos(t) * Math.min(w, h) * 0.35,
          y + h + Math.sin(t) * Math.min(w, h) * 0.35,
        ];
      }),
    ];
  if (mark.tool === "lens")
    return [
      Array.from({ length: 41 }, (_, i) => {
        const t = (i / 40) * Math.PI * 2;
        return [
          x + w / 2 + Math.cos(t) * w * 0.25,
          y + h / 2 + (Math.sin(t) * h) / 2,
        ];
      }),
      [
        [x, y + h / 2],
        [x + w, y + h / 2],
      ],
    ];
  if (mark.tool === "venn")
    return [0.34, 0.66].map((cx) =>
      Array.from({ length: 65 }, (_, i) => [
        x + w * cx + Math.cos((i / 64) * Math.PI * 2) * w * 0.33,
        y + h / 2 + (Math.sin((i / 64) * Math.PI * 2) * h) / 2,
      ]),
    );
  return [geometry(mark)];
}
const images = new Map<string, HTMLImageElement>();
const tintedStamps = new WeakMap<
  HTMLImageElement,
  { color: string; surface: HTMLCanvasElement }
>();
export async function loadStamp(image: string) {
  let item = images.get(image);
  if (item?.complete) return item;
  item = new Image();
  images.set(image, item);
  await new Promise<void>((resolve, reject) => {
    item!.onload = () => resolve();
    item!.onerror = () => reject(new Error("Görsel okunamadı"));
    item!.src = image;
  });
  return item;
}
export function bounds(mark: Mark) {
  const pts = mark.points,
    x = Math.min(...pts.map((p) => p[0])),
    y = Math.min(...pts.map((p) => p[1]));
  return {
    x,
    y,
    width: Math.max(1, Math.max(...pts.map((p) => p[0])) - x),
    height: Math.max(1, Math.max(...pts.map((p) => p[1])) - y),
  };
}
export function displayColor(color: string, night: boolean) {
  if (!night) return color;
  const channels = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const amount = Math.max(...channels) < 65 ? 0.76 : 0.25;
  return (
    "#" +
    channels
      .map((c) =>
        Math.round(c + (255 - c) * amount)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
export function drawMark(
  ctx: CanvasRenderingContext2D,
  mark: Mark,
  night = false,
) {
  if (!mark.points.length) return;
  ctx.save();
  ctx.fillStyle = displayColor(mark.color, night);
  ctx.strokeStyle = displayColor(mark.color, night);
  ctx.globalAlpha = mark.opacity;
  ctx.lineWidth = mark.size;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (mark.tool === "stamp" && mark.image) {
    const image = images.get(mark.image),
      box = bounds(mark);
    if (image?.complete) {
      let source: CanvasImageSource = image;
      if (
        night &&
        (mark.contentType === "math" || mark.contentType === "text") &&
        image.naturalWidth
      ) {
        const color = displayColor(mark.color, true);
        let cached = tintedStamps.get(image);
        if (cached?.color !== color) {
          const surface = document.createElement("canvas");
          surface.width = image.naturalWidth;
          surface.height = image.naturalHeight;
          const pen = surface.getContext("2d")!;
          pen.drawImage(image, 0, 0);
          pen.globalCompositeOperation = "source-in";
          pen.fillStyle = color;
          pen.fillRect(0, 0, surface.width, surface.height);
          cached = { color, surface };
          tintedStamps.set(image, cached);
        }
        source = cached.surface;
      }
      ctx.drawImage(source, box.x, box.y, box.width, box.height);
    }
    ctx.restore();
    return;
  }
  ctx.setLineDash(
    mark.dash === "dash"
      ? [mark.size * 5, mark.size * 3]
      : mark.dash === "dot"
        ? [mark.size, mark.size * 3]
        : [],
  );
  if (mark.tool === "pen" || mark.tool === "highlighter") {
    if (mark.tool === "highlighter")
      ctx.globalCompositeOperation = night ? "screen" : "multiply";
    const pts = outline(mark),
      cache = strokeCache.get(mark)!;
    if (!cache.path) cache.path = new Path2D(polygonPath(pts));
    ctx.fill(cache.path);
  } else {
    for (const pts of segments(mark)) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      pts.slice(1).forEach((p) => ctx.lineTo(p[0], p[1]));
      if (
        mark.fill &&
        [
          "rect",
          "polygon",
          "ellipse",
          "triangle",
          "rightTriangle",
          "diamond",
          "trapezoid",
          "hexagon",
        ].includes(mark.tool)
      ) {
        ctx.save();
        ctx.fillStyle = displayColor(mark.fill, night);
        ctx.globalAlpha = mark.fillOpacity ?? 0.18;
        ctx.fill();
        ctx.restore();
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}
export function distanceToSegment(p: number[], a: number[], b: number[]) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    den = dx * dx + dy * dy;
  const t = den
    ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / den))
    : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
export function hitMark(mark: Mark, point: Point, radius: number) {
  if (
    mark.fill &&
    [
      "rect",
      "polygon",
      "ellipse",
      "triangle",
      "rightTriangle",
      "diamond",
      "trapezoid",
      "hexagon",
    ].includes(mark.tool)
  ) {
    const polygon = geometry(mark);
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i],
        b = polygon[j];
      if (
        a[1] > point[1] !== b[1] > point[1] &&
        point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0]
      )
        inside = !inside;
    }
    if (inside) return true;
  }
  if (mark.tool === "stamp") {
    const b = bounds(mark);
    return (
      point[0] >= b.x - radius &&
      point[0] <= b.x + b.width + radius &&
      point[1] >= b.y - radius &&
      point[1] <= b.y + b.height + radius
    );
  }
  const paths =
    mark.tool === "pen" || mark.tool === "highlighter"
      ? [mark.points]
      : segments(mark);
  const r = radius + mark.size / 2;
  for (const pts of paths) {
    if (pts.length === 1)
      return Math.hypot(pts[0][0] - point[0], pts[0][1] - point[1]) <= r;
    for (let i = 1; i < pts.length; i++)
      if (distanceToSegment(point, pts[i - 1], pts[i]) <= r) return true;
  }
  return false;
}
export function snapPoint(a: Point, b: Point): Point {
  const distance = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const angle =
    Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) / (Math.PI / 4)) *
    (Math.PI / 4);
  return [
    a[0] + Math.cos(angle) * distance,
    a[1] + Math.sin(angle) * distance,
    b[2],
  ];
}
