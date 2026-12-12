import type { PDFDocument } from "pdf-lib";

export type WorkingPage = {
  id: string;
  title: string;
  book?: PDFDocument;
  index?: number;
  turn: number;
};

export async function readWorkingPages(file: File): Promise<WorkingPage[]> {
  const { PDFDocument } = await import("pdf-lib");
  const book = await PDFDocument.load(await file.arrayBuffer());
  return book.getPageIndices().map((index) => ({
    id: crypto.randomUUID(),
    title: `${file.name} · ${index + 1}`,
    book,
    index,
    turn: 0,
  }));
}

export async function writeWorkingPages(
  pages: WorkingPage[],
  numbered: boolean,
) {
  const { PDFDocument, degrees, StandardFonts, rgb } = await import("pdf-lib");
  const output = await PDFDocument.create();
  const font = numbered
    ? await output.embedFont(StandardFonts.Helvetica)
    : undefined;
  for (const [i, row] of pages.entries()) {
    const page =
      row.book && row.index !== undefined
        ? output.addPage((await output.copyPages(row.book, [row.index]))[0])
        : output.addPage();
    if (row.turn)
      page.setRotation(degrees((page.getRotation().angle + row.turn) % 360));
    if (font)
      page.drawText(String(i + 1), {
        x: 20,
        y: 18,
        font,
        size: 10,
        color: rgb(0.25, 0.25, 0.25),
      });
  }
  return output.save({ useObjectStreams: true });
}
