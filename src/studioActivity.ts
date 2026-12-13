import type { Learning } from "./learning";
import type { Meta, NoteCard } from "./types";

export function progress(
  data: Learning,
  cards: NoteCard[],
  library: Meta[],
  done: number,
  now: number,
) {
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const start = +midnight;
  const focus = data.sessions.reduce(
    (total, s) =>
      total +
      (s.kind === "study"
        ? Math.min(s.seconds, Math.max(0, (s.at - start) / 1000))
        : 0),
    0,
  );
  const pages = library.reduce(
    (total, f) => total + (f.completedPages || 0),
    0,
  );
  const notes = cards.filter(
    (c) =>
      c.createdAt >= start &&
      c.body.trim() &&
      !/^\s*(- )?\[[ xX]\]/.test(c.body),
  ).length;
  const minutes = Math.floor(focus / 60);
  const xp =
    pages * 2 +
    done * 5 +
    Math.floor(
      data.sessions.reduce(
        (n, s) => (s.kind === "study" ? n + s.seconds : n),
        0,
      ) / 60,
    ) +
    cards.filter((c) => c.body.trim() && !/^\s*(- )?\[[ xX]\]/.test(c.body))
      .length *
      3;
  return { pages, notes, minutes, xp, level: 1 + Math.floor(xp / 100) };
}
export function updateMetrics(
  doc: Document,
  data: Learning,
  cards: NoteCard[],
  library: Meta[],
  done: number,
  now: number,
) {
  const stats = progress(data, cards, library, done, now);
  const badge =
    doc.getElementById("goal-summary") ||
    doc.getElementById("home-todo-badge") ||
    doc.getElementById("session-badge");
  if (badge) {
    let score = doc.getElementById("study-xp");
    if (!score) {
      score = doc.createElement("span");
      score.id = "study-xp";
      score.className = "font-mono text-mono-sm text-dark-primary";
      badge.after(score);
    }
    score.hidden = localStorage.getItem("studio-score") === "off";
    score.textContent = " · Seviye " + stats.level + " · " + stats.xp + " XP";
    score.title =
      "Tamamlanan sayfa +2, görev +5, not +3, çalışma dakikası +1. Molalar sayılmaz. Öğrenme puanı değildir.";
  }
  const list = doc.querySelectorAll<HTMLElement>("[data-progress]");
  list.forEach((node, index) => {
    const n = [stats.pages, stats.notes, stats.minutes][index];
    const target = [50, 3, 25][index];
    node.textContent = n + " / " + target + " " + ["sayfa", "not", "dk"][index];
    const bar = node.nextElementSibling
      ?.firstElementChild as HTMLElement | null;
    if (bar) bar.style.width = Math.min(100, (n * 100) / target) + "%";
  });
  const session = doc.getElementById("session-badge");
  if (session) session.textContent = "Bugün · " + stats.minutes + " dk odak";
  const last = data.exams.filter((e) => e.keyed > 0).at(-1);
  for (const [id, value] of Object.entries({
    "stat-dogru": last?.correct,
    "stat-yanlis": last?.wrong,
    "stat-net": last?.net,
  })) {
    const el = doc.getElementById(id);
    if (el) {
      el.textContent = value === undefined ? "—" : String(value);
      el.title = last?.name || "Puanlanmış deneme yok";
    }
  }
}
export function ambient(doc: Document) {
  let context: AudioContext | undefined;
  function stop() {
    if (context) void context.close();
    context = undefined;
  }
  doc.defaultView?.addEventListener("pagehide", stop, { once: true });
  const options = doc.querySelectorAll<HTMLButtonElement>(".sound-opt");
  options.forEach((button, index) => {
    button.setAttribute("aria-pressed", String(index === 0));
    button.onclick = () => {
      stop();
      options.forEach((b) =>
        b.setAttribute("aria-pressed", String(b === button)),
      );
      if (!index) return;
      const ctx = (context = new AudioContext());
      const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
      const samples = buf.getChannelData(0);
      let previous = 0;
      for (let i = 0; i < samples.length; i++) {
        previous = 0.97 * previous + 0.03 * (2 * Math.random() - 1);
        samples[i] =
          index === 1
            ? 0.035 * (Math.random() - 0.5) + previous * 0.16
            : previous * 0.12;
      }
      const source = ctx.createBufferSource();
      source.buffer = buf;
      source.loop = true;
      source.connect(ctx.destination);
      source.start();
    };
  });
}
export function bindSheet(
  doc: Document,
  key: string,
  color: () => string,
  notify: (message: string) => void,
) {
  const editor = doc.querySelector<HTMLTextAreaElement>("#clean-note-editor")!;
  const button = doc.getElementById("clean-draw-toggle")!;
  const canvas = doc.querySelector<HTMLCanvasElement>("#clean-drawing-canvas")!;
  const box = doc.getElementById("clean-sheet-box")!;
  box.insertBefore(canvas, doc.getElementById("clean-sheet-items"));
  canvas.style.cssText =
    "position:relative;display:block;width:100%;height:180px;background:#122018;touch-action:none;border-radius:8px;pointer-events:auto";
  canvas.width = 900;
  canvas.height = 400;
  const ctx = canvas.getContext("2d")!;
  type Stroke = { color: string; points: number[][] };
  let strokes: Stroke[] = [];
  try {
    strokes = JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    notify("Çizim yüklenemedi.");
    return;
  }
  canvas.hidden = !strokes.length;
  const undo = doc.createElement("button");
  undo.textContent = "Çizimi geri al";
  undo.className = button.className;
  button.after(undo);
  let active: Stroke | undefined;
  function line(stroke: Stroke, i: number) {
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    const [x, y] = stroke.points[i - 1] || stroke.points[i],
      [a, b] = stroke.points[i];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(a + 0.01, b);
    ctx.stroke();
  }
  function paint() {
    ctx.clearRect(0, 0, 900, 400);
    for (const s of strokes) s.points.forEach((_, i) => line(s, i));
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(strokes));
    } catch {
      notify("Çizim kaydedilemedi. Yerel depolama dolu.");
    }
  }
  function refresh() {
    button.textContent = canvas.hidden
      ? "Kalemle Çiz: Kapalı"
      : "Kalemle Çiz: Açık";
    undo.hidden = canvas.hidden;
    button.setAttribute("aria-pressed", String(!canvas.hidden));
  }
  button.onclick = () => {
    canvas.hidden = !canvas.hidden;
    refresh();
  };
  undo.onclick = () => {
    strokes.pop();
    save();
    paint();
  };
  function add(e: PointerEvent) {
    if (!active) return;
    const r = canvas.getBoundingClientRect();
    active.points.push([
      Math.round(((e.clientX - r.x) * 900) / r.width),
      Math.round(((e.clientY - r.y) * 400) / r.height),
    ]);
    line(active, active.points.length - 1);
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    active = { color: color(), points: [] };
    strokes.push(active);
    add(e);
  };
  canvas.onpointermove = (e) => {
    if (e.isPrimary) add(e);
  };
  canvas.onlostpointercapture = () => {
    active = undefined;
    save();
  };
  paint();
  refresh();
  const booklet = doc.getElementById("fasikul-toggle-btn")!;
  booklet.onclick = () => {
    const on = booklet.getAttribute("aria-pressed") !== "true";
    booklet.setAttribute("aria-pressed", String(on));
    const preview = doc.getElementById("formula-preview")!;
    preview.style.cssText = on
      ? "display:block;column-count:2;white-space:pre-wrap;overflow-wrap:anywhere"
      : "display:none";
    preview.textContent = editor.value;
  };
  const previewNote = () => {
    doc.getElementById("formula-preview")!.textContent = editor.value;
  };
  editor.addEventListener("input", previewNote);
  return () => {
    editor.removeEventListener("input", previewNote);
    undo.remove();
    if (active) save();
  };
}

export function voiceCapture(
  doc: Document,
  receive: (text: string) => void,
  notify: (message: string) => void,
) {
  const button = doc.querySelector<HTMLButtonElement>("#voice-note-btn")!;
  const abort = new AbortController();
  let active: MediaRecorder | undefined;
  let stream: MediaStream | undefined;
  let timer: number | undefined;
  const stop = () => {
    window.clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
  };
  doc.defaultView?.addEventListener(
    "pagehide",
    () => {
      abort.abort();
      stop();
    },
    { once: true },
  );
  button.onclick = async () => {
    if (active?.state === "recording") {
      active.stop();
      return;
    }
    button.disabled = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (abort.signal.aborted) {
        stop();
        return;
      }
      const recorder = (active = new MediaRecorder(stream));
      const pieces: Blob[] = [];
      recorder.ondataavailable = (e) => pieces.push(e.data);
      recorder.onstop = async () => {
        stop();
        if (abort.signal.aborted) return;
        button.disabled = true;
        button.textContent = "Yazıya çevriliyor…";
        try {
          const { transcribeAudio } = await import("./transcribe");
          const text = await transcribeAudio(
            new File(pieces, "ses.webm", { type: recorder.mimeType }),
            abort.signal,
            (status) => (button.textContent = status),
          );
          if (!abort.signal.aborted) {
            if (text) receive(text);
            else notify("Konuşma algılanamadı.");
          }
        } catch (e) {
          if (!abort.signal.aborted) notify((e as Error).message);
        } finally {
          button.disabled = false;
          button.textContent = "Sesli not";
        }
      };
      recorder.start();
      timer = window.setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 300000);
      button.textContent = "Kaydı durdur";
    } catch {
      stop();
      notify("Sesli not için mikrofon açılamadı.");
    } finally {
      button.disabled = false;
    }
  };
}
