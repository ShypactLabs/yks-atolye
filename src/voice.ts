import { Model, type KaldiRecognizer } from "vosk-browser";
import { voiceGrammar, type VoiceSettings } from "./voiceCommands";
export type VoiceSignal = { level: number; peak: number; clipped: boolean };
export class VoiceControl {
  private model: Model | null = null;
  private recognizer: KaldiRecognizer | null = null;
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private processor: AudioWorkletNode | null = null;
  private cancelLoad: (() => void) | null = null;
  private cancelled = false;
  async start(
    onText: (text: string, confidence: number) => void,
    onStatus: (status: string) => void,
    settings: VoiceSettings,
    onSignal: (signal: VoiceSignal) => void = () => {},
    onPartial: (text: string) => void = () => {},
  ) {
    this.cancelled = false;
    onStatus("Mikrofon açılıyor");
    const acquire = (id: string) =>
      navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          ...(id ? { deviceId: { exact: id } } : {}),
        },
        video: false,
      });
    try {
      this.stream = await acquire(settings.deviceId);
    } catch (e) {
      if (
        !this.cancelled &&
        settings.deviceId &&
        e instanceof DOMException &&
        ["NotFoundError", "OverconstrainedError"].includes(e.name)
      )
        this.stream = await acquire("");
      else throw e;
    }
    this.stream.getAudioTracks()[0]?.addEventListener(
      "ended",
      () => {
        if (!this.cancelled) {
          this.stop();
          onStatus("Mikrofon bağlantısı kesildi");
        }
      },
      { once: true },
    );
    if (this.cancelled) {
      this.stop();
      return;
    }
    onStatus("Türkçe model açılıyor");
    const model = new Model(
      new URL("./models/vosk-tr.tar.gz", location.href).href,
      -2,
    );
    this.model = model;
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(
        () =>
          reject(
            new Error(
              "Türkçe model zamanında açılamadı. Dinlemeyi kapatıp tekrar deneyebilirsin.",
            ),
          ),
        50000,
      );
      this.cancelLoad = () => {
        clearTimeout(timeout);
        reject(new Error("Dinleme iptal edildi"));
      };
      model.on("load", (message) => {
        clearTimeout(timeout);
        this.cancelLoad = null;
        if ("result" in message && message.result) resolve();
        else reject(new Error("Türkçe model yüklenemedi"));
      });
      model.on("error", (message) => {
        clearTimeout(timeout);
        reject(
          new Error(
            "error" in message ? String(message.error) : "Ses modeli hatası",
          ),
        );
      });
    });
    if (this.cancelled) {
      this.stop();
      return;
    }
    this.context = new AudioContext({ sampleRate: 16000 });
    this.recognizer = new this.model.KaldiRecognizer(
      this.context.sampleRate,
      settings.commandsOnly ? voiceGrammar(settings) : undefined,
    );
    this.recognizer.setWords(true);
    this.recognizer.on("partialresult", (message) => {
      const result = (message as unknown as { result: { partial?: string } })
        .result;
      onPartial(result?.partial || "");
    });
    this.recognizer.on("result", (message) => {
      if (
        "result" in message &&
        "text" in message.result &&
        typeof message.result.text === "string" &&
        message.result.text.trim()
      ) {
        const result = message.result as unknown as {
          text: string;
          result?: { conf: number }[];
        };
        const words = result.result || [];
        const confidence = words.length
          ? words.reduce((n, w) => n + w.conf, 0) / words.length
          : 1;
        onText(result.text.trim(), confidence);
      }
    });
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Ses tanıyıcı hazırlanamadı")),
        12000,
      );
      this.recognizer!.addEventListener("ready", () => {
        clearTimeout(timeout);
        resolve();
      });
      this.recognizer!.on("error", (m) => {
        clearTimeout(timeout);
        reject(new Error("error" in m ? m.error : "Ses tanıma hatası"));
      });
    });
    if (this.cancelled) {
      this.stop();
      return;
    }
    const source = this.context.createMediaStreamSource(this.stream);
    await this.context.audioWorklet.addModule(
      new URL("./runtime/pcm-worklet.js", location.href).href,
    );
    this.processor = new AudioWorkletNode(this.context, "atolye-pcm");
    let meterTime = 0;
    this.processor.port.onmessage = (e) => {
      try {
        const samples = e.data.samples as Float32Array;
        if (performance.now() - meterTime > 100) {
          let sum = 0,
            peak = 0;
          for (const s of samples) {
            sum += s * s;
            peak = Math.max(peak, Math.abs(s));
          }
          onSignal({
            level: Math.sqrt(sum / samples.length),
            peak,
            clipped: peak > 0.98,
          });
          meterTime = performance.now();
        }
        this.recognizer?.acceptWaveformFloat(e.data.samples, e.data.sampleRate);
      } catch {}
    };
    const mute = this.context.createGain();
    mute.gain.value = 0;
    const highpass = this.context.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 80;
    const lowpass = this.context.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 7500;
    const gain = this.context.createGain();
    gain.gain.value = settings.gain;
    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(this.processor);
    this.processor.connect(mute);
    mute.connect(this.context.destination);
    await this.context.resume();
    onStatus("Dinliyor");
  }
  stop() {
    this.cancelled = true;
    this.cancelLoad?.();
    this.cancelLoad = null;
    if (this.processor) {
      this.processor.port.onmessage = null;
      this.processor.port.close();
      this.processor.disconnect();
      this.processor = null;
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.recognizer?.remove();
    this.recognizer = null;
    this.model?.terminate();
    this.model = null;
    this.context?.close().catch(() => {});
    this.context = null;
  }
}
