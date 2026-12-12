import { bounds } from "../drawing";
import type { Mark } from "../types";

export function visiblePluses(marks: Mark[]) {
  const strokes = marks
    .map((mark) => {
      if (!mark.points.length) return null;
      const b = bounds(mark),
        start = mark.points[0],
        end = mark.points.at(-1)!;
      const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
      if (
        length < 5 ||
        mark.points.some(
          ([x, y]) =>
            Math.abs(
              (x - start[0]) * (end[1] - start[1]) -
                (y - start[1]) * (end[0] - start[0]),
            ) /
              length >
            length * 0.14,
        )
      )
        return null;
      return { ...b, cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
    })
    .filter((s) => s !== null);
  return strokes
    .filter(
      (h) =>
        h.width > h.height * 2.2 &&
        strokes.some(
          (v) =>
            v.height > v.width * 2.2 &&
            v.height / h.width > 0.35 &&
            v.height / h.width < 2.1 &&
            Math.abs(v.cx - h.cx) < h.width * 0.27 &&
            Math.abs(v.cy - h.cy) < v.height * 0.24,
        ),
    )
    .map((h) => h.cx)
    .sort((a, b) => a - b);
}
