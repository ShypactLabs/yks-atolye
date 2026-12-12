import { useState } from "react";
import {
  PenLine,
  Highlighter,
  Eraser,
  Minus,
  Square,
  Circle,
  Hand,
  ChevronDown,
  Check,
  MousePointer2,
  Plus,
} from "lucide-react";
import type { Tool } from "./types";
const primary = [
  { id: "pen", name: "Kalem", key: "P", icon: PenLine },
  { id: "highlighter", name: "Fosforlu kalem", key: "H", icon: Highlighter },
  { id: "eraser", name: "Silgi", key: "E", icon: Eraser },
] as const;
const shapes = [
  { id: "line", name: "Düz çizgi", key: "L", icon: Minus },
  { id: "rect", name: "Dikdörtgen", key: "R", icon: Square },
  { id: "ellipse", name: "Elips", key: "O", icon: Circle },
  { id: "arrow", name: "Ok", key: "A", icon: Minus },
  { id: "doubleArrow", name: "Çift ok", key: "", icon: Minus },
  { id: "triangle", name: "Üçgen", key: "T", icon: Square },
  { id: "rightTriangle", name: "Dik üçgen", key: "", icon: Square },
  { id: "diamond", name: "Eşkenar dörtgen", key: "", icon: Square },
  { id: "trapezoid", name: "Yamuk", key: "", icon: Square },
  { id: "hexagon", name: "Altıgen", key: "", icon: Circle },
  { id: "axes", name: "Eksen", key: "", icon: Plus },
  { id: "angle", name: "Açı", key: "", icon: Minus },
  { id: "spring", name: "Yay", key: "", icon: Minus },
  { id: "resistor", name: "Direnç", key: "", icon: Minus },
  { id: "lens", name: "Mercek", key: "", icon: Circle },
  { id: "venn", name: "Venn", key: "", icon: Circle },
] as const;
export default function ToolStrip({
  tool,
  onChange,
}: {
  tool: Tool;
  onChange: (tool: Tool) => void;
}) {
  const [open, setOpen] = useState(false),
    shape = shapes.find((s) => s.id === tool),
    ShapeIcon = shape?.icon || Square;
  return (
    <div className="drawing-tools">
      <button
        className={`drawing-tool ${tool === "select" ? "active" : ""}`}
        onClick={() => onChange("select")}
        aria-label="Seç (S)"
        title="Seç, taşı, boyutlandır (S)"
      >
        <MousePointer2 size={19} />
        <span>Seç</span>
      </button>
      {primary.map((t) => (
        <button
          key={t.id}
          className={`drawing-tool ${tool === t.id ? "active" : ""}`}
          onClick={() => onChange(t.id)}
          title={`${t.name} (${t.key})`}
          aria-label={`${t.id === "eraser" ? "Çizgi silgisi" : t.name} (${t.key})`}
          aria-pressed={tool === t.id}
        >
          <t.icon size={19} />
          <span>{t.name}</span>
        </button>
      ))}
      <div className="shape-control">
        <button
          className={`drawing-tool ${shape ? "active" : ""}`}
          onClick={() => setOpen((v) => !v)}
          aria-label="Şekiller"
          aria-expanded={open}
        >
          <ShapeIcon size={19} />
          <span>{shape?.name || "Şekil"}</span>
          <ChevronDown size={12} />
        </button>
        {open && (
          <>
            <div className="shape-dismiss" onClick={() => setOpen(false)} />
            <div className="shape-menu">
              {shapes.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    onChange(s.id);
                    setOpen(false);
                  }}
                  aria-label={s.key ? `${s.name} (${s.key})` : s.name}
                >
                  <s.icon size={17} />
                  <span>{s.name}</span>
                  <kbd>{s.key}</kbd>
                  {tool === s.id && <Check size={13} />}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <button
        className={`drawing-tool ${tool === "hand" ? "active" : ""}`}
        onClick={() => onChange("hand")}
        title="Sayfayı taşı (V)"
        aria-label="Sayfayı taşı (V)"
        aria-pressed={tool === "hand"}
      >
        <Hand size={19} />
        <span>Taşı</span>
      </button>
    </div>
  );
}
