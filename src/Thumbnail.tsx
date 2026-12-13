import { paintPaper } from "./paper";
import { useEffect, useRef } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { drawMark, loadStamp } from "./drawing";
import type { PageData } from "./types";
export default function Thumbnail({
  pdf,
  page,
  data,
  active,
  onClick,
  night,
}: {
  pdf: PDFDocumentProxy;
  page: number;
  data?: PageData;
  active: boolean;
  onClick: () => void;
  night: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (active)
      buttonRef.current?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
      });
  }, [active]);
  const ink = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let disposed = false,
      started = false,
      task: { cancel(): void } | undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting || started) return;
        started = true;
        (async () => {
          const p = await pdf.getPage(page);
          if (disposed) return;
          const base = p.getViewport({ scale: 1 }),
            scale = 220 / base.width,
            viewport = p.getViewport({ scale });
          const buffer = document.createElement("canvas");
          buffer.width = Math.ceil(viewport.width);
          buffer.height = Math.ceil(viewport.height);
          const ctx = buffer.getContext("2d")!;
          const render = p.render({
            canvas: buffer,
            canvasContext: ctx,
            viewport,
          });
          task = render;
          await render.promise;
          if (disposed) return;
          paintPaper(buffer, data?.pattern, base.width, base.height);
          if (ref.current) {
            ref.current.width = buffer.width;
            ref.current.height = buffer.height;
            ref.current.getContext("2d")!.drawImage(buffer, 0, 0);
          }
          await Promise.all(
            (data?.marks || [])
              .filter((m) => m.image)
              .map((m) => loadStamp(m.image!)),
          );
          if (disposed) return;
          if (ink.current) {
            ink.current.width = buffer.width;
            ink.current.height = buffer.height;
            const overlay = ink.current.getContext("2d")!;
            overlay.scale(scale, scale);
            data?.marks.forEach((m) => drawMark(overlay, m, night));
          }
        })().catch(() => {});
      },
      { rootMargin: "150px" },
    );
    if (ref.current) observer.observe(ref.current);
    return () => {
      disposed = true;
      observer.disconnect();
      task?.cancel();
    };
  }, [pdf, page, data?.marks, night, data?.pattern]);
  return (
    <button
      ref={buttonRef}
      className={`thumbnail ${active ? "active" : ""}`}
      onClick={onClick}
      aria-label={`Sayfa ${page}`}
      aria-current={active ? "page" : undefined}
    >
      <div>
        <canvas ref={ref} />
        <canvas ref={ink} className="thumbnail-ink" aria-hidden="true" />
        {data?.flag && <span className={`thumb-flag ${data.flag}`} />}
      </div>
      <span>
        {String(page).padStart(2, "0")}
        {!!data?.marks.length && <i />}
      </span>
    </button>
  );
}
