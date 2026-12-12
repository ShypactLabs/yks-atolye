import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Moon, Sun, Sunset, X, RotateCcw, Check, Eye } from "lucide-react";

export type Appearance = {
  theme: "dark" | "warm" | "sand";
  paper: "night" | "cream" | "original";
  brightness: number;
  contrast: number;
  warmth: number;
  size: "normal" | "large";
};
export const defaultAppearance: Appearance = {
  theme: "dark",
  paper: "night",
  brightness: 0.9,
  contrast: 1,
  warmth: 0.12,
  size: "large",
};
const clamp = (n: unknown, min: number, max: number, fallback: number) =>
  typeof n === "number" && Number.isFinite(n)
    ? Math.min(max, Math.max(min, n))
    : fallback;
export function normalizeAppearance(value: unknown): Appearance {
  const v =
    value && typeof value === "object" ? (value as Partial<Appearance>) : {};
  return {
    theme: ["dark", "warm", "sand"].includes(v.theme!) ? v.theme! : "dark",
    paper: ["night", "cream", "original"].includes(v.paper!)
      ? v.paper!
      : "night",
    brightness: clamp(v.brightness, 0.55, 1.1, 0.9),
    contrast: clamp(v.contrast, 0.75, 1.3, 1),
    warmth: clamp(v.warmth, 0, 0.6, 0.12),
    size: v.size === "normal" ? "normal" : "large",
  };
}
export function useAppearance() {
  const [appearance, setAppearance] = useState<Appearance>(() => {
    try {
      return normalizeAppearance(
        JSON.parse(localStorage.getItem("atolye-appearance") || "null"),
      );
    } catch {
      return { ...defaultAppearance };
    }
  });
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let disposed = false;
    (async () => {
      try {
        const saved = await window.desktop?.getAppearance?.();
        if (saved && !disposed) setAppearance(normalizeAppearance(saved));
      } finally {
        if (!disposed) setLoaded(true);
      }
    })().catch(() => {});
    return () => {
      disposed = true;
    };
  }, []);
  useEffect(() => {
    if (!loaded) return;
    localStorage.setItem("atolye-appearance", JSON.stringify(appearance));
    const timer = setTimeout(() => {
      window.desktop?.setAppearance?.(appearance).catch(() => {});
    }, 120);
    return () => clearTimeout(timer);
  }, [appearance, loaded]);
  return [appearance, setAppearance] as const;
}
export function appearanceStyle(a: Appearance): CSSProperties {
  const filter =
    a.paper === "night"
      ? `invert(0.92) hue-rotate(180deg) sepia(${a.warmth}) contrast(${a.contrast}) brightness(${a.brightness})`
      : a.paper === "cream"
        ? `sepia(${0.3 + a.warmth * 0.65}) saturate(.7) contrast(${a.contrast * 0.96}) brightness(${a.brightness})`
        : "none";
  return {
    "--page-filter": filter,
    "--ink-filter": "none",
    "--ink-blend": a.paper === "night" ? "screen" : "multiply",
  } as CSSProperties;
}
const presets = [
  {
    id: "dark",
    icon: Moon,
    name: "Gece",
    description: "Koyu arayüz · koyu sayfa",
    appearance: { ...defaultAppearance },
  },
  {
    id: "warm",
    icon: Sunset,
    name: "Sıcak",
    description: "Koyu arayüz · krem sayfa",
    appearance: {
      ...defaultAppearance,
      theme: "warm",
      paper: "cream",
      brightness: 0.93,
      warmth: 0.22,
    } as Appearance,
  },
  {
    id: "sand",
    icon: Sun,
    name: "Krem",
    description: "Açık krem · krem sayfa",
    appearance: {
      ...defaultAppearance,
      theme: "sand",
      paper: "cream",
      brightness: 0.97,
      warmth: 0.16,
    } as Appearance,
  },
];
export default function ComfortPanel({
  value,
  onChange,
  onClose,
}: {
  value: Appearance;
  onChange: (a: Appearance) => void;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current
      ?.querySelector<HTMLButtonElement>("header button")
      ?.focus({ preventScroll: true });
    return () => {
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  const patch = (p: Partial<Appearance>) => onChange({ ...value, ...p });
  return (
    <div className="comfort-backdrop" onClick={onClose}>
      <section
        ref={panelRef}
        className="comfort-panel"
        onKeyDown={(e) => {
          if (e.key !== "Tab") return;
          const all = [
            ...e.currentTarget.querySelectorAll<HTMLElement>(
              "button:not(:disabled), input:not(:disabled)",
            ),
          ];
          const first = all[0],
            last = all.at(-1);
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last?.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first?.focus();
          }
        }}
        role="dialog"
        aria-modal="true"
        aria-label="Görünüm ve okuma ayarları"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <span className="eyebrow">SANA GÖRE BİR MASA</span>
            <h2>
              <Eye size={21} /> Görünüm ve okuma
            </h2>
          </div>
          <button
            className="icon-button"
            onClick={onClose}
            aria-label="Görünüm ayarlarını kapat"
          >
            <X size={20} />
          </button>
        </header>
        <p className="comfort-intro">
          Ayarları değiştirirken sayfadaki sonucu anında görebilirsin.
        </p>
        <div className="appearance-presets">
          {presets.map((p) => (
            <button
              key={p.id}
              className={value.theme === p.id ? "selected" : ""}
              aria-pressed={value.theme === p.id}
              onClick={() => onChange({ ...p.appearance, size: value.size })}
              aria-label={`${p.name} görünümü`}
            >
              <p.icon size={22} />
              <strong>{p.name}</strong>
              <small>{p.description}</small>
              {value.theme === p.id && (
                <Check size={13} className="preset-check" />
              )}
            </button>
          ))}
        </div>
        <div className="comfort-section">
          <h3>PDF sayfası</h3>
          <div className="segmented">
            {(
              [
                ["night", "Koyu"],
                ["cream", "Krem"],
                ["original", "Özgün"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => patch({ paper: id })}
                aria-pressed={value.paper === id}
                className={value.paper === id ? "active" : ""}
              >
                {label}
              </button>
            ))}
          </div>
          <div className={value.paper === "original" ? "sliders-disabled" : ""}>
            <label className="range-label" htmlFor="page-brightness">
              Sayfa parlaklığı{" "}
              <strong>%{Math.round(value.brightness * 100)}</strong>
            </label>
            <input
              id="page-brightness"
              aria-label="Sayfa parlaklığı"
              type="range"
              min=".55"
              max="1.1"
              step=".01"
              value={value.brightness}
              disabled={value.paper === "original"}
              onChange={(e) => patch({ brightness: +e.target.value })}
            />
            <label className="range-label" htmlFor="page-contrast">
              Metin kontrastı{" "}
              <strong>%{Math.round(value.contrast * 100)}</strong>
            </label>
            <input
              id="page-contrast"
              aria-label="Metin kontrastı"
              type="range"
              min=".75"
              max="1.3"
              step=".01"
              value={value.contrast}
              disabled={value.paper === "original"}
              onChange={(e) => patch({ contrast: +e.target.value })}
            />
            <label className="range-label" htmlFor="page-warmth">
              Renk sıcaklığı <strong>%{Math.round(value.warmth * 100)}</strong>
            </label>
            <input
              id="page-warmth"
              aria-label="Renk sıcaklığı"
              type="range"
              min="0"
              max=".6"
              step=".01"
              value={value.warmth}
              disabled={value.paper === "original"}
              onChange={(e) => patch({ warmth: +e.target.value })}
            />
          </div>
          <p className="comfort-hint">
            Koyu görünüm renkli şekilleri de dönüştürür. Renkleri karşılaştırmak
            için “Özgün” seçeneğini kullan. PDF çıktısı özgün renklerde kalır.
          </p>
        </div>
        <div className="comfort-section">
          <h3>Kontrollerin boyutu</h3>
          <div className="segmented">
            <button
              onClick={() => patch({ size: "normal" })}
              className={value.size === "normal" ? "active" : ""}
              aria-pressed={value.size === "normal"}
            >
              Normal
            </button>
            <button
              onClick={() => patch({ size: "large" })}
              className={value.size === "large" ? "active" : ""}
              aria-pressed={value.size === "large"}
            >
              Büyük ve okunaklı
            </button>
          </div>
        </div>
        <footer>
          <button
            className="text-button"
            onClick={() => onChange({ ...defaultAppearance })}
          >
            <RotateCcw size={15} /> Başlangıç ayarları
          </button>
          <button className="button primary" onClick={onClose}>
            Tamam <Check size={16} />
          </button>
        </footer>
        <p className="comfort-saved">
          <Check size={13} /> Tercihlerin sonraki açılışta da korunur.
        </p>
      </section>
    </div>
  );
}
