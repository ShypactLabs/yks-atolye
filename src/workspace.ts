import type { Learning, Task } from "./learning";
import type { Meta, NoteCard } from "./types";

export function reviewQueue(cards: NoteCard[], now: number) {
  return cards
    .filter(
      (card) =>
        card.dueAt <= now &&
        (card.question || card.errorReason || card.tags.includes("tekrar")),
    )
    .sort((a, b) => a.dueAt - b.dueAt || a.createdAt - b.createdAt);
}

export function remainingTaskSeconds(learning: Learning, task: Task) {
  const elapsed = learning.sessions.reduce(
    (sum, session) =>
      session.taskId === task.id && session.kind === "study"
        ? sum + session.seconds
        : sum,
    0,
  );
  return Math.max(0, task.minutes * 60 - elapsed);
}

export function dailyWorkspace(
  learning: Learning,
  cards: NoteCard[],
  library: Meta[],
  day: string,
  now: number,
) {
  const due = reviewQueue(cards, now);
  const tasks = learning.tasks
    .filter((t) => t.date === day)
    .map((task) => ({
      task,
      topic: learning.topics.find((t) => t.id === task.topicId),
      remaining: remainingTaskSeconds(learning, task),
    }));
  const resting = learning.rests.includes(day);
  const nextTask = resting
    ? undefined
    : tasks.find((row) => !row.task.done && row.topic && row.remaining > 0);
  const recent = [...library].sort((a, b) => b.updatedAt - a.updatedAt);
  const next = nextTask
    ? { kind: "task" as const, ...nextTask, topic: nextTask.topic! }
    : due.length
      ? { kind: "review" as const, card: due[0] }
      : recent.length
        ? { kind: "source" as const, source: recent[0] }
        : { kind: "open" as const };
  return { due, tasks, resting, next, recent };
}

export function suggestedTopics(
  learning: Learning,
  cards: NoteCard[],
  day: string,
  now: number,
) {
  if (learning.rests.includes(day)) return [];
  const current = learning.tasks.filter((t) => t.date === day);
  const selected = new Set(current.map((t) => t.topicId));
  const plannedSubjects = new Set(
    learning.topics.filter((t) => selected.has(t.id)).map((t) => t.subject),
  );
  const trouble = new Map<string, number>();
  for (const card of reviewQueue(cards, now)) {
    if (card.topicId)
      trouble.set(card.topicId, (trouble.get(card.topicId) || 0) + 1);
  }
  const candidates = learning.topics.filter(
    (t) => !selected.has(t.id) && (t.stage < 4 || trouble.has(t.id)),
  );
  const result = [];
  for (const topic of candidates.sort(
    (a, b) =>
      (trouble.get(b.id) || 0) - (trouble.get(a.id) || 0) ||
      a.stage - b.stage ||
      a.name.localeCompare(b.name, "tr"),
  )) {
    if (result.length >= 2 - current.length) break;
    if (plannedSubjects.has(topic.subject)) continue;
    plannedSubjects.add(topic.subject);
    result.push(topic);
  }
  return result;
}
