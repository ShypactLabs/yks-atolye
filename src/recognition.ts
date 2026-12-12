import type { PDFDocumentProxy } from "pdfjs-dist";
import type { TextItem } from "pdfjs-dist/types/src/display/api";
import { Util } from "pdfjs-dist";
import { verifiedQuestionBoxes, type TextBox } from "./study";
import type { Question } from "./types";
import { drawMark, loadStamp } from "./drawing";
import type { Mark } from "./types";
import onnxWasmUrl from "../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
let workerPromise: Promise<import("tesseract.js").Worker> | null = null;
let progressCallback = (value: number) => {};
async function ocrWorker() {
  if (!workerPromise)
    workerPromise = import("tesseract.js")
      .then(({ createWorker }) =>
        createWorker("tur+eng", 1, {
          workerPath: new URL("./runtime/ocr-worker.js", location.href).href,
          corePath: new URL("./runtime/tesseract/", location.href).href,
          langPath: new URL("./ocr/", location.href).href,
          workerBlobURL: false,
          cacheMethod: "none",
          logger: (m) => {
            if (m.status === "recognizing text") progressCallback(m.progress);
          },
        }),
      )
      .catch((e) => {
        workerPromise = null;
        throw e;
      });
  return workerPromise;
}
let queuedOcr: Promise<unknown> = Promise.resolve();
export function recognizePage(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  onProgress: (n: number) => void = () => {},
) {
  const job = queuedOcr
    .catch(() => {})
    .then(async () => {
      const page = await pdf.getPage(pageNumber),
        base = page.getViewport({ scale: 1 });
      onProgress(0);
      progressCallback = onProgress;
      const worker = await ocrWorker();
      await worker.setParameters({ preserve_interword_spaces: "1" });
      const scale = Math.min(1.5, 1800 / base.width),
        viewport = page.getViewport({ scale }),
        canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({
        canvas,
        canvasContext: canvas.getContext("2d")!,
        viewport,
      }).promise;
      try {
        const result = await worker.recognize(
          canvas,
          {},
          { blocks: true, text: true },
        );
        return { data: result.data, scale };
      } finally {
        canvas.width = canvas.height = 1;
      }
    });
  queuedOcr = job;
  return job;
}
export async function findQuestions(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  onProgress: (n: number) => void,
): Promise<Question[]> {
  const page = await pdf.getPage(pageNumber),
    base = page.getViewport({ scale: 1 }),
    text = await page.getTextContent();
  const items: TextBox[] = text.items
    .filter((i): i is TextItem => "str" in i)
    .flatMap((item) => {
      const t = Util.transform(base.transform, item.transform);
      const height = Math.hypot(t[2], t[3]);
      if (Math.abs(t[1]) > Math.abs(t[0]) * 0.35) return [];
      const option = [...item.str.matchAll(/(?:^|\s)([A-E])\s*[.)](?=\s|$)/g)];
      const label = item.str.match(/^\s*(\d{1,3})[.)](?:\s|$)/);
      const box = { y: t[5] - height, height };
      return [
        ...(label
          ? [{ ...box, text: label[1] + ".", x: t[4], width: height * 1.35 }]
          : []),
        ...option.map((m) => ({
          ...box,
          text: m[1] + ")",
          x:
            t[4] +
            (item.width * (m.index! + m[0].indexOf(m[1]))) /
              Math.max(1, item.str.length),
          width: height,
        })),
      ];
    });
  const native = verifiedQuestionBoxes(
    items,
    base.width,
    base.height,
    pageNumber,
    "text",
  );
  if (native.length) {
    onProgress(1);
    return native;
  }
  const { data, scale } = await recognizePage(pdf, pageNumber, onProgress);
  const boxes: TextBox[] = [];
  for (const block of data.blocks || [])
    for (const paragraph of block.paragraphs)
      for (const line of paragraph.lines) {
        for (const word of line.words) {
          const match = word.text.match(/^\s*(\d{1,3})[.),]?\s*$/);
          const option = word.text.match(/^([A-E])\s*[.)]/i);
          if (
            (!match && !option) ||
            word.bbox.y1 - word.bbox.y0 > 3 * (word.bbox.x1 - word.bbox.x0)
          )
            continue;
          boxes.push({
            text: option ? option[1].toUpperCase() + ")" : word.text.trim(),
            x: word.bbox.x0 / scale,
            y: word.bbox.y0 / scale,
            width:
              (option
                ? Math.min(
                    word.bbox.x1 - word.bbox.x0,
                    (word.bbox.y1 - word.bbox.y0) * 1.35,
                  )
                : word.bbox.x1 - word.bbox.x0) / scale,
            height: (word.bbox.y1 - word.bbox.y0) / scale,
            confidence: word.confidence,
          });
        }
      }
  onProgress(1);
  return verifiedQuestionBoxes(
    boxes,
    base.width,
    base.height,
    pageNumber,
    "ocr",
  );
}
export async function questionImage(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  box: { x: number; y: number; width: number; height: number },
  marks: Mark[] = [],
) {
  const page = await pdf.getPage(pageNumber),
    scale = Math.min(2, 1200 / Math.max(1, box.width)),
    viewport = page.getViewport({ scale }),
    buffer = document.createElement("canvas");
  buffer.width = Math.ceil(viewport.width);
  buffer.height = Math.ceil(viewport.height);
  await page.render({
    canvas: buffer,
    canvasContext: buffer.getContext("2d")!,
    viewport,
  }).promise;
  await Promise.all(
    marks.filter((m) => m.image).map((m) => loadStamp(m.image!)),
  );
  const markContext = buffer.getContext("2d")!;
  markContext.save();
  markContext.scale(scale, scale);
  marks.forEach((m) => drawMark(markContext, m, false));
  markContext.restore();
  const crop = document.createElement("canvas");
  crop.width = Math.max(1, Math.ceil(box.width * scale));
  crop.height = Math.max(1, Math.ceil(box.height * scale));
  crop
    .getContext("2d")!
    .drawImage(
      buffer,
      box.x * scale,
      box.y * scale,
      box.width * scale,
      box.height * scale,
      0,
      0,
      crop.width,
      crop.height,
    );
  buffer.width = buffer.height = 1;
  return crop.toDataURL("image/png");
}
let digitSession: Promise<import("onnxruntime-web").InferenceSession> | null =
  null;
export async function recognizeDigit(canvas: HTMLCanvasElement) {
  const ort = await import("onnxruntime-web/wasm");
  ort.env.wasm.wasmPaths = {
    wasm: new URL(onnxWasmUrl, location.href).href,
    mjs: new URL("./runtime/ort-wasm-simd-threaded.mjs", location.href).href,
  };
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  if (!digitSession)
    digitSession = ort.InferenceSession.create(
      new URL("./models/mnist.onnx", location.href).href,
      { executionProviders: ["wasm"] },
    ).catch((e) => {
      digitSession = null;
      throw e;
    });
  const ctx = canvas.getContext("2d")!,
    pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let minX = canvas.width,
    minY = canvas.height,
    maxX = 0,
    maxY = 0;
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      if (pixels.data[(y * canvas.width + x) * 4] < 160) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  if (minX > maxX) throw new Error("Önce bir rakam çiz.");
  const normalized = document.createElement("canvas");
  normalized.width = normalized.height = 28;
  const n = normalized.getContext("2d")!;
  n.fillStyle = "white";
  n.fillRect(0, 0, 28, 28);
  const width = maxX - minX + 1,
    height = maxY - minY + 1,
    scale = 20 / Math.max(width, height);
  n.drawImage(
    canvas,
    minX,
    minY,
    width,
    height,
    (28 - width * scale) / 2,
    (28 - height * scale) / 2,
    width * scale,
    height * scale,
  );
  const data = n.getImageData(0, 0, 28, 28).data,
    input = new Float32Array(784);
  let cx = 0,
    cy = 0,
    mass = 0;
  for (let i = 0; i < 784; i++) {
    const value = (255 - data[i * 4]) / 255;
    input[i] = value;
    mass += value;
    cx += (i % 28) * value;
    cy += Math.floor(i / 28) * value;
  }
  const centered = new Float32Array(784),
    dx = Math.round(13.5 - cx / mass),
    dy = Math.round(13.5 - cy / mass);
  for (let y = 0; y < 28; y++)
    for (let x = 0; x < 28; x++) {
      const a = x - dx,
        b = y - dy;
      if (a >= 0 && a < 28 && b >= 0 && b < 28)
        centered[y * 28 + x] = input[b * 28 + a];
    }
  const session = await digitSession,
    output = await session.run({
      [session.inputNames[0]]: new ort.Tensor(
        "float32",
        centered,
        [1, 1, 28, 28],
      ),
    }),
    scores = Array.from(output[session.outputNames[0]].data as Float32Array),
    max = Math.max(...scores),
    probs = scores.map((s) => Math.exp(s - max)),
    sum = probs.reduce((a, b) => a + b, 0);
  return scores
    .map((_, digit) => ({ digit, confidence: probs[digit] / sum }))
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 3);
}
