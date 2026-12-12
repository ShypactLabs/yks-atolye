import { Model } from "vosk-browser";

export async function transcribeAudio(
  file: File,
  signal: AbortSignal,
  progress: (value: string) => void,
) {
  const sampleRate = 16000;
  if (file.size > 50 * 1024 * 1024)
    throw new Error("Ses dosyası 50 MB’ı geçiyor.");
  progress("Ses açılıyor");
  const context = new OfflineAudioContext(1, 1, sampleRate);
  const buffer = await context
    .decodeAudioData(await file.arrayBuffer())
    .catch(() => {
      throw new Error("Ses açılamadı. WAV, MP3, M4A veya OGG dosyası seç.");
    });
  signal.throwIfAborted();
  if (buffer.duration > 600)
    throw new Error("En fazla 10 dakikalık bir kayıt seç.");
  progress("Türkçe model açılıyor");
  const model = new Model(
    new URL("./models/vosk-tr.tar.gz", location.href).href,
    -2,
  );
  let succeed: (() => void) | undefined,
    fail: ((error: Error) => void) | undefined;
  const wait = (message: string) =>
    new Promise<void>((resolve, reject) => {
      const clean = () => {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        succeed = fail = undefined;
      };
      const timer = setTimeout(() => fail?.(new Error(message)), 60000);
      const cancel = () =>
        fail?.(new DOMException("İptal edildi", "AbortError"));
      succeed = () => {
        clean();
        resolve();
      };
      fail = (error) => {
        clean();
        reject(error);
      };
      signal.addEventListener("abort", cancel, { once: true });
      if (signal.aborted) cancel();
    });
  try {
    model.on("error", () => fail?.(new Error("Türkçe ses modeli açılamadı.")));
    model.on("load", (event) => {
      if ("result" in event && event.result) succeed?.();
      else fail?.(new Error("Türkçe ses modeli açılamadı."));
    });
    await wait("Türkçe model zamanında açılamadı.");
    const recognizer = new model.KaldiRecognizer(sampleRate);
    recognizer.addEventListener("ready", () => succeed?.());
    recognizer.on("error", () => fail?.(new Error("Türkçe ses tanıma durdu.")));
    const paragraphs: string[] = [];
    recognizer.on("result", (event) => {
      if (
        "result" in event &&
        "text" in event.result &&
        event.result.text.trim()
      )
        paragraphs.push(event.result.text.trim());
      succeed?.();
    });
    recognizer.on("partialresult", () => succeed?.());
    await wait("Ses tanıyıcı hazırlanamadı.");
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
      buffer.getChannelData(i),
    );
    const chunkSize = sampleRate * 2;
    for (let start = 0; start < buffer.length; start += chunkSize) {
      signal.throwIfAborted();
      const samples = new Float32Array(
        Math.min(chunkSize, buffer.length - start),
      );
      for (const channel of channels)
        for (let i = 0; i < samples.length; i++)
          samples[i] += channel[start + i] / channels.length;
      progress(
        `Yazıya çevriliyor · %${Math.floor((start / buffer.length) * 100)}`,
      );
      const finished = wait("Ses işlenirken zaman sınırı doldu.");
      recognizer.acceptWaveformFloat(samples, sampleRate);
      await finished;
    }
    const finished = wait("Son ses bölümü tamamlanamadı.");
    recognizer.retrieveFinalResult();
    await finished;
    return paragraphs.join("\n\n");
  } finally {
    model.terminate();
  }
}
