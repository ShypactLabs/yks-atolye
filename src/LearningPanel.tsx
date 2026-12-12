import { useState } from "react";
import {
  X,
  ClipboardCopy,
  ExternalLink,
  BookOpen,
  Clock3,
  CalendarDays,
} from "lucide-react";
import {
  addDays,
  nextSlot,
  maySetStage,
  stages,
  evidenceKinds,
  errorReasons,
  reportFor,
  validCoachUrl,
} from "./learning";
import { scheduleReview } from "./study";
import type { LearningDesk } from "./useLearning";
import type { StudyDesk } from "./useStudyDesk";
import type { Meta } from "./types";
type Props = {
  l: LearningDesk;
  d: StudyDesk;
  doc: Meta | null;
  page: number;
  onClose: () => void;
  openSource: (id: string, page?: number) => void;
  notify: (text: string) => void;
};
const subjects = [
  "Matematik",
  "Fizik",
  "Kimya",
  "Biyoloji",
  "Türkçe",
  "Tarih",
  "Coğrafya",
  "Felsefe",
  "Din Kültürü",
];
export default function LearningPanel({
  l,
  d,
  doc,
  page,
  onClose,
  openSource,
  notify,
}: Props) {
  const { data, set, today } = l;
  const [reviewId, setReviewId] = useState(""),
    [showSolution, setShowSolution] = useState(false);
  const [date, setDate] = useState(today),
    [active, setActive] = useState(""),
    [name, setName] = useState(""),
    [unit, setUnit] = useState(""),
    [subject, setSubject] = useState(subjects[0]),
    [exam, setExam] = useState<"TYT" | "AYT" | "YDT">("TYT");
  const [minutes, setMinutes] = useState(90),
    [test, setTest] = useState(""),
    [question, setQuestion] = useState(""),
    [kind, setKind] = useState(0),
    [correct, setCorrect] = useState(0),
    [total, setTotal] = useState(5),
    [reason, setReason] = useState(""),
    [reportDays, setReportDays] = useState(1),
    [coach, setCoach] = useState(data.coachUrl);
  const topic = data.topics.find((t) => t.id === active);
  const due = d.cards
    .filter(
      (c) =>
        c.dueAt <= l.now &&
        (c.question || c.errorReason || c.tags.includes("tekrar")),
    )
    .sort((a, b) => a.dueAt - b.dueAt);
  const review = d.cards.find((c) => c.id === reviewId);
  const weak = data.topics
    .filter((t) => t.stage > 0 && t.stage < 4)
    .sort((a, b) => a.stage - b.stage);
  const rows = data.tasks.filter((t) => t.date === date),
    rest = data.rests.includes(date);
  const progress = (id: string) =>
    data.sessions
      .filter((s) => s.kind === "study" && s.taskId === id)
      .reduce((sum, s) => sum + s.seconds, 0);
  const overdue = data.tasks.filter((t) => t.date < today && !t.done);
  const source = () =>
    doc
      ? {
          docId: doc.id,
          name: doc.name,
          page,
          test: test.trim() || undefined,
          question: Number(question) || undefined,
        }
      : undefined;
  const exportReport = async (format: "md" | "json" | "copy") => {
    const { md, report } = reportFor(data, d.cards, date, reportDays);
    try {
      if (format === "copy") {
        await navigator.clipboard.writeText(md);
        notify("Koç raporu panoya kopyalandı.");
      } else if (
        await window.desktop?.exportCoachReport(
          "YKS-rapor-" + date,
          format === "md" ? md : JSON.stringify(report, null, 2),
          format,
        )
      )
        notify("Koç raporu kaydedildi.");
    } catch (e) {
      notify((e as Error).message);
    }
  };
  const firstDays = data.firstMock
    ? Math.round((Date.parse(data.firstMock) - Date.parse(today)) / 86400000)
    : null;
  return (
    <div className="modal-backdrop learning-backdrop" onClick={onClose}>
      <section
        className="learning-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Öğrenme merkezi"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <h2>Öğrenme merkezi</h2>
            <small>
              {new Date(today + "T12:00").toLocaleDateString("tr-TR", {
                dateStyle: "long",
              })}
            </small>
          </div>
          <button
            className="icon-button"
            aria-label="Öğrenme merkezini kapat"
            onClick={onClose}
          >
            <X />
          </button>
        </header>
        <fieldset disabled={!l.ready}>
          <div className="learning-goals">
            <label>
              SAY hedefi
              <input
                aria-label="SAY hedefi"
                inputMode="numeric"
                placeholder="Ör. 110.000"
                value={data.target}
                onChange={(e) => set((s) => ({ ...s, target: e.target.value }))}
              />
            </label>
            <label>
              İlk TYT denemesi{" "}
              {firstDays !== null && firstDays >= 0 && (
                <strong>· {firstDays} gün</strong>
              )}
              <input
                aria-label="İlk TYT denemesi"
                type="date"
                value={data.firstMock}
                onChange={(e) =>
                  set((s) => ({ ...s, firstMock: e.target.value }))
                }
              />
            </label>
            <div>
              <Clock3 size={15} />{" "}
              {l.running
                ? `${l.running.kind === "study" ? "Çalışma" : "Mola"} · ${Math.floor((l.now - l.running.start) / 60000)} dk`
                : "Sayaç kapalı"}{" "}
              {l.running && <button onClick={l.stop}>Bitir ve kaydet</button>}
            </div>
          </div>
          <div className="learning-grid">
            <section>
              <h3>
                <CalendarDays size={16} /> Haftalık plan
              </h3>
              <label>
                Gün
                <input
                  aria-label="Plan günü"
                  type="date"
                  value={date}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                />
              </label>
              <div className="learning-week">
                {Array.from({ length: 7 }, (_, i) => addDays(today, i)).map(
                  (day) => (
                    <button
                      key={day}
                      aria-pressed={day === date}
                      onClick={() => setDate(day)}
                    >
                      {new Date(day + "T12:00").toLocaleDateString("tr-TR", {
                        weekday: "short",
                        day: "numeric",
                      })}{" "}
                      ·{" "}
                      {data.rests.includes(day)
                        ? "Dinlen"
                        : data.tasks.filter((t) => t.date === day).length}
                    </button>
                  ),
                )}
              </div>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={rest}
                  onChange={(e) =>
                    set((s) => ({
                      ...s,
                      rests: e.target.checked
                        ? [...new Set([...s.rests, date])]
                        : s.rests.filter((r) => r !== date),
                    }))
                  }
                />{" "}
                Dinlenme günü
              </label>
              {rows.map((t) => (
                <div className="learning-row" key={t.id}>
                  <div>
                    <strong>
                      {data.topics.find((t1) => t1.id === t.topicId)?.name ||
                        "Konu"}
                    </strong>
                    <small>
                      {Math.floor(progress(t.id) / 60)} / {t.minutes} dk
                    </small>
                  </div>
                  <button
                    onClick={() =>
                      set((s) => ({
                        ...s,
                        tasks: s.tasks.map((v) =>
                          v.id === t.id ? { ...v, done: !v.done } : v,
                        ),
                      }))
                    }
                  >
                    {t.done ? "Tamam ✓" : "Tamamla"}
                  </button>
                  {!t.done && !rest && (
                    <>
                      <button
                        disabled={progress(t.id) >= 60 * t.minutes}
                        onClick={() =>
                          l.start(
                            t.id,
                            "study",
                            Math.max(0, t.minutes - progress(t.id) / 60),
                          )
                        }
                      >
                        Çalış
                      </button>
                      <button onClick={() => l.start(t.id, "break", 15)}>
                        Mola
                      </button>
                    </>
                  )}
                  <button
                    aria-label="Görevi kaldır"
                    onClick={() =>
                      set((s) => ({
                        ...s,
                        tasks: s.tasks.filter((v) => v.id !== t.id),
                      }))
                    }
                  >
                    ×
                  </button>
                </div>
              ))}
              {rows.length === 0 && (
                <p>{rest ? "Dinlenme günü." : "Bu güne görev eklenmedi."}</p>
              )}
              <div className="learning-inline">
                <input
                  aria-label="Çalışma dakika sınırı"
                  type="number"
                  min="5"
                  max="120"
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                />
                <button
                  disabled={!topic || rest || rows.length >= 2}
                  onClick={() =>
                    topic &&
                    set((s) => ({
                      ...s,
                      tasks: [
                        ...s.tasks,
                        {
                          id: crypto.randomUUID(),
                          date,
                          topicId: topic.id,
                          minutes: Math.min(120, Math.max(5, minutes || 5)),
                          done: false,
                        },
                      ],
                    }))
                  }
                >
                  Seçili konuyu plana ekle
                </button>
              </div>
              {!!overdue.length && (
                <details>
                  <summary>{overdue.length} yarım kalan görev</summary>
                  {overdue.map((t) => (
                    <div className="learning-row" key={t.id}>
                      <span>
                        {data.topics.find((v) => v.id === t.topicId)?.name} ·{" "}
                        {t.date}
                      </span>
                      <button
                        disabled={!nextSlot(data, today)}
                        onClick={() =>
                          set((s) => {
                            const next = nextSlot(s, today);
                            return next
                              ? {
                                  ...s,
                                  tasks: s.tasks.map((v) =>
                                    v.id === t.id ? { ...v, date: next } : v,
                                  ),
                                }
                              : s;
                          })
                        }
                      >
                        Sonraki uygun güne taşı
                      </button>
                    </div>
                  ))}
                </details>
              )}
            </section>
            <section>
              <h3>
                <BookOpen size={16} /> Konu takibi
              </h3>
              <label>
                Konu seç
                <select
                  aria-label="Konu seç"
                  value={active}
                  onChange={(e) => setActive(e.target.value)}
                >
                  <option value="">Konu seç…</option>
                  {data.topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.exam} / {t.subject} / {t.unit ? t.unit + " / " : ""}
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              {topic && (
                <>
                  <label>
                    Öğrenme aşaması
                    <select
                      aria-label="Öğrenme aşaması"
                      value={topic.stage}
                      onChange={(e) =>
                        set((s) => ({
                          ...s,
                          topics: s.topics.map((t) =>
                            t.id === active &&
                            maySetStage(t, Number(e.target.value))
                              ? { ...t, stage: Number(e.target.value) }
                              : t,
                          ),
                        }))
                      }
                    >
                      {stages.map((label, i) => (
                        <option
                          key={label}
                          value={i}
                          disabled={!maySetStage(topic, i)}
                        >
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <small>
                    Öğrenildi için yeni bağımsız soru ölçümü, kalıcılık için
                    sonraki gün tekrar ölçümü gerekir.
                  </small>
                  <div className="learning-inline">
                    <input
                      aria-label="Test adı"
                      placeholder="Test"
                      value={test}
                      onChange={(e) => setTest(e.target.value)}
                    />
                    <input
                      aria-label="Soru numarası"
                      placeholder="Soru no."
                      type="number"
                      min="1"
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                    />
                  </div>
                  <div className="learning-inline">
                    {doc && (
                      <button
                        onClick={() =>
                          set((s) => ({
                            ...s,
                            topics: s.topics.map((t) =>
                              t.id === active ? { ...t, source: source() } : t,
                            ),
                          }))
                        }
                      >
                        Açık PDF sayfasına bağla
                      </button>
                    )}
                    {topic.source?.docId && (
                      <button
                        onClick={() => {
                          openSource(topic.source!.docId!, topic.source!.page);
                          onClose();
                        }}
                      >
                        {topic.source.name} · s. {topic.source.page}
                      </button>
                    )}
                  </div>
                  <details>
                    <summary>Ölçüm ekle · {topic.evidence.length}</summary>
                    <label>
                      Ölçüm türü
                      <select
                        aria-label="Ölçüm türü"
                        value={kind}
                        onChange={(e) => setKind(Number(e.target.value))}
                      >
                        {evidenceKinds.map((k, i) => (
                          <option key={k} value={i}>
                            {k}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="learning-inline">
                      <label>
                        Doğru
                        <input
                          aria-label="Ölçüm doğru sayısı"
                          type="number"
                          min="0"
                          value={correct}
                          onChange={(e) => setCorrect(Number(e.target.value))}
                        />
                      </label>
                      <label>
                        Toplam
                        <input
                          aria-label="Ölçüm toplam soru"
                          type="number"
                          min="1"
                          value={total}
                          onChange={(e) => setTotal(Number(e.target.value))}
                        />
                      </label>
                    </div>
                    <label>
                      Hata nedeni
                      <select
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                      >
                        <option value="">Belirtilmedi</option>
                        {errorReasons.map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      disabled={
                        !Number.isInteger(total) ||
                        !Number.isInteger(correct) ||
                        total < 1 ||
                        total > 500 ||
                        correct < 0 ||
                        correct > total
                      }
                      onClick={() =>
                        set((s) => ({
                          ...s,
                          topics: s.topics.map((t) =>
                            t.id === active
                              ? {
                                  ...t,
                                  evidence: [
                                    ...t.evidence,
                                    {
                                      id: crypto.randomUUID(),
                                      kind,
                                      at: Date.now(),
                                      correct,
                                      total,
                                      reason: reason || undefined,
                                      source: source() || t.source,
                                    },
                                  ],
                                }
                              : t,
                          ),
                        }))
                      }
                    >
                      Ölçümü kaydet
                    </button>
                    {topic.evidence
                      .slice(-5)
                      .reverse()
                      .map((e) => (
                        <p key={e.id}>
                          {evidenceKinds[e.kind]} · {e.correct}/{e.total}
                          {e.reason ? " · " + e.reason : ""}
                        </p>
                      ))}
                  </details>
                </>
              )}
              <details>
                <summary>Yeni konu ekle</summary>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!name.trim()) return;
                    const id = crypto.randomUUID();
                    set((s) => ({
                      ...s,
                      topics: [
                        ...s.topics,
                        {
                          id,
                          exam,
                          subject,
                          unit: unit.trim(),
                          name: name.trim(),
                          stage: 0,
                          evidence: [],
                        },
                      ],
                    }));
                    setActive(id);
                    setName("");
                  }}
                >
                  <div className="learning-inline">
                    <select
                      aria-label="Konu sınavı"
                      value={exam}
                      onChange={(e) =>
                        setExam(e.target.value as "TYT" | "AYT" | "YDT")
                      }
                    >
                      <option>TYT</option>
                      <option>AYT</option>
                      <option>YDT</option>
                    </select>
                    <select
                      aria-label="Konu dersi"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                    >
                      {subjects.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <input
                    aria-label="Ünite adı"
                    placeholder="Ünite"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                  />
                  <input
                    aria-label="Yeni konu adı"
                    placeholder="Konu adı"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                  <button type="submit">Konuyu ekle</button>
                </form>
              </details>
            </section>
            <section>
              <h3>Pekiştirme ve tekrar</h3>
              {weak.length ? (
                weak.slice(0, 6).map((t) => (
                  <button
                    className="learning-row"
                    key={t.id}
                    onClick={() => setActive(t.id)}
                  >
                    {t.subject} · {t.name} <small>{stages[t.stage]}</small>
                  </button>
                ))
              ) : (
                <p>Pekiştirme için bir konu seçip ölçüm kaydet.</p>
              )}
              <strong>Bugün bekleyen · {due.length}</strong>
              {due.slice(0, 8).map((c) => (
                <div className="learning-row" key={c.id}>
                  <button
                    onClick={() => {
                      setReviewId(c.id);
                      setShowSolution(false);
                    }}
                  >
                    {c.title}
                  </button>
                  <small>{c.errorReason || c.docName || "Tekrar"}</small>
                </div>
              ))}
              {review && (
                <div className="learning-review">
                  <strong>{review.title}</strong>
                  {review.image && (
                    <img alt="Tekrar sorusu" src={review.image} />
                  )}
                  <label>
                    Hata nedeni
                    <select
                      aria-label="Tekrar hata nedeni"
                      value={review.errorReason || ""}
                      onChange={(e) =>
                        d.patchCard(review.id, {
                          errorReason: e.target.value || undefined,
                        })
                      }
                    >
                      <option value="">Belirtilmedi</option>
                      {errorReasons.map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    İlgili konu
                    <select
                      aria-label="Tekrar konusu"
                      value={review.topicId || ""}
                      onChange={(e) =>
                        d.patchCard(review.id, {
                          topicId: e.target.value || undefined,
                        })
                      }
                    >
                      <option value="">Konu seç…</option>
                      {data.topics.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.subject} / {t.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button onClick={() => setShowSolution(!showSolution)}>
                    {showSolution ? "Çözümü gizle" : "Çözümü göster"}
                  </button>
                  {showSolution && (
                    <div>
                      <p>
                        {review.body ||
                          (review.attempts?.at(-1)?.expected &&
                            "Cevap: " + review.attempts.at(-1)!.expected) ||
                          "Çözüm kaydedilmedi."}
                      </p>
                      {review.docId && review.solutionPage && (
                        <button
                          onClick={() => {
                            openSource(review.docId!, review.solutionPage);
                            onClose();
                          }}
                        >
                          Çözüm sayfasını aç
                        </button>
                      )}
                    </div>
                  )}
                  <div className="learning-inline">
                    {(
                      [
                        [2, "Zor"],
                        [3, "Orta"],
                        [5, "Kolay"],
                      ] as const
                    ).map(([grade, label]) => (
                      <button
                        key={grade}
                        onClick={() => {
                          d.patchCard(review.id, scheduleReview(review, grade));
                          setReviewId("");
                          setShowSolution(false);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                    {review.docId && review.page && (
                      <button
                        onClick={() => {
                          openSource(review.docId!, review.page);
                          onClose();
                        }}
                      >
                        Kaynağa git
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
            <section>
              <h3>Koç ve rapor</h3>
              <label>
                Rapor aralığı
                <select
                  aria-label="Koç raporu aralığı"
                  value={reportDays}
                  onChange={(e) => setReportDays(Number(e.target.value))}
                >
                  <option value="1">Günlük</option>
                  <option value="7">Haftalık · son 7 gün</option>
                </select>
              </label>
              <p>
                Rapor, seçili plan gününe kadar kaydedilmiş gerçek süreleri,
                ölçümleri ve denemeleri içerir.
              </p>
              <div className="learning-inline">
                <button onClick={() => void exportReport("md")}>
                  Markdown
                </button>
                <button onClick={() => void exportReport("json")}>JSON</button>
                <button onClick={() => void exportReport("copy")}>
                  <ClipboardCopy size={14} /> Kopyala
                </button>
              </div>
              <label>
                Koç sohbet adresi
                <input
                  aria-label="Koç sohbet adresi"
                  placeholder="https://chatgpt.com/c/…"
                  value={coach}
                  onChange={(e) => setCoach(e.target.value)}
                />
              </label>
              <div className="learning-inline">
                <button
                  disabled={!validCoachUrl(coach)}
                  onClick={() => {
                    set((s) => ({ ...s, coachUrl: validCoachUrl(coach)! }));
                    notify("Koç sohbet adresi kaydedildi.");
                  }}
                >
                  Bağla
                </button>
                <button
                  disabled={!data.coachUrl}
                  onClick={() =>
                    window.desktop
                      ?.openCoach(data.coachUrl)
                      .catch((e) => notify(e.message))
                  }
                >
                  <ExternalLink size={14} /> Koç sohbetini aç
                </button>
              </div>
              <small>
                ChatGPT’de Koç sohbetini açıp tarayıcı adresini kopyala. Sohbet,
                giriş yaptığın tarayıcıda açılır.
              </small>
              {!!data.exams.length && (
                <details>
                  <summary>Deneme karşılaştırması</summary>
                  {["TYT", "AYT", "YDT", "Özel"].map((type) => {
                    const recent = data.exams
                      .filter((e) => e.type === type)
                      .sort((a, b) => b.at - a.at)
                      .slice(0, 6);
                    return recent.length ? (
                      <div key={type}>
                        <p>
                          <strong>{type}</strong>
                        </p>
                        {recent.map((e) => (
                          <div className="learning-row" key={e.id}>
                            <span>
                              {new Date(e.at).toLocaleDateString("tr-TR")} ·{" "}
                              {e.name}
                            </span>
                            <strong>
                              {e.keyed ? e.net + " net" : "Anahtar eksik"}
                            </strong>
                            {!!e.ungraded && (
                              <small>{e.ungraded} değerlendirilmedi</small>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : null;
                  })}
                </details>
              )}
            </section>
          </div>
        </fieldset>
      </section>
    </div>
  );
}
