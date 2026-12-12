// SPDX-FileCopyrightText: 2026 Çağdaş Yusuf / Shypact Labs
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import type { Mark, Point } from "./types";

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(
      1,
      ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1),
    ),
  );
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function simplify(points: Point[], tolerance: number): Point[] {
  let split = -1,
    max = tolerance;
  for (let i = 1; i < points.length - 1; i++) {
    const error = segmentDistance(points[i], points[0], points.at(-1)!);
    if (error > max) {
      split = i;
      max = error;
    }
  }
  return split < 0
    ? [points[0], points.at(-1)!]
    : [
        ...simplify(points.slice(0, split + 1), tolerance).slice(0, -1),
        ...simplify(points.slice(split), tolerance),
      ];
}
function cosine(a: Point, b: Point, c: Point) {
  return (
    ((a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1])) /
    (distance(a, b) * distance(b, c) || 1)
  );
}

export function smartShape(
  mark: Mark,
  scale = 1,
): { mark: Mark; name: string; confidence: number } | null {
  if (mark.tool !== "pen" || mark.points.length < 8) return null;
  // Bound recognition work per animation frame while retaining raw ink for reversal.
  const step = Math.max(1, Math.ceil(mark.points.length / 160));
  const pts = mark.points.filter(
    (_, i) => i % step === 0 || i === mark.points.length - 1,
  );
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  const first = pts[0],
    last = pts.at(-1)!,
    diagonal = Math.hypot(w, h);
  const ending = distance(first, last);
  const length = pts
    .slice(1)
    .reduce((sum, p, i) => sum + distance(p, pts[i]), 0);
  const make = (
    tool: Mark["tool"],
    points: Point[],
    name: string,
    confidence: number,
  ) => ({
    mark: { ...mark, tool, points, originalPoints: mark.points },
    name,
    confidence,
  });
  if (ending * scale >= 90 && ending / length > 0.985)
    return make("line", [first, last], "Çizgi", 0.985);
  if (
    Math.min(w, h) * scale < 48 ||
    ending > diagonal * 0.2 ||
    length < diagonal * 1.85
  )
    return null;

  const radius = pts.map((p) =>
    Math.hypot((p[0] - x - w / 2) / (w / 2), (p[1] - y - h / 2) / (h / 2)),
  );
  const mean = radius.reduce((sum, r) => sum + r, 0) / radius.length;
  const error = Math.sqrt(
    radius.reduce((sum, r) => sum + (r - mean) ** 2, 0) / radius.length,
  );
  const ellipse = () => {
    const circle = Math.min(w, h) / Math.max(w, h) > 0.85;
    const width = circle ? (w + h) / 2 : w,
      height = circle ? width : h;
    const cx = x + w / 2,
      cy = y + h / 2;
    return make(
      "ellipse",
      [
        [cx - width / 2, cy - height / 2, 0.5],
        [cx + width / 2, cy + height / 2, 0.5],
      ],
      circle ? "Çember" : "Elips",
      0.92,
    );
  };
  const largeLoop = Math.min(w, h) * scale >= 58;
  if (largeLoop && error <= 0.045 && mean >= 0.92 && mean <= 1.06)
    return ellipse();

  // Split the closed stroke at the farthest point so corners can sit anywhere.
  let far = 1;
  for (let i = 2; i < pts.length - 1; i++)
    if (distance(first, pts[i]) > distance(first, pts[far])) far = i;
  const tolerance = diagonal * 0.055;
  const vertices = [
    ...simplify(pts.slice(0, far + 1), tolerance).slice(0, -1),
    ...simplify([...pts.slice(far), first], tolerance).slice(0, -1),
  ];
  const corners = vertices.filter((p, i) => {
    const before = vertices[(i + vertices.length - 1) % vertices.length],
      after = vertices[(i + 1) % vertices.length];
    return (
      distance(p, before) > diagonal * 0.085 && cosine(before, p, after) > -0.9
    );
  });

  if (corners.length >= 3 && corners.length <= 8) {
    const errors = pts.map((p) =>
      Math.min(
        ...corners.map((q, i) =>
          segmentDistance(p, q, corners[(i + 1) % corners.length]),
        ),
      ),
    );
    const close =
      errors.filter((e) => e < diagonal * 0.028).length / errors.length;
    const edges = corners.map((p, i) =>
      distance(p, corners[(i + 1) % corners.length]),
    );
    if (close > 0.84 && Math.min(...edges) > diagonal * 0.13) {
      if (corners.length === 3) {
        const vertex = corners.findIndex(
          (b, i) =>
            Math.abs(cosine(corners[(i + 2) % 3], b, corners[(i + 1) % 3])) <
            0.13,
        );
        if (vertex >= 0) {
          const b = corners[vertex],
            a = corners[(vertex + 2) % 3],
            c = corners[(vertex + 1) % 3];
          const dx = a[0] - b[0],
            dy = a[1] - b[1],
            norm = Math.hypot(dx, dy);
          const height = ((c[1] - b[1]) * dx - (c[0] - b[0]) * dy) / norm;
          return make(
            "polygon",
            [
              a,
              b,
              [b[0] - (dy * height) / norm, b[1] + (dx * height) / norm, 0.5],
            ],
            "Dik üçgen",
            close,
          );
        }
      }
      if (
        corners.length === 4 &&
        corners.every(
          (p, i) =>
            Math.abs(cosine(corners[(i + 3) % 4], p, corners[(i + 1) % 4])) <
            0.34,
        )
      ) {
        const [a, b, c, d] = corners;
        const dx = b[0] - a[0] + c[0] - d[0],
          dy = b[1] - a[1] + c[1] - d[1],
          norm = Math.hypot(dx, dy);
        if (norm > 0) {
          const ux = dx / norm,
            uy = dy / norm;
          const turn =
            (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
          const vx = -uy * Math.sign(turn),
            vy = ux * Math.sign(turn);
          let width = (edges[0] + edges[2]) / 2,
            height = (edges[1] + edges[3]) / 2;
          const square =
            Math.min(width, height) / Math.max(width, height) > 0.85;
          if (square) width = height = (width + height) / 2;
          const cx = corners.reduce((sum, p) => sum + p[0], 0) / 4,
            cy = corners.reduce((sum, p) => sum + p[1], 0) / 4;
          const aligned: Point[] = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ].map(([sx, sy]) => [
            cx + (ux * sx * width + vx * sy * height) / 2,
            cy + (uy * sx * width + vy * sy * height) / 2,
            0.5,
          ]);
          return make("rect", aligned, square ? "Kare" : "Dikdörtgen", close);
        }
      }
      const labels: Record<number, string> = {
        3: "Üçgen",
        4: "Dörtgen",
        5: "Beşgen",
        6: "Altıgen",
        7: "Yedigen",
        8: "Sekizgen",
      };
      return make("polygon", corners, labels[corners.length], close);
    }
  }

  return largeLoop && error <= 0.11 && mean >= 0.85 && mean <= 1.1
    ? ellipse()
    : null;
}
