import { useRef, useState } from "react";

export const studioScreens = [
  ["masa", "Çalışma masası"],
  ["pdf", "PDF ve not"],
  ["kutuphane", "PDF kütüphanesi"],
  ["pomodoro", "Soru ve Pomodoro"],
  ["hedefler", "Günlük hedefler"],
  ["analiz", "Konu ve PDF analizi"],
  ["duzenleyici", "Sayfa düzenleyici"],
  ["formuller", "Formül ve ispat defteri"],
  ["ayarlar", "Ayarlar ve kısayollar"],
  ["acilis", "Açılış"],
] as const;
export type StudioScreen = (typeof studioScreens)[number][0];
type Action =
  | "workspace"
  | "library"
  | "plan"
  | "timer"
  | "settings"
  | "pages"
  | "formula"
  | "import"
  | "export";
const navigation = new Map([
  ["Bugün", "masa"],
  ["Soru & Pomodoro", "pomodoro"],
  ["Günlük Hedefler", "hedefler"],
  ["Konu & PDF Analiz", "analiz"],
  ["Kaynaklar", "kutuphane"],
  ["Ayarlar", "ayarlar"],
] as const);
const actionFor: Record<StudioScreen, [Action, string]> = {
  masa: ["workspace", "Çalışma masasına geç"],
  pdf: ["workspace", "PDF ve not alanını aç"],
  kutuphane: ["library", "PDF kütüphanesini aç"],
  pomodoro: ["timer", "Sayacı aç"],
  hedefler: ["plan", "Çalışma planını aç"],
  analiz: ["plan", "Öğrenme takibini aç"],
  duzenleyici: ["pages", "Sayfa araçlarını aç"],
  formuller: ["formula", "Formül aracını aç"],
  ayarlar: ["settings", "Görünüm ayarlarını aç"],
  acilis: ["workspace", "Atölyeyi aç"],
};

export default function StitchStudio({
  onClose,
  onAction,
}: {
  onClose: () => void;
  onAction: (action: Action) => void;
}) {
  const [screen, setScreen] = useState<StudioScreen>("masa");
  const frame = useRef<HTMLIFrameElement>(null);
  const attach = () => {
    const inner = frame.current?.contentDocument;
    if (!inner) return;
    inner.addEventListener("click", (event) => {
      const target = (event.target as Element | null)?.closest("a,button");
      if (!target) return;
      const label = (
        target.getAttribute("aria-label") ||
        target.textContent ||
        ""
      )
        .trim()
        .replace(/\s+/g, " ");
      const tab = [...navigation].find(
        ([title]) => label === title || label.endsWith(" " + title),
      );
      if (tab) {
        event.preventDefault();
        setScreen(tab[1]);
        return;
      }
      if (
        ["PDF ekle", "PDF aç", "Dosya Ekle"].some((title) =>
          label.endsWith(title),
        )
      ) {
        event.preventDefault();
        onAction("import");
      } else if (label.endsWith("PDF dışa aktar")) {
        event.preventDefault();
        onAction("export");
      } else if (target.matches("a")) event.preventDefault();
    });
  };
  return (
    <section className="stitch-studio" aria-label="Stitch ekranları">
      <header>
        <img src="./stitch/simge.jpg" alt="" />
        <select
          aria-label="Tasarım ekranı"
          value={screen}
          onChange={(e) => setScreen(e.target.value as StudioScreen)}
        >
          {studioScreens.map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
        <span>Stitch tasarımı</span>
        <button onClick={() => onAction(actionFor[screen][0])}>
          {actionFor[screen][1]}
        </button>
        <button onClick={onClose}>Kapat</button>
      </header>
      <iframe
        key={screen}
        ref={frame}
        onLoad={attach}
        title={studioScreens.find(([id]) => id === screen)?.[1]}
        sandbox="allow-same-origin"
        src={`./stitch/${screen}.html`}
      />
    </section>
  );
}
