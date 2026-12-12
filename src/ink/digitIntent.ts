import type { Mark } from "../types";
import { bounds } from "../drawing";

export function hasNineLoop(marks: Mark[]) {
  if (!marks.length || marks.length > 2) return false;
  const points = marks.flatMap((m) => m.points);
  if (points.length < 8) return false;
  const box = bounds({ ...marks[0], points });
  if (
    box.height < 9 ||
    box.width / box.height < 0.32 ||
    box.width / box.height > 0.85
  )
    return false;
  const step = Math.max(1, Math.ceil(points.length / 90));
  const samples = points.filter(
    (_, i) => i % step === 0 || i === points.length - 1,
  );
  const low = samples.at(-1)!;
  if (low[1] < box.y + box.height * 0.83) return false;
  const upper = samples.filter((p) => p[1] < box.y + box.height * 0.62);
  for (let start = 0; start < Math.min(upper.length - 5, 15); start++) {
    const a = upper[start];
    let left = a[0],
      right = a[0],
      top = a[1],
      bottom = a[1];
    for (let end = start + 1; end < upper.length; end++) {
      const b = upper[end];
      left = Math.min(left, b[0]);
      right = Math.max(right, b[0]);
      top = Math.min(top, b[1]);
      bottom = Math.max(bottom, b[1]);
      if (
        right - left > box.width * 0.6 &&
        bottom - top > box.height * 0.23 &&
        Math.hypot(a[0] - b[0], a[1] - b[1]) < box.width * 0.19
      )
        return true;
    }
  }
  return false;
}
