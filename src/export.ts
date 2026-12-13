import { exportPaper } from "./paper";
import { PDFDocument, rgb, BlendMode, LineCapStyle, degrees } from "pdf-lib";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { segments, outline, polygonPath, bounds } from "./drawing";
import type { DocState, Mark } from "./types";
export async function exportAnnotated(
  bytes: Uint8Array,
  state: DocState,
  source: PDFDocumentProxy,
) {
  const output = await PDFDocument.load(bytes.slice());
  const pages = new Map(
    Object.entries(state.pages).map(([page, data]) => [
      Number(page),
      data.marks.slice(),
    ]),
  );
  for (const q of state.study?.questions || []) {
    if (q.source !== "manual" && !state.study?.verifiedScans?.includes(q.page))
      continue;
    const option = q.options?.find((o) => o.letter === q.answer);
    if (!option) continue;
    const { x, y, width, height } = option,
      pad = Math.max(2, height * 0.15);
    const ring: Mark = {
      id: q.id,
      tool: "ellipse",
      points: [
        [x - pad, y - pad, 0.5],
        [x + width + pad, y + height + pad, 0.5],
      ],
      color: "#168568",
      size: Math.max(1.25, height * 0.09),
      smoothing: 0,
      pressure: false,
      opacity: 1,
    };
    pages.set(q.page, [...(pages.get(q.page) || []), ring]);
  }
  for (const [number, marks] of pages) {
    const pattern = state.pages[number]?.pattern;
    if (!marks.length && !pattern) continue;
    const index = Number(number) - 1;
    if (index < 0 || index >= output.getPageCount()) continue;
    const original = await source.getPage(index + 1);
    const viewport = original.getViewport({ scale: 1 });
    const page = output.getPage(index);
    if (pattern && pattern !== "blank") exportPaper(page, pattern, viewport);
    for (const mark of marks) {
      const color = rgb(
        parseInt(mark.color.slice(1, 3), 16) / 255,
        parseInt(mark.color.slice(3, 5), 16) / 255,
        parseInt(mark.color.slice(5, 7), 16) / 255,
      );
      if (mark.tool === "stamp" && mark.image) {
        const b = bounds(mark),
          bl = viewport.convertToPdfPoint(b.x, b.y + b.height),
          br = viewport.convertToPdfPoint(b.x + b.width, b.y + b.height),
          tl = viewport.convertToPdfPoint(b.x, b.y);
        const image = await output.embedPng(mark.image);
        page.drawImage(image, {
          x: bl[0],
          y: bl[1],
          width: Math.hypot(br[0] - bl[0], br[1] - bl[1]),
          height: Math.hypot(tl[0] - bl[0], tl[1] - bl[1]),
          rotate: degrees(
            (Math.atan2(br[1] - bl[1], br[0] - bl[0]) * 180) / Math.PI,
          ),
          opacity: mark.opacity,
        });
      } else if (mark.tool === "pen" || mark.tool === "highlighter") {
        // PDF.js' inverse viewport handles rotation, crop boxes and nonzero page origins.
        const pts = outline(mark).map((p) => {
          const xy = viewport.convertToPdfPoint(p[0], p[1]);
          return [xy[0], -xy[1]];
        });
        const path = polygonPath(pts);
        if (path)
          page.drawSvgPath(path, {
            x: 0,
            y: 0,
            color,
            opacity: mark.opacity,
            blendMode:
              mark.tool === "highlighter"
                ? BlendMode.Multiply
                : BlendMode.Normal,
          });
      } else {
        for (const path of segments(mark)) {
          const pts = path.map((p) => viewport.convertToPdfPoint(p[0], p[1]));
          const closed = [
              "rect",
              "polygon",
              "ellipse",
              "triangle",
              "rightTriangle",
              "diamond",
              "trapezoid",
              "hexagon",
            ].includes(mark.tool),
            fill =
              mark.fill && closed
                ? rgb(
                    parseInt(mark.fill.slice(1, 3), 16) / 255,
                    parseInt(mark.fill.slice(3, 5), 16) / 255,
                    parseInt(mark.fill.slice(5, 7), 16) / 255,
                  )
                : undefined;
          const svg =
            "M " +
            pts.map((p) => `${p[0]},${-p[1]}`).join(" L ") +
            (closed ? " Z" : "");
          page.drawSvgPath(svg, {
            x: 0,
            y: 0,
            borderColor: color,
            borderWidth: mark.size,
            borderOpacity: mark.opacity,
            borderLineCap: LineCapStyle.Round,
            borderDashArray:
              mark.dash === "dash"
                ? [mark.size * 5, mark.size * 3]
                : mark.dash === "dot"
                  ? [mark.size, mark.size * 3]
                  : undefined,
            color: fill,
            opacity: mark.fillOpacity ?? 0.18,
          });
        }
      }
    }
  }
  output.setProducer("YKS Atölye · PDF.js + perfect-freehand + pdf-lib");
  return output.save();
}
