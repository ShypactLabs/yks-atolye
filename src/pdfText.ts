import type { PDFDocumentProxy } from "pdfjs-dist";

let database: Promise<IDBDatabase> | undefined;
function openIndex() {
  database ||= new Promise((resolve, reject) => {
    const request = indexedDB.open("yks-pdf-text-v1", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("ocr");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

async function cachedOcr(key: string, text?: string[]) {
  try {
    const db = await openIndex();
    return await new Promise<string[] | undefined>((resolve, reject) => {
      const tx = db.transaction("ocr", text ? "readwrite" : "readonly");
      const store = tx.objectStore("ocr");
      const request = text ? store.put(text, key) : store.get(key);
      tx.oncomplete = () => resolve(text || request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    return undefined;
  }
}

export function cleanPdfParagraph(text: string) {
  return text
    .replace(/(\p{L})-\s*\n\s*(\p{Ll})/gu, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

export async function indexedPage(
  pdf: PDFDocumentProxy,
  docId: string,
  pageNumber: number,
  allowOcr: boolean,
) {
  const source = await pdf.getPage(pageNumber);
  const content = await source.getTextContent();
  const paragraphs: string[] = [];
  let lines = "",
    lastY: number | null = null;
  const flush = () => {
    if (lines.trim()) paragraphs.push(cleanPdfParagraph(lines));
    lines = "";
  };
  for (const item of content.items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const y = item.transform[5];
    if (
      lastY !== null &&
      Math.abs(y - lastY) > Math.max(item.height * 1.95, 14)
    )
      flush();
    lines += item.str + (item.hasEOL ? "\n" : " ");
    lastY = y;
  }
  flush();
  const key = docId + ":" + pageNumber;
  if (paragraphs.join(" ").length >= 95) return { paragraphs, ocr: false };
  const cached = await cachedOcr(key);
  if (cached)
    return {
      paragraphs: cached.length ? cached : paragraphs,
      ocr: cached.length > 0,
    };
  if (!allowOcr) return { paragraphs, ocr: false };
  const { recognizePage } = await import("./recognition");
  const { data } = await recognizePage(pdf, pageNumber);
  const read = (data.blocks || [])
    .flatMap((block) => block.paragraphs.map((p) => cleanPdfParagraph(p.text)))
    .filter(Boolean);
  const recognized = read.length
    ? read
    : data.text
        .split(/\n\s*\n/)
        .map(cleanPdfParagraph)
        .filter(Boolean);
  await cachedOcr(
    key,
    recognized.slice(0, 500).map((p) => p.slice(0, 7000)),
  );
  return {
    paragraphs: recognized.length ? recognized : paragraphs,
    ocr: recognized.length > 0,
  };
}

export type PdfHit = {
  page: number;
  paragraph: number;
  text: string;
  ocr: boolean;
};
export function pdfHits(
  paragraphs: string[],
  page: number,
  query: string,
  ocr: boolean,
): PdfHit[] {
  return paragraphs.flatMap((text, i) =>
    text.toLocaleLowerCase("tr").includes(query)
      ? [{ page, paragraph: i + 1, text, ocr }]
      : [],
  );
}

const filler = new Set([
  "bana",
  "bir",
  "için",
  "olan",
  "olarak",
  "göre",
  "nasıl",
  "hangi",
  "nedir",
  "nedeni",
  "kısaca",
  "açıkla",
  "anlat",
  "belgede",
  "nedir",
  "neler",
  "söyle",
  "nedir",
]);
export function evidenceScore(text: string, question: string) {
  const words = [
    ...new Set(
      (question.toLocaleLowerCase("tr").match(/[\p{L}\d]{3,}/gu) || []).filter(
        (word) => !filler.has(word),
      ),
    ),
  ].slice(0, 16);
  const passage = text.toLocaleLowerCase("tr");
  return words.reduce(
    (score, word) =>
      score +
      (passage.includes(word)
        ? 2
        : word.length > 5 && passage.includes(word.slice(0, -2))
          ? 1
          : 0),
    0,
  );
}
