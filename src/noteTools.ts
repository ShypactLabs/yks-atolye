import type { NoteCard } from "./types";

const folded = (value: string) => value.trim().toLocaleLowerCase("tr");
const linkPattern = /\[\[([^\]\n|]+)(?:\|[^\]\n]+)?\]\]/g;

export function noteConnections(card: NoteCard, cards: NoteCard[]) {
  const ids = new Map(cards.map((c) => [c.id, c]));
  const byTitle = new Map<string, NoteCard | null>();
  for (const c of cards) {
    const k = folded(c.title);
    byTitle.set(k, byTitle.has(k) ? null : c);
  }
  const targets = (body: string) =>
    new Set(
      [...body.matchAll(linkPattern)].flatMap((match) => {
        const key = match[1].trim();
        const c = ids.get(key) || byTitle.get(folded(key));
        return c ? [c.id] : [];
      }),
    );
  const outbound = targets(card.body);
  return {
    links: cards.filter((c) => c.id !== card.id && outbound.has(c.id)),
    backlinks: cards.filter(
      (c) => c.id !== card.id && targets(c.body).has(card.id),
    ),
  };
}

const terms = (text: string) =>
  new Set(folded(text).match(/[\p{L}0-9]{4,}/gu) || []);
export function similarNotes(card: NoteCard, cards: NoteCard[]) {
  const key = terms(
    card.title + " " + card.tags + " " + card.body.slice(0, 1600),
  );
  return cards
    .filter((c) => c.id !== card.id)
    .map((c) => {
      const words = terms(c.title + " " + c.tags + " " + c.body.slice(0, 1000));
      const shared = [...words].filter((word) => key.has(word)).length;
      return {
        c,
        score: shared < 2 ? 0 : shared / Math.sqrt(words.size * key.size),
      };
    })
    .filter((match) => match.score >= 0.25)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((match) => match.c);
}
const cloze = /\{\{(?:c\d+::)?([^{}\n]*?)(?:::([^{}\n]+))?\}\}/g;
export function clozeText(body: string, revealed: boolean) {
  return body.replace(cloze, (original, answer: string, hint?: string) =>
    answer.trim() ? (revealed ? answer : "[" + (hint || "…") + "]") : original,
  );
}
export function noteMarkdown(cards: NoteCard[]) {
  return cards
    .map((c) =>
      [
        "# " + c.title.replace(/\s+/g, " ").trim(),
        c.docName
          ? `Kaynak · ${c.docName}${c.page ? ` / s. ${c.page}` : ""}`
          : "",
        c.tags ? `Etiketler · ${c.tags}` : "",
        c.errorReason ? `Hata nedeni · ${c.errorReason}` : "",
        c.trigger ? `Tetikleyici · ${c.trigger}` : "",
        c.dueAt
          ? `Tekrar · ${new Date(c.dueAt).toLocaleDateString("tr-TR")}`
          : "",
        c.body,
      ]
        .filter(Boolean)
        .join("\n\n"),
    )
    .join("\n\n---\n\n");
}

export function noteOutline(body: string) {
  const content = body.replace(/```[\s\S]*?```/g, "").trim();
  const sentences = content
    .split(/\n+|(?<=[.!?])\s+/u)
    .map((line) => line.replace(/^[-*#\d.)\s]+/, "").trim())
    .filter(Boolean);
  const questions = sentences.filter((line) => line.endsWith("?")).slice(0, 4);
  const points = [...new Set(sentences.filter((line) => !line.endsWith("?")))];
  return { summary: points[0] || "", details: points.slice(1, 5), questions };
}
