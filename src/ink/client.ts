import { preprocessStrokes } from "./preprocessing";
import { decodeToTokenArray, type Vocab } from "./tokenizer";
import wasmUrl from "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
import type { Mark } from "../types";
import { bounds, drawMark } from "../drawing";
import type { Reading } from "../mathAssist";
export type InkResult = {
  candidates: string[];
  readings: Reading[];
  totalMs: number;
};
let worker: Worker | null = null;
let pending: {
  resolve: (v: any) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
} | null = null;
let vocabulary: Vocab | null = null;
let ready = false;
let epoch = 0;
let idle: ReturnType<typeof setTimeout> | undefined;
export function cancelInkRecognition() {
  epoch++;
  clearTimeout(idle);
  worker?.terminate();
  worker = null;
  ready = false;
  if (pending) {
    clearTimeout(pending.timer);
    pending.reject(new Error("Tanıma iptal edildi"));
    pending = null;
  }
}
export function interruptInkRecognition() {
  if (pending || !ready) cancelInkRecognition();
}
function request(message: object, transfer: Transferable[] = []): Promise<any> {
  if (pending) throw new Error("Bir tanıma işlemi zaten çalışıyor.");
  if (!worker) throw new Error("Tanıma iptal edildi");
  return new Promise((resolve, reject) => {
    pending = {
      resolve,
      reject,
      timer: setTimeout(() => cancelInkRecognition(), 90000),
    };
    worker!.postMessage(message, transfer);
  });
}
export async function recognizeInk(
  marks: Mark[],
  beamWidth = 5,
): Promise<InkResult> {
  clearTimeout(idle);
  const currentEpoch = epoch;
  if (!marks.length)
    throw new Error("Alan içinde kalemle yazılmış bir ifade bulunamadı.");
  const processed = preprocessStrokes(
    marks.map((m) => ({
      points: m.points.map((p) => ({ x: p[0], y: p[1] })),
      lineWidth: m.size,
    })),
  );
  if (!worker) {
    worker = new Worker(new URL("./engine.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (e) => {
      const job = pending;
      if (!job) return;
      clearTimeout(job.timer);
      pending = null;
      if (e.data.type.endsWith("error")) job.reject(new Error(e.data.error));
      else job.resolve(e.data);
    };
    worker.onerror = (e) => {
      const job = pending;
      pending = null;
      if (job) {
        clearTimeout(job.timer);
        job.reject(new Error(e.message || "Matematik modeli açılamadı"));
      }
      worker?.terminate();
      worker = null;
      ready = false;
    };
  }
  try {
    if (!ready) {
      const base = new URL("./models/comer/", location.href);
      vocabulary = await fetch(new URL("vocab.json", base)).then((r) =>
        r.json(),
      );
      if (currentEpoch !== epoch) throw new Error("Tanıma iptal edildi");
      await request({
        type: "init",
        encoderUrl: new URL("encoder_int8.onnx", base).href,
        decoderUrl: new URL("decoder_int8.onnx", base).href,
        executionProvider: "wasm",
        wasm: new URL(wasmUrl, location.href).href,
        mjs: new URL("./runtime/ort-wasm-simd-threaded.mjs", location.href)
          .href,
      });
      if (currentEpoch !== epoch) throw new Error("Tanıma iptal edildi");
      ready = true;
    }
    const result = await request(
      {
        type: "recognize",
        id: 1,
        ...processed,
        vocabSize: vocabulary!.vocab_size,
        sos: vocabulary!.special_tokens.sos,
        eos: vocabulary!.special_tokens.eos,
        beamWidth,
        maxSteps: 96,
        mode: "expression",
      },
      [processed.tensor.buffer, processed.mask.buffer],
    );
    const readings: Reading[] = result.candidates
      .map((c: { ids: number[]; logProb: number; complete?: boolean }) => ({
        text: decodeToTokenArray(c.ids, vocabulary!).join(" ").trim(),
        score: c.logProb / Math.max(1, c.ids.length + 1),
        complete: !!c.complete,
      }))
      .filter((c: Reading) => c.text);
    const candidates = [...new Set(readings.map((c) => c.text))];
    if (!candidates.length)
      throw new Error(
        "İfade okunamadı. Daha büyük ve aralıklı yazıp tekrar dene.",
      );
    return { candidates, readings, totalMs: result.totalMs };
  } finally {
    if (currentEpoch === epoch) idle = setTimeout(cancelInkRecognition, 120000);
  }
}
export function inkBounds(marks: Mark[]) {
  const boxes = marks.map(bounds),
    x = Math.min(...boxes.map((b) => b.x)),
    y = Math.min(...boxes.map((b) => b.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
    height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
  };
}
export function inkCanvas(marks: Mark[], originalColor = false) {
  const b = inkBounds(marks),
    scale = Math.min(3, 1400 / Math.max(b.width, b.height, 1)),
    c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil((b.width + 24) * scale));
  c.height = Math.max(1, Math.ceil((b.height + 24) * scale));
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.scale(scale, scale);
  ctx.translate(12 - b.x, 12 - b.y);
  for (const m of marks)
    drawMark(ctx, {
      ...m,
      color: originalColor ? m.color : "#202020",
      opacity: 1,
      size: Math.max(m.size, 1.5),
    });
  return c;
}
export function inkPreview(marks: Mark[]) {
  return inkCanvas(marks, true).toDataURL("image/png");
}
