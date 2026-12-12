import { useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  Clock3,
  FolderOpen,
  Layers3,
  Search,
  Upload,
} from "lucide-react";
import { dailyWorkspace, suggestedTopics } from "./workspace";
import type { LearningDesk } from "./useLearning";
import type { Meta, NoteCard } from "./types";

type Props = {
  l: LearningDesk;
  cards: NoteCard[];
  library: Meta[];
  busy: boolean;
  onOpen: (id: string) => void;
  onImport: () => void;
  onRestore: () => void;
  onDemo: () => void;
  onPack: (file: File) => void;
  onPlan: () => void;
  onReview: () => void;
  onTask: (id: string) => void;
};
export default function TodayWorkspace(p: Props) {
  const packInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const { l } = p;
  const model = useMemo(
    () => dailyWorkspace(l.data, p.cards, p.library, l.today, l.now),
    [l.data, p.cards, p.library, l.today, l.now],
  );
  const { next } = model;
  const suggested = suggestedTopics(l.data, p.cards, l.today, l.now);
  const upcoming =
    next.kind === "task"
      ? next.topic.name
      : next.kind === "review"
        ? next.card.title
        : next.kind === "source"
          ? next.source.name
          : "İlk kaynağını ekle";
  const action =
    next.kind === "task"
      ? "Oturumu başlat"
      : next.kind === "review"
        ? "Tekrara başla"
        : next.kind === "source"
          ? "Kaldığın yerden aç"
          : "PDF aç";
  const trigger = () => {
    switch (next.kind) {
      case "task":
        p.onTask(next.task.id);
        break;
      case "review":
        p.onReview();
        break;
      case "source":
        p.onOpen(next.source.id);
        break;
      case "open":
        p.onImport();
    }
  };
  const resources = model.recent.filter((r) =>
    r.name
      .toLocaleLowerCase("tr")
      .includes(query.trim().toLocaleLowerCase("tr")),
  );
  return (
    <main className="today">
      <div className="today-intro">
        <div>
          <p>
            {new Date(l.today + "T12:00:00").toLocaleDateString("tr-TR", {
              dateStyle: "full",
            })}
          </p>
          <h1>Bugün</h1>
        </div>
      </div>
      <div className="today-grid">
        <section className="today-primary" aria-label="Sıradaki çalışma">
          <p className="today-label">
            <Clock3 size={16} /> Sıradaki çalışma
          </p>
          <h2>{upcoming}</h2>
          <p>
            {next.kind === "task"
              ? next.topic.exam +
                " · " +
                next.topic.subject +
                " · " +
                Math.ceil(next.remaining / 60) +
                " dk"
              : next.kind === "review"
                ? model.due.length + " kart zamanı geldi"
                : next.kind === "source"
                  ? "Sayfa " +
                    (next.source.page || 1) +
                    (next.source.pages ? " / " + next.source.pages : "")
                  : "Kitabını ekleyerek çalışmaya başla."}
          </p>
          <button
            className="button primary"
            disabled={p.busy || !l.ready}
            onClick={trigger}
          >
            {action}
            <ArrowRight size={17} />
          </button>
        </section>
        <section className="today-card" aria-label="Gün planı">
          <header>
            <h2>
              <CalendarDays size={18} /> Gün planı
            </h2>
            <button onClick={p.onPlan}>Planı düzenle</button>
          </header>
          {model.resting ? (
            <p>Dinlenme günü</p>
          ) : model.tasks.length ? (
            model.tasks.map(({ task, topic, remaining }) => (
              <button
                className="today-row"
                disabled={task.done || !remaining || p.busy}
                key={task.id}
                onClick={() => p.onTask(task.id)}
              >
                <span>
                  {topic?.name || "Konu"}
                  <small>{topic?.subject}</small>
                </span>
                <strong>
                  {task.done ? (
                    <Check size={17} />
                  ) : (
                    Math.ceil(remaining / 60) + " dk"
                  )}
                </strong>
              </button>
            ))
          ) : (
            <p>Bugün için planlanan konu yok.</p>
          )}

          {!!suggested.length && (
            <div className="today-suggestion">
              <small>
                Plan önerisi · {suggested.map((t) => t.name).join(" ve ")}
              </small>
              <button
                disabled={!l.ready}
                onClick={() =>
                  l.set((old) => {
                    const fresh = suggestedTopics(old, p.cards, l.today, l.now);
                    return fresh.length
                      ? {
                          ...old,
                          tasks: [
                            ...old.tasks,
                            ...fresh.map((t) => ({
                              id: crypto.randomUUID(),
                              date: l.today,
                              topicId: t.id,
                              minutes: 45,
                              done: false,
                            })),
                          ],
                        }
                      : old;
                  })
                }
              >
                Bugüne ekle
              </button>
            </div>
          )}
        </section>
        <section className="today-card" aria-label="Tekrar kuyruğu">
          <header>
            <h2>
              <Layers3 size={18} /> Tekrar kuyruğu
            </h2>
            <button disabled={!model.due.length} onClick={p.onReview}>
              Kuyruğu aç
            </button>
          </header>
          <p className="today-count">
            {model.due.length}
            <span>bugün bekliyor</span>
          </p>
          {model.due.slice(0, 3).map((c) => (
            <div className="today-row" key={c.id}>
              <span>{c.title}</span>
              <small>{c.errorReason || "Tekrar"}</small>
            </div>
          ))}
        </section>
        <section className="today-card today-library" aria-label="Kaynaklar">
          <header>
            <h2>
              <BookOpen size={18} /> Kaynaklar
            </h2>
            <div>
              <input
                ref={packInput}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) p.onPack(file);
                  event.currentTarget.value = "";
                }}
              />
              <button
                disabled={p.busy}
                onClick={() => packInput.current?.click()}
              >
                Soru paketi
              </button>
              <button
                title="YKS yedeği aç"
                aria-label="YKS yedeği aç"
                onClick={p.onRestore}
              >
                <Upload size={16} />
              </button>
              <button onClick={p.onImport}>
                <FolderOpen size={16} /> PDF ekle
              </button>
            </div>
          </header>
          {!!p.library.length && (
            <label className="today-search">
              <Search size={16} />
              <input
                aria-label="Kaynak ara"
                placeholder="Kitap veya deneme ara"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          )}
          {resources.map((r) => (
            <button
              className="today-row"
              key={r.id}
              disabled={p.busy}
              onClick={() => p.onOpen(r.id)}
            >
              <span>
                {r.name}
                <small>
                  S. {r.page || 1}
                  {r.pages ? " / " + r.pages : ""}
                </small>
              </span>
              <small>{r.completedPages || 0} tamamlandı</small>
              <ArrowRight size={16} />
            </button>
          ))}
          {!p.library.length && (
            <button disabled={p.busy} onClick={p.onDemo}>
              Özgün örnek PDF’yi aç
            </button>
          )}
          {!!p.library.length && !resources.length && (
            <p>Aramana uygun kaynak bulunamadı.</p>
          )}
        </section>
      </div>
    </main>
  );
}
