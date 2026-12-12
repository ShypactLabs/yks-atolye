export const stages = [
  "Başlanmadı",
  "Öğreniliyor",
  "Uygulanıyor",
  "Pekiştiriliyor",
  "Öğrenildi",
  "Kalıcılık doğrulandı",
] as const;
export const evidenceKinds = [
  "İlk bağımsız çözüm",
  "Çözüm sonrası tekrar",
  "Yeni bağımsız soru",
  "Aralıklı tekrar",
] as const;
export const errorReasons = [
  "Kavram eksiği",
  "İşlem hatası",
  "Dikkat",
  "Soru yorumlama",
  "Süre",
  "Öğrenilmemiş konu",
] as const;
export type SourceRef = {
  docId?: string;
  name: string;
  page?: number;
  test?: string;
  question?: number;
};
export type Evidence = {
  id: string;
  at: number;
  kind: number;
  correct: number;
  total: number;
  reason?: string;
  source?: SourceRef;
};
export type Topic = {
  id: string;
  exam: "TYT" | "AYT" | "YDT";
  subject: string;
  unit: string;
  name: string;
  stage: number;
  source?: SourceRef;
  evidence: Evidence[];
};
export type Task = {
  id: string;
  date: string;
  topicId: string;
  minutes: number;
  done: boolean;
};
export type Session = {
  at: number;
  taskId: string;
  kind: "study" | "break";
  seconds: number;
};
export type ExamSummary = {
  id: string;
  name: string;
  type: string;
  at: number;
  correct: number;
  wrong: number;
  blank: number;
  ungraded: number;
  net: number;
  keyed: number;
};
export type Learning = {
  version: 1;
  target: string;
  firstMock: string;
  coachUrl: string;
  topics: Topic[];
  tasks: Task[];
  rests: string[];
  sessions: Session[];
  exams: ExamSummary[];
};
export const emptyLearning = (): Learning => ({
  version: 1,
  target: "",
  firstMock: "",
  coachUrl: "",
  topics: [],
  tasks: [],
  rests: [],
  sessions: [],
  exams: [],
});
export function dayKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function addDays(day: string, days: number) {
  const date = new Date(day + "T12:00:00");
  date.setDate(date.getDate() + days);
  return dayKey(date);
}
export function nextSlot(l: Learning, date: string) {
  for (let n = 1; n <= 60; n++) {
    const day = addDays(date, n);
    if (
      !l.rests.includes(day) &&
      l.tasks.filter((t) => t.date === day).length < 2
    )
      return day;
  }
  return null;
}
export function maySetStage(topic: Topic, stage: number) {
  if (stage < 4) return true;
  const independent = topic.evidence.filter(
    (e) => e.kind === 2 && e.total >= 3 && e.correct / e.total >= 0.8,
  );
  if (stage === 4) return independent.length > 0;
  return independent.some((first) =>
    topic.evidence.some(
      (e) =>
        e.kind === 3 &&
        e.at - first.at >= 86400000 &&
        e.total >= 3 &&
        e.correct / e.total >= 0.8,
    ),
  );
}
export function validCoachUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return url.origin === "https://chatgpt.com" &&
      !url.username &&
      !url.password &&
      /^\/(?:g\/[a-zA-Z0-9_-]+\/)?c\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname)
      ? url.origin + url.pathname
      : null;
  } catch {
    return null;
  }
}
export function wrongEntries(exam: import("./types").Exam) {
  const key = exam.key.toUpperCase().replace(/[^ABCDE-]/g, "");
  return Array.from({ length: exam.count }, (_, i) => i + 1).flatMap((n) => {
    const chosen = exam.answers[n],
      answer = key[n - 1];
    return chosen && /^[A-E]$/.test(answer) && chosen !== answer
      ? [{ n, chosen, answer }]
      : [];
  });
}
export function reportFor(
  l: Learning,
  cards: import("./types").NoteCard[],
  day: string,
  days: number,
) {
  const from = addDays(day, 1 - days);
  const inside = (at: number) => {
    const d = dayKey(new Date(at));
    return d >= from && d <= day;
  };
  const sessions = l.sessions.filter((s) => inside(s.at));
  const rangeTasks = l.tasks.filter((t) => t.date >= from && t.date <= day);
  const topics = l.topics.flatMap((t) => {
    const evidence = t.evidence.filter((e) => inside(e.at));
    return evidence.length
      ? [
          {
            subject: t.subject,
            topic: t.name,
            stage: stages[t.stage],
            evidence: evidence.map((e) => ({
              ...e,
              kind: evidenceKinds[e.kind],
            })),
          },
        ]
      : [];
  });
  const errors = cards
    .filter((c) => c.errorReason && inside(c.createdAt))
    .map((c) => ({
      title: c.title,
      reason: c.errorReason,
      page: c.page,
      source: c.docName,
      attempts: c.attempts ?? [],
      dueAt: c.dueAt,
    }));
  const exams = l.exams.filter((e) => inside(e.at));
  const studySeconds = sessions
      .filter((s) => s.kind === "study")
      .reduce((n, s) => n + s.seconds, 0),
    breakSeconds = sessions
      .filter((s) => s.kind === "break")
      .reduce((n, s) => n + s.seconds, 0);
  const report = {
    version: 1,
    from,
    to: day,
    studySeconds,
    breakSeconds,
    studyMinutes: Math.round(studySeconds / 60),
    breakMinutes: Math.round(breakSeconds / 60),
    planned: rangeTasks.length,
    done: rangeTasks.filter((t) => t.done).length,
    topics,
    errors,
    exams,
    missing: [
      ...(!sessions.length ? ["Kayıtlı süre yok"] : []),
      ...(!topics.length ? ["Öğrenme ölçümü yok"] : []),
      ...(!exams.length ? ["Tamamlanmış deneme yok"] : []),
    ],
  };
  const md = [
    `# YKS koç raporu — ${from} / ${day}`,
    "",
    `Çalışma ${report.studyMinutes} dk · Mola ${report.breakMinutes} dk · Plan ${report.done}/${report.planned}`,
    "",
    "## Öğrenme ölçümleri",
    ...topics.flatMap((t) =>
      t.evidence.map(
        (e) =>
          `- ${t.subject} / ${t.topic} · ${e.kind} · ${e.correct}/${e.total} · ${t.stage}`,
      ),
    ),
    "",
    "## Hata nedenleri",
    ...errors.map(
      (e) =>
        `- ${e.title} · ${e.reason} · ${e.source || "Kaynak yok"}${e.page ? " s. " + e.page : ""}`,
    ),
    "",
    ...["TYT", "AYT", "YDT", "Özel"].flatMap((type) => [
      `## ${type} denemeleri`,
      ...exams
        .filter((e) => e.type === type)
        .map(
          (e) =>
            `- ${e.name} · ${e.keyed ? `${e.net} net · ${e.correct}D ${e.wrong}Y ${e.blank}B` : "Cevap anahtarı yok"}${e.ungraded ? " · " + e.ungraded + " değerlendirilmedi" : ""}`,
        ),
      "",
    ]),
    "## Eksik veriler",
    ...(report.missing.length
      ? report.missing.map((m) => "- " + m)
      : ["- Bu aralık için temel kayıtlar mevcut."]),
  ].join("\n");
  return { report, md };
}
