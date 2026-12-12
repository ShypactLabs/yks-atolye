import type { PDFDocumentProxy } from "pdfjs-dist";
export type TutorArea = { x: number; y: number; width: number; height: number };
export async function renderTutorArea(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  box: TutorArea,
) {
  const page = await pdf.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const pad = Math.min(14, Math.max(2, box.width * 0.018));
  const x = Math.max(0, box.x - pad),
    y = Math.max(0, box.y - pad);
  const right = Math.min(base.width, box.x + box.width + pad),
    bottom = Math.min(base.height, box.y + box.height + pad);
  const width = right - x,
    height = bottom - y;
  if (width < 5 || height < 5) throw new Error("Soru alanı çok küçük.");
  const scale = Math.min(3, 1250 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext("2d")!;
  await page.render({
    canvas,
    canvasContext: ctx,
    viewport: page.getViewport({ scale }),
    transform: [1, 0, 0, 1, -x * scale, -y * scale],
    background: "#fff",
  }).promise;
  const image = canvas.toDataURL("image/jpeg", 0.9);
  canvas.width = canvas.height = 1;
  return image;
}
