import type {
  Exam,
  NoteCard,
  Mark,
  Point,
  Question,
  Study,
  Subject,
  Tool,
} from "./types";
export const emptyStudy = (): Study => ({
  mode: "free",
  subject: "mat",
  questions: [],
  active: null,
  autoQuestions: true,
  scanConfigured: true,
  exam: null,
  examHistory: [],
});
export function inferStudy(title: string): Study {
  const t = normalizeCommand(title.replace(/\.pdf$/i, "")),
    study = emptyStudy();
  if (/biyoloj|biyo/.test(t)) study.subject = "biyo";
  else if (/fizik/.test(t)) study.subject = "fizik";
  else if (/kimya/.test(t)) study.subject = "kimya";
  else if (/turkce|paragraf|dil bilgisi/.test(t)) study.subject = "turkce";
  if (!/atolye|deneme alani/.test(t)) {
    if (/deneme/.test(t)) {
      study.mode = "exam";
      study.exam = newExam(
        t.includes("ydt") ? "YDT" : t.includes("ayt") ? "AYT" : "TYT",
      );
    } else if (/soru bankasi|\bsb\b/.test(t)) study.mode = "bank";
  }
  return study;
}
export function mergeQuestionScan(
  existing: Question[],
  found: Question[],
  page: number,
) {
  const old = existing.filter((q) => q.page === page),
    manual = old.filter((q) => q.source === "manual");
  const near = (a: Question, b: Question) =>
    Math.abs(a.x - b.x) < Math.min(a.width, b.width) * 0.08 &&
    Math.abs(a.y - b.y) < Math.min(a.height, b.height) * 0.15;
  const merged = found
    .filter((q) => !manual.some((m) => near(q, m)))
    .map((q) => {
      const previous = old.find(
        (m) => m.source !== "manual" && m.number === q.number && near(q, m),
      );
      return previous
        ? {
            ...q,
            id: previous.id,
            answer: previous.answer,
            status: previous.status,
            seconds: previous.seconds,
          }
        : q;
    });
  return [
    ...existing.filter((q) => q.page !== page),
    ...manual,
    ...merged,
  ].sort(questionOrder);
}
export const subjects: { id: Subject; name: string }[] = [
  { id: "mat", name: "Matematik" },
  { id: "fizik", name: "Fizik" },
  { id: "kimya", name: "Kimya" },
  { id: "biyo", name: "Biyoloji" },
  { id: "turkce", name: "Türkçe" },
];
export const shapeNames: Partial<Record<Tool, string>> = {
  line: "Çizgi",
  rect: "Dikdörtgen",
  ellipse: "Elips",
  arrow: "Ok",
  doubleArrow: "Çift ok",
  triangle: "Üçgen",
  rightTriangle: "Dik üçgen",
  diamond: "Eşkenar dörtgen",
  trapezoid: "Yamuk",
  hexagon: "Altıgen",
  axes: "Eksen",
  angle: "Açı",
  spring: "Yay",
  resistor: "Direnç",
  lens: "Mercek",
  venn: "Venn",
};
export type Command =
  | { action: "preset"; type: "TYT" | "AYT" }
  | { action: "tool"; tool: Tool }
  | { action: "subject"; subject: Subject }
  | { action: "page"; number: number }
  | { action: "answer"; answer: string }
  | {
      action:
        | "undo"
        | "redo"
        | "next"
        | "previous"
        | "zoomIn"
        | "zoomOut"
        | "focus"
        | "night"
        | "save"
        | "formula"
        | "digit"
        | "note"
        | "bank"
        | "exam"
        | "free"
        | "scan"
        | "pause"
        | "resume"
        | "stopVoice"
        | "review"
        | "wrong"
        | "done"
        | "clip"
        | "select"
        | "close"
        | "graph"
        | "text"
        | "notebook"
        | "tools"
        | "questions"
        | "duplicate"
        | "remove"
        | "symbol";
    };
export function normalizeCommand(text: string) {
  return text
    .toLocaleLowerCase("tr")
    .replace(/[ıİ]/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[.,!?]/g, "")
    .replace(/^atolye\s+/, "")
    .trim()
    .replace(/\s+/g, " ");
}
export const commandNames = [
  "dönüştür",
  "oku",
  "kalem",
  "silgi",
  "fosfor",
  "çizgi",
  "ok",
  "çift ok",
  "daire",
  "üçgen",
  "dik üçgen",
  "kare",
  "eksen",
  "açı",
  "yay",
  "direnç",
  "mercek",
  "venn",
  "seç",
  "kes",
  "geri",
  "yinele",
  "ileri",
  "önceki",
  "yakın",
  "uzak",
  "odak",
  "gece",
  "kaydet",
  "formül",
  "rakam",
  "not",
  "kitap",
  "soru bankası",
  "deneme",
  "serbest",
  "tara",
  "dur",
  "devam",
  "sus",
  "tekrar",
  "yanlış",
  "tamam",
  "cevap a",
  "cevap b",
  "cevap c",
  "cevap d",
  "cevap e",
  "temel",
  "alan",
  "kapat",
  "cevap adana",
  "cevap bursa",
  "cevap ceyhan",
  "cevap denizli",
  "cevap edirne",
  "cevap bir",
  "cevap iki",
  "cevap üç",
  "cevap dört",
  "cevap beş",
  "grafik",
  "metin",
  "defter",
  "araç",
  "sorular",
  "kopya",
  "sil",
  "simge",
  "yamuk",
  "altıgen",
];
export function parseCommand(text: string): Command | null {
  const t = normalizeCommand(text),
    tool: Record<string, Tool> = {
      kalem: "pen",
      silgi: "eraser",
      fosfor: "highlighter",
      cizgi: "line",
      ok: "arrow",
      "cift ok": "doubleArrow",
      daire: "ellipse",
      elips: "ellipse",
      ucgen: "triangle",
      "dik ucgen": "rightTriangle",
      kare: "rect",
      dikdortgen: "rect",
      eksen: "axes",
      aci: "angle",
      yay: "spring",
      direnc: "resistor",
      mercek: "lens",
      venn: "venn",
      yamuk: "trapezoid",
      altigen: "hexagon",
      eskenar: "diamond",
      tasi: "hand",
      sec: "select",
      kes: "clip",
    };
  if (t === "donustur" || t === "oku")
    return { action: "tool", tool: "inkMath" };
  if (tool[t]) return { action: "tool", tool: tool[t] };
  if (t === "temel" || t === "tyt") return { action: "preset", type: "TYT" };
  if (t === "alan" || t === "ayt") return { action: "preset", type: "AYT" };
  if (t === "kapat") return { action: "close" };
  const extras: Record<string, Command["action"]> = {
    grafik: "graph",
    metin: "text",
    defter: "notebook",
    arac: "tools",
    sorular: "questions",
    kopya: "duplicate",
    sil: "remove",
    simge: "symbol",
  };
  if (extras[t]) return { action: extras[t] } as Command;
  const sub: Record<string, Subject> = {
    matematik: "mat",
    fizik: "fizik",
    kimya: "kimya",
    biyoloji: "biyo",
    turkce: "turkce",
  };
  if (sub[t]) return { action: "subject", subject: sub[t] };
  const actions: Record<string, Command["action"]> = {
    geri: "undo",
    "geri al": "undo",
    yinele: "redo",
    ileri: "next",
    sonraki: "next",
    onceki: "previous",
    yakin: "zoomIn",
    uzak: "zoomOut",
    odak: "focus",
    gece: "night",
    kaydet: "save",
    formul: "formula",
    rakam: "digit",
    not: "note",
    kitap: "bank",
    "soru bankasi": "bank",
    deneme: "exam",
    serbest: "free",
    tara: "scan",
    dur: "pause",
    devam: "resume",
    sus: "stopVoice",
    tekrar: "review",
    yanlis: "wrong",
    tamam: "done",
  };
  if (actions[t]) return { action: actions[t] } as Command;
  const answer =
    t.match(/^(?:cevap )?(a|b|c|d|e|be|ce|de)$/) ||
    t.match(
      /^cevap (bir|iki|uc|dort|bes|adana|bursa|ceyhan|denizli|edirne)$/,
    ) ||
    t.match(/^(a|be|ce|de|e) sikki$/);
  if (answer)
    return {
      action: "answer",
      answer: (
        {
          a: "A",
          b: "B",
          c: "C",
          d: "D",
          e: "E",
          be: "B",
          ce: "C",
          de: "D",
          adana: "A",
          bursa: "B",
          ceyhan: "C",
          denizli: "D",
          edirne: "E",
          bir: "A",
          iki: "B",
          uc: "C",
          dort: "D",
          bes: "E",
        } as Record<string, string>
      )[answer[1]],
    };
  const nums: Record<string, number> = {
    bir: 1,
    iki: 2,
    uc: 3,
    dort: 4,
    bes: 5,
    alti: 6,
    yedi: 7,
    sekiz: 8,
    dokuz: 9,
    on: 10,
    onbir: 11,
    "on bir": 11,
    "on iki": 12,
    "on uc": 13,
    "on dort": 14,
    "on bes": 15,
    yirmi: 20,
  };
  const p = t.match(/^sayfa (.+)$/);
  if (p) {
    const n = Number(p[1]) || nums[p[1]];
    if (n > 0 && n < 10000) return { action: "page", number: n };
  }
  return null;
}
export function newExam(
  type: Exam["type"],
  duration?: number,
  count?: number,
): Exam {
  const seconds =
    (duration ?? { TYT: 165, AYT: 180, YDT: 120, Özel: 180 }[type]) * 60;
  return {
    id: crypto.randomUUID(),
    name: `${type} denemesi`,
    type,
    count: count ?? (type === "TYT" ? 120 : 80),
    cursor: 1,
    duration: seconds,
    remaining: seconds,
    deadline: null,
    answers: {},
    key: "",
    finished: false,
    startedAt: Date.now(),
  };
}
export function remainingExam(exam: Exam, now = Date.now()) {
  return exam.deadline
    ? Math.max(0, Math.ceil((exam.deadline - now) / 1000))
    : exam.remaining;
}
export function examScore(exam: Exam) {
  let correct = 0,
    wrong = 0,
    blank = 0,
    ungraded = 0;
  const key = exam.key.toUpperCase().replace(/[^ABCDE-]/g, "");
  for (let n = 1; n <= exam.count; n++) {
    const answer = exam.answers[n];
    if (!answer) {
      blank++;
      continue;
    }
    if (!key[n - 1] || key[n - 1] === "-") {
      ungraded++;
      continue;
    }
    if (answer === key[n - 1]) correct++;
    else wrong++;
  }
  return { correct, wrong, blank, ungraded, net: correct - wrong / 4 };
}
export function questionOrder(a: Question, b: Question) {
  return a.page - b.page || a.number - b.number || a.y - b.y;
}
export type TextBox = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  confidence?: number;
};
export function detectQuestionBoxes(
  items: TextBox[],
  width: number,
  height: number,
  page: number,
  source: Question["source"],
): Question[] {
  const candidates = items
    .filter(
      (item) =>
        /^\s*\d{1,3}[.)]?\s*$/.test(item.text) &&
        item.y > height * 0.055 &&
        item.y < height * 0.95 &&
        item.x > width * 0.025 &&
        item.x < width * 0.73 &&
        (item.confidence ?? 100) > 30,
    )
    .map((item) => ({
      ...item,
      number: parseInt(item.text),
      col: item.x < width * 0.46 ? 0 : 1,
    }))
    .filter((item) => item.number > 0 && item.number <= 180);
  const selected: typeof candidates = [];
  for (const col of [0, 1]) {
    const pool = candidates.filter((c) => c.col === col);
    if (!pool.length) continue;
    // Question labels align at the left edge of each column. Inline table digits do not.
    const clusters = pool
      .map((anchor) => {
        const near = pool.filter(
            (c) => Math.abs(c.x - anchor.x) < width * 0.018,
          ),
          score = near.reduce(
            (s, c) =>
              s +
              (/[.)]$/.test(c.text.trim()) ? 3 : 1) *
                (0.5 + (c.confidence ?? 100) / 100),
            0,
          );
        return { anchor, near, score };
      })
      .sort((a, b) => b.score - a.score || a.anchor.x - b.anchor.x);
    const labels = clusters[0].near.sort((a, b) => a.y - b.y);
    for (const candidate of labels) {
      if (
        !selected.some(
          (s) => s.col === col && Math.abs(s.y - candidate.y) < height * 0.018,
        )
      )
        selected.push(candidate);
    }
  }
  return selected
    .sort((a, b) => a.col - b.col || a.y - b.y)
    .map((item, i, all) => {
      const next = all.find((n, j) => j > i && n.col === item.col),
        left = Math.max(0, item.x - width * 0.012),
        right =
          item.col === 0 && selected.some((s) => s.col === 1)
            ? width * 0.495
            : width * 0.965;
      return {
        id: crypto.randomUUID(),
        page,
        number: item.number,
        x: left,
        y: Math.max(0, item.y - height * 0.006),
        width: Math.max(width * 0.25, right - left),
        height: Math.max(
          height * 0.055,
          (next ? next.y - height * 0.014 : height * 0.955) - item.y,
        ),
        source,
      };
    });
}
// A numbered entry becomes a question only when its column has an ordered answer group.
export function verifiedQuestionBoxes(
  items: TextBox[],
  width: number,
  height: number,
  page: number,
  source: Question["source"],
): Question[] {
  const found: Question[] = [];
  const labels = items.filter(
    (i) =>
      /^\d{1,3}[.),]?$/.test(i.text) &&
      (i.confidence ?? 100) >= 32 &&
      i.y > height * 0.045 &&
      i.y < height * 0.95,
  );
  const options = items.filter(
    (i) => /^[A-E][.)]$/.test(i.text) && (i.confidence ?? 100) >= 35,
  );
  const starts = options.filter((o) => o.text[0] === "A" || o.text[0] === "B");
  for (const a of starts.sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (found.some((q) => q.options?.some((o) => o.x === a.x && o.y === a.y)))
      continue;

    const side = a.x < width * 0.5 ? 0 : 1;
    const right =
      side === 0 && options.some((o) => o.x > width * 0.52 && o.text[0] === "A")
        ? width * 0.5
        : width * 0.975;
    const left = side === 0 ? width * 0.025 : width * 0.48;
    const precedingA = options
      .filter(
        (o) =>
          o.text[0] === "A" &&
          o.x >= left &&
          o.x < right &&
          o.y < a.y - height * 0.025,
      )
      .sort((a, b) => b.y - a.y)[0];
    const nextA = options
      .filter(
        (o) =>
          o.text[0] === "A" &&
          o.x >= left &&
          o.x < right &&
          o.y > a.y + height * 0.024,
      )
      .sort((a, b) => a.y - b.y)[0];
    const lineTolerance = Math.max(a.height * 0.75, height * 0.003);
    if (
      a.text[0] === "B" &&
      options.some(
        (o) =>
          o.text[0] === "A" &&
          o.x >= left &&
          o.x < right &&
          Math.abs(o.y - a.y) < height * 0.034,
      )
    )
      continue;
    const bank = options.filter(
      (o) =>
        o.x >= left &&
        o.x < right &&
        o.y >= a.y - lineTolerance &&
        o.y <
          Math.min(
            a.y + height * 0.22,
            nextA ? nextA.y - lineTolerance : height,
          ),
    );
    const ordered = bank.sort((p, q) =>
      Math.abs(p.y - q.y) <= lineTolerance ? p.x - q.x : p.y - q.y,
    );
    const slate = [a];
    let cursor = ordered.indexOf(a) + 1;
    for (const letter of a.text[0] === "A" ? "BCDE" : "CDE") {
      const index = ordered.findIndex(
        (o, i) => i >= cursor && o.text[0] === letter,
      );
      if (index >= 0) {
        slate.push(ordered[index]);
        cursor = index + 1;
      }
    }
    if (
      slate.length < (a.text[0] === "A" ? 4 : 3) ||
      (a.text[0] === "B" &&
        Math.max(...slate.map((o) => o.y)) - a.y > height * 0.075)
    )
      continue;
    const previousBottom = found
      .filter((q) => q.x >= left - width * 0.015 && q.x < right)
      .at(-1);
    const lower = previousBottom
      ? previousBottom.y + previousBottom.height - height * 0.009
      : Math.max(height * 0.04, precedingA?.y || 0);
    const pool = labels.filter(
      (l) =>
        (/[.)]$/.test(l.text) ||
          found.some(
            (q) =>
              Math.abs(q.x + width * 0.009 - l.x) < width * 0.012 &&
              Math.abs(q.number - parseInt(l.text)) <= 2,
          )) &&
        l.x >= left &&
        l.x <
          Math.min(a.x + a.height * 0.35, side ? width * 0.64 : width * 0.23) &&
        l.y >= lower &&
        l.y < a.y - a.height * 0.55 &&
        l.height >= a.height * 0.64,
    );
    if (!pool.length) continue;
    const margin = Math.min(...pool.map((l) => l.x));
    const anchor = pool
      .filter((l) => l.x <= margin + width * 0.016)
      .sort((p, q) => q.y - p.y)[0];
    const number = parseInt(anchor.text);
    if (number < 1 || number > 180 || found.some((q) => q.number === number))
      continue;
    const x = Math.max(0, anchor.x - width * 0.009),
      y = Math.max(0, anchor.y - height * 0.005);
    const last = Math.max(...slate.map((o) => o.y + o.height));
    found.push({
      id: crypto.randomUUID(),
      page,
      number,
      source,
      x,
      y,
      width: right - x,
      height: Math.min(
        height - y,
        last - y + Math.max(a.height, height * 0.009),
      ),
      options: slate.map((o) => ({
        letter: o.text[0],
        x: o.x,
        y: o.y,
        width: o.width,
        height: o.height,
      })),
    });
  }
  return found.sort(questionOrder);
}
export function smartShape(
  mark: Mark,
): { mark: Mark; name: string; confidence: number } | null {
  if (mark.tool !== "pen" || mark.points.length < 8) return null;
  const pts = mark.points,
    xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]),
    x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  const first = pts[0],
    last = pts.at(-1)!,
    diagonal = Math.hypot(w, h),
    length = pts
      .slice(1)
      .reduce(
        (v, p, i) => v + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]),
        0,
      );
  if (diagonal < 18) return null;
  const endDistance = Math.hypot(last[0] - first[0], last[1] - first[1]);
  if (endDistance / length > 0.97)
    return {
      mark: {
        ...mark,
        tool: "line",
        points: [first, last],
        originalPoints: pts,
      },
      name: "Çizgi",
      confidence: 0.97,
    };
  if (endDistance > diagonal * 0.23 || w < 12 || h < 12) return null;
  const radial = pts.map((p) =>
      Math.hypot((p[0] - x - w / 2) / (w / 2), (p[1] - y - h / 2) / (h / 2)),
    ),
    avg = radial.reduce((a, b) => a + b, 0) / radial.length,
    sd = Math.sqrt(
      radial.reduce((a, b) => a + (b - avg) ** 2, 0) / radial.length,
    );
  if (sd < 0.13 && avg > 0.8 && avg < 1.15)
    return {
      mark: {
        ...mark,
        tool: "ellipse",
        points: [
          [x, y, 0.5],
          [x + w, y + h, 0.5],
        ],
        originalPoints: pts,
      },
      name: "Elips",
      confidence: 0.92,
    };
  const edges =
    pts.filter(
      (p) =>
        Math.min(
          Math.abs(p[0] - x),
          Math.abs(p[0] - x - w),
          Math.abs(p[1] - y),
          Math.abs(p[1] - y - h),
        ) <
        Math.min(w, h) * 0.09,
    ).length / pts.length;
  if (edges > 0.88)
    return {
      mark: {
        ...mark,
        tool: "rect",
        points: [
          [x, y, 0.5],
          [x + w, y + h, 0.5],
        ],
        originalPoints: pts,
      },
      name: "Dikdörtgen",
      confidence: edges,
    };
  return null;
}

export function scheduleReview(
  card: NoteCard,
  grade: 2 | 3 | 5,
  now = Date.now(),
) {
  const difficulty = 5 - grade;
  const ease = Math.max(
    1.3,
    (card.ease ?? 2.5) + 0.1 - difficulty * (0.08 + difficulty * 0.02),
  );
  const reviews = grade < 3 ? 0 : card.reviews + 1;
  const intervalDays =
    reviews < 2
      ? 1
      : reviews === 2
        ? 6
        : Math.max(
            1,
            Math.round((card.intervalDays ?? 6) * (card.ease ?? 2.5)),
          );
  return { ease, reviews, intervalDays, dueAt: now + intervalDays * 86400000 };
}
export function examSections(exam: Exam) {
  const sections =
    exam.type === "TYT"
      ? ([
          ["Türkçe", 40],
          ["Sosyal", 20],
          ["Matematik", 40],
          ["Fen", 20],
        ] as const)
      : exam.type === "AYT"
        ? ([
            ["Matematik", 40],
            ["Fizik", 14],
            ["Kimya", 13],
            ["Biyoloji", 13],
          ] as const)
        : [];
  let start = 0;
  return sections.flatMap(([name, length]) => {
    const offset = start;
    start += length;
    const count = Math.min(length, exam.count - offset);
    if (count <= 0) return [];
    const answers: Exam["answers"] = {};
    for (let i = 1; i <= count; i++) answers[i] = exam.answers[offset + i];
    return [
      {
        name,
        ...examScore({
          ...exam,
          count,
          answers,
          key: exam.key
            .toUpperCase()
            .replace(/[^ABCDE-]/g, "")
            .slice(offset, offset + count),
        }),
      },
    ];
  });
}
