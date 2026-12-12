import type { PdfHit } from "./pdfText";

let connection: Promise<IDBDatabase> | undefined;
function cache(
  key: string,
  value?: number[][],
): Promise<number[][] | undefined> {
  connection ||= new Promise((resolve, reject) => {
    const request = indexedDB.open("yks-semantic-v1", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("pages");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return connection
    .then(
      (db) =>
        new Promise<number[][] | undefined>((resolve, reject) => {
          const tx = db.transaction("pages", value ? "readwrite" : "readonly");
          const store = tx.objectStore("pages");
          const request = value ? store.put(value, key) : store.get(key);
          tx.oncomplete = () => resolve(value ?? request.result);
          tx.onabort = () => reject(tx.error);
        }),
    )
    .catch(() => undefined);
}

export function cosine(a: number[], b: number[]) {
  if (a.length !== b.length) return -1;
  let dot = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    aa += a[i] ** 2;
    bb += b[i] ** 2;
  }
  return aa && bb ? dot / Math.sqrt(aa * bb) : -1;
}

export async function rankSemantic(
  hits: PdfHit[],
  query: string,
  document: string,
  model: string,
  embed: (values: string[]) => Promise<number[][]>,
  active: () => boolean,
  onProgress: (done: number) => void,
) {
  const [needle] = await embed([query.slice(0, 500)]);
  const pages = new Map<number, PdfHit[]>();
  for (const hit of hits) {
    const rows = pages.get(hit.page) || [];
    rows.push(hit);
    pages.set(hit.page, rows);
  }
  const scores = new Map<string, { hit: PdfHit; score: number }>();
  const entries = [...pages];
  let done = 0;
  for (let start = 0; start < entries.length && active(); start += 8) {
    const group = await Promise.all(
      entries.slice(start, start + 8).map(async ([page, rows]) => {
        const chunks = rows.flatMap((hit) =>
          (hit.text.match(/.{1,750}(?:\s|$)|.{1,750}/gu) || [])
            .slice(0, 12)
            .map((text) => ({ hit: { ...hit, text }, text })),
        );
        const bytes = new TextEncoder().encode(
          JSON.stringify(chunks.map(({ text }) => text)),
        );
        const digest = Array.from(
          new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
          (n) => n.toString(16).padStart(2, "0"),
        ).join("");
        const key = JSON.stringify([document, model, page, digest]);
        return { chunks, key, vectors: await cache(key) };
      }),
    );
    const pending = group.filter((item) => !item.vectors);
    const texts = pending.flatMap((item) =>
      item.chunks.map(({ text }) => text),
    );
    const vectors: number[][] = [];
    for (let i = 0; i < texts.length && active(); i += 24)
      vectors.push(...(await embed(texts.slice(i, i + 24))));
    if (!active()) break;
    let offset = 0;
    for (const item of pending) {
      item.vectors = vectors.slice(offset, offset + item.chunks.length);
      offset += item.chunks.length;
    }
    await Promise.all(pending.map((item) => cache(item.key, item.vectors)));
    for (const item of group)
      item.chunks.forEach(({ hit }, i) => {
        const score = cosine(needle, item.vectors?.[i] || []);
        const key = hit.page + ":" + hit.paragraph;
        if ((scores.get(key)?.score ?? -1) < score)
          scores.set(key, { hit, score });
      });
    done += group.length;
    onProgress(done);
  }
  return [...scores.values()]
    .sort((a, b) => b.score - a.score)
    .map(({ hit }) => hit);
}
