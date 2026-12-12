import type { PageData } from "./types";
export type EditKind = "marks" | "note" | "flag";
export type Edit = {
  page: number;
  before: PageData;
  after: PageData;
  kind: EditKind;
  time: number;
};
export class EditHistory {
  past: Edit[] = [];
  future: Edit[] = [];
  record(
    page: number,
    before: PageData,
    after: PageData,
    kind: EditKind,
    time = Date.now(),
  ) {
    const last = this.past.at(-1);
    if (
      kind === "note" &&
      last?.kind === "note" &&
      last.page === page &&
      time - last.time < 900 &&
      !this.future.length &&
      last.after.note === before.note
    ) {
      last.after = after;
      last.time = time;
    } else {
      this.past.push({ page, before, after, kind, time });
      if (this.past.length > 200) this.past.shift();
    }
    this.future = [];
  }
  snapshot() {
    const past: Edit[] = [],
      future: Edit[] = [];
    let budget = 3_000_000;
    for (const [source, target] of [
      [this.past, past],
      [this.future, future],
    ]) {
      for (const edit of source.slice(-30).reverse()) {
        const size = JSON.stringify(edit).length;
        if (size > budget) break;
        budget -= size;
        target.unshift(edit);
      }
    }
    return { past, future };
  }
  load(
    data: ReturnType<EditHistory["snapshot"]> | undefined,
    pageCount: number,
  ) {
    const usable = (edits: Edit[] | undefined) =>
      Array.isArray(edits)
        ? edits
            .slice(-30)
            .filter(
              (e) =>
                e &&
                Number.isInteger(e.page) &&
                e.page >= 1 &&
                e.page <= pageCount &&
                Array.isArray(e.before?.marks) &&
                Array.isArray(e.after?.marks),
            )
        : [];
    this.past = usable(data?.past);
    this.future = usable(data?.future);
  }
  undo() {
    const edit = this.past.pop();
    if (edit) this.future.push(edit);
    return edit;
  }
  redo() {
    const edit = this.future.pop();
    if (edit) this.past.push(edit);
    return edit;
  }
}
