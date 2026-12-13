import type { Pattern } from "./types";
import { PDFDocument, rgb, type PDFPage } from "pdf-lib";
export const patterns: Record<Pattern, string> = {
  blank: "Düz",
  grid: "Kareli",
  dots: "Noktalı",
  lines: "Çizgili",
  isometric: "İzometrik",
};
export const sizes = {
  A4: [595, 842],
  A5: [420, 595],
  "Yatay A4": [842, 595],
  Kare: [650, 650],
} as const;
export async function blankBook(
  size: readonly [number, number],
  count: number,
) {
  const doc = await PDFDocument.create();
  doc.setSubject("Yaprak " + crypto.randomUUID());
  for (let i = 0; i < count; i++) doc.addPage([...size]);
  return doc.save();
}
export async function extendBook(
  bytes: Uint8Array,
  sheets: readonly (readonly [number, number])[],
) {
  if (!sheets.length) return bytes;
  if (sheets.length > 1000) throw Error("Ek sayfa sınırı aşıldı.");
  const doc = await PDFDocument.load(bytes);
  for (const [w, h] of sheets) {
    if (!(w >= 100 && h >= 100 && w <= 2000 && h <= 2000))
      throw Error("Geçersiz kâğıt boyutu.");
    doc.addPage([w, h]);
  }
  return doc.save();
}
function guides(
  pattern: Pattern,
  w: number,
  h: number,
  draw: (x: number, y: number, x2: number, y2: number) => void,
) {
  const step = pattern === "lines" ? 24 : 16;
  if (pattern === "blank") return;
  for (let y = step; y < h; y += step) {
    if (pattern === "dots" || pattern === "isometric") {
      for (
        let x = pattern === "isometric" && (y / step) % 2 ? step / 2 : step;
        x < w;
        x += step
      )
        draw(x, y, x + 0.12, y);
    } else draw(0, y, w, y);
  }
  if (pattern === "grid") for (let x = step; x < w; x += step) draw(x, 0, x, h);
}
export function paintPaper(
  canvas: HTMLCanvasElement,
  pattern: Pattern | undefined,
  w: number,
  h: number,
) {
  if (!pattern || pattern === "blank") return;
  const ctx = canvas.getContext("2d")!;
  ctx.save();
  ctx.scale(canvas.width / w, canvas.height / h);
  ctx.strokeStyle = "#849bb3";
  ctx.globalAlpha = 0.42;
  ctx.lineCap = "round";
  ctx.lineWidth = pattern === "dots" || pattern === "isometric" ? 1.7 : 0.65;
  ctx.beginPath();
  guides(pattern, w, h, (x, y, x2, y2) => {
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
  });
  ctx.stroke();
  ctx.restore();
}
export function exportPaper(
  page: PDFPage,
  pattern: Pattern,
  view: {
    width: number;
    height: number;
    convertToPdfPoint: (x: number, y: number) => number[];
  },
) {
  const color = rgb(0.52, 0.61, 0.7);
  const point = (a: number, b: number) => {
    const [x, y] = view.convertToPdfPoint(a, b);
    return { x, y };
  };
  guides(pattern, view.width, view.height, (x, y, a, b) => {
    if (pattern === "dots" || pattern === "isometric")
      page.drawCircle({ ...point(x, y), size: 0.85, color, opacity: 0.42 });
    else
      page.drawLine({
        start: point(x, y),
        end: point(a, b),
        color,
        opacity: 0.42,
        thickness: 0.65,
      });
  });
}
