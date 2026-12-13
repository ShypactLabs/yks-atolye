import { useState, useRef, useEffect } from "react";
import { patterns, sizes } from "./paper";
import type { Pattern } from "./types";
export type PaperChoice = {
  mode: "new" | "append" | "change";
  pattern: Pattern;
  size: readonly [number, number];
  count: number;
  title: string;
};
export function PaperDialog({
  mode,
  pattern,
  close,
  apply,
}: {
  mode: PaperChoice["mode"];
  pattern?: Pattern;
  close: () => void;
  apply: (v: PaperChoice) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [style, setStyle] = useState<Pattern>(
    mode === "change"
      ? pattern || "blank"
      : (["dots", "grid", "lines", "blank"] as const)[
          Number(localStorage.getItem("studio-paper") ?? 3)
        ] || "blank",
  );
  const [format, setFormat] = useState<keyof typeof sizes>("A4");
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="leaf-dialog"
      onCancel={close}
      aria-label="Kâğıt ayarları"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          apply({
            mode,
            pattern: style,
            size: sizes[format],
            count: Number(d.get("count") || 1),
            title: String(d.get("title") || "").trim() || "Defter",
          });
        }}
      >
        <strong>
          {mode === "new"
            ? "Yeni defter"
            : mode === "append"
              ? "Belgenin sonuna ekle"
              : "Bu sayfanın kâğıdı"}
        </strong>
        {mode === "new" && (
          <label>
            Defter adı
            <input
              name="title"
              maxLength={75}
              defaultValue={"Defter " + new Date().toLocaleDateString("tr-TR")}
              autoFocus
              onFocus={(e) => e.target.select()}
            />
          </label>
        )}
        <div>
          {Object.entries(patterns).map(([k, v]) => (
            <button
              type="button"
              key={k}
              aria-pressed={style === k}
              onClick={() => setStyle(k as Pattern)}
            >
              <span data-sheet={k} />
              {v}
            </button>
          ))}
        </div>
        {mode !== "change" && (
          <div>
            <label>
              Boyut
              <select
                aria-label="Boyut"
                value={format}
                onChange={(e) =>
                  setFormat(e.target.value as keyof typeof sizes)
                }
              >
                {Object.keys(sizes).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Sayfa sayısı
              <input
                required
                name="count"
                type="number"
                min="1"
                max="100"
                defaultValue="1"
              />
            </label>
          </div>
        )}
        <small>
          Orijinal PDF korunur. Çizgiler ve kâğıt deseni dışa aktarılan kopyada
          görünür.
        </small>
        <footer>
          <button type="button" onClick={close}>
            Vazgeç
          </button>
          <button type="submit">
            {mode === "new"
              ? "Defteri aç"
              : mode === "append"
                ? "Sayfa ekle"
                : "Uygula"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
