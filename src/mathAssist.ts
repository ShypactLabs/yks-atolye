import { interpretFormula, numericFormula } from "./liveFormula";
export type Reading = { text: string; score: number; complete: boolean };
export function rankReadings(
  readings: Reading[],
  chemistry = false,
  openCarbon = false,
  plusCount = 0,
) {
  const seen = new Set<string>();
  return readings
    .flatMap((reading) => {
      const { latex, label } = interpretFormula(
        reading.text,
        chemistry,
        openCarbon,
      );
      let depth = 0;
      for (const c of latex) {
        if (c === "{") depth++;
        if (c === "}" && --depth < 0) return [];
      }
      const key = latex.replace(/\s+/g, "");
      if (
        depth ||
        !/[0-9a-z]/i.test(key) ||
        /[+=^*/_\-]$/.test(key) ||
        (plusCount > 0 && (key.match(/\+/g) || []).length !== plusCount) ||
        seen.has(key)
      )
        return [];
      seen.add(key);
      return [
        { latex, label, score: reading.score, complete: reading.complete },
      ];
    })
    .sort((a, b) => {
      const rank = (c: { score: number; label: string; complete: boolean }) =>
        c.score +
        (c.complete ? 0 : -1) +
        (chemistry && c.label.startsWith("Fotosentez") ? 0.18 : 0);
      return rank(b) - rank(a);
    });
}
export function canAutoApply(
  first: ReturnType<typeof rankReadings>[number],
  second: ReturnType<typeof rankReadings>[number] | undefined,
  inkCount: number,
) {
  if (!first.complete || first.score < -0.72) return false;
  if (second && first.score - second.score < 0.1) return false;
  return (
    (/\\(?:frac|sqrt|times|div|cdot)|[=+^*/]/.test(first.latex) &&
      (!first.latex.startsWith("\\ce") || first.score > -0.3)) ||
    (inkCount >= 2 && /^\d{2,}$/.test(first.latex.replace(/\s/g, "")))
  );
}

export type Explanation = { title: string; steps: string[]; result: string };
const display = (x: number) =>
  new Intl.NumberFormat("tr-TR", {
    maximumFractionDigits: 8,
    useGrouping: false,
  }).format(Math.abs(x) < 1e-12 ? 0 : x);
type Poly = [number, number, number]; // constant, x, x²
function add(a: Poly, b: Poly, f = 1): Poly {
  return [a[0] + f * b[0], a[1] + f * b[1], a[2] + f * b[2]];
}
function multiply(a: Poly, b: Poly): Poly | null {
  if (
    Math.abs(a[2] * b[2]) > 1e-10 ||
    Math.abs(a[2] * b[1] + a[1] * b[2]) > 1e-10
  )
    return null;
  return [
    a[0] * b[0],
    a[0] * b[1] + a[1] * b[0],
    a[0] * b[2] + a[1] * b[1] + a[2] * b[0],
  ];
}
type EquationNode = {
  type: string;
  value?: unknown;
  name?: string;
  op?: string;
  args?: EquationNode[];
  content?: EquationNode;
};
function polynomial(node: EquationNode): Poly | null {
  if (node.type === "ParenthesisNode" && node.content)
    return polynomial(node.content);
  if (
    node.type === "ConstantNode" &&
    typeof node.value === "number" &&
    Number.isFinite(node.value)
  )
    return [node.value, 0, 0];
  if (node.type === "SymbolNode" && node.name === "x") return [0, 1, 0];
  if (node.type !== "OperatorNode" || !node.args?.length) return null;
  const left = polynomial(node.args[0]);
  if (!left) return null;
  if (node.args.length === 1)
    return node.op === "-"
      ? add([0, 0, 0], left, -1)
      : node.op === "+"
        ? left
        : null;
  const right = polynomial(node.args[1]);
  if (!right) return null;
  switch (node.op) {
    case "+":
      return add(left, right);
    case "-":
      return add(left, right, -1);
    case "*":
      return multiply(left, right);
    case "/":
      return right[0] && right[1] === 0 && right[2] === 0
        ? add([0, 0, 0], left, 1 / right[0])
        : null;
    case "^":
      if (right[1] || right[2]) return null;
      if (right[0] === 0) return [1, 0, 0];
      if (right[0] === 1) return left;
      return right[0] === 2 ? multiply(left, left) : null;
    default:
      return null;
  }
}
function checkReaction(latex: string): Explanation | null {
  const match = latex.match(/^\\ce\{(.+)\}$/);
  if (!match || !match[1].includes("->")) return null;
  const sides = match[1].split("->");
  if (sides.length !== 2) return null;
  const counts = (side: string) => {
    const atoms = new Map<string, number>();
    for (const token of side.replace(/\s/g, "").split("+")) {
      const species = token.match(/^(\d*)([A-Z][A-Za-z0-9]*)$/);
      if (!species) return null;
      const coefficient = Number(species[1] || 1);
      const elements = [...species[2].matchAll(/[A-Z][a-z]?\d*/g)];
      if (
        elements.map((e) => e[0]).join("") !== species[2] ||
        coefficient < 1 ||
        coefficient > 1000
      )
        return null;
      for (const e of elements) {
        const [name, subscript] = [
          e[0].replace(/\d/g, ""),
          Number(e[0].match(/\d+$/)?.[0] || 1),
        ];
        if (subscript < 1 || subscript > 1000) return null;
        atoms.set(name, (atoms.get(name) || 0) + coefficient * subscript);
      }
    }
    return atoms;
  };
  const left = counts(sides[0]),
    right = counts(sides[1]);
  if (!left || !right) return null;
  const names = [...new Set([...left.keys(), ...right.keys()])].sort();
  return {
    title: "Atom sayımı",
    steps: names.map(
      (name) =>
        name +
        " · giren " +
        (left.get(name) || 0) +
        ", ürün " +
        (right.get(name) || 0),
    ),
    result: names.every((name) => left.get(name) === right.get(name))
      ? "Atom sayıları dengeli."
      : "Atom sayıları eşit değil.",
  };
}

export async function explainExpression(
  latex: string,
): Promise<Explanation | null> {
  if (latex.length > 140) return null;
  if (latex.startsWith("\\ce")) return checkReaction(latex);
  let src = latex
    .replace(/\s+/g, "")
    .replace(/\\(?:times|cdot)/g, "*")
    .replace(/\\div/g, "/")
    .replace(/\\(?:left|right)/g, "");
  if (!src.includes("=")) {
    const value = await numericFormula(latex);
    return value === null
      ? null
      : {
          title: "Sayısal işlem",
          result: "Sonuç: " + value,
          steps: [
            "Varsa parantezleri ve kesir içlerini değerlendir.",
            "Kök ve üsleri, ardından çarpma/bölme ve toplama/çıkarma işlemlerini uygula.",
          ],
        };
  }
  for (let i = 0; i < 8; i++) {
    const next = src
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "(($1)/($2))")
      .replace(/\^\{([^{}]+)\}/g, "^($1)");
    if (next === src) break;
    src = next;
  }
  if (!/^[x0-9+*/().^=\-]+$/.test(src) || src.split("=").length !== 2)
    return null;
  try {
    const { parse } = await import("mathjs"),
      [lhs, rhs] = src.split("=");
    const l = polynomial(parse(lhs) as unknown as EquationNode),
      r = polynomial(parse(rhs) as unknown as EquationNode);
    if (!l || !r) return null;
    const [c, b, a] = add(l, r, -1).map((n) => (Math.abs(n) < 1e-12 ? 0 : n));
    if (![a, b, c].every(Number.isFinite)) return null;
    if (!a && !b)
      return {
        title: "Sabit eşitlik",
        steps: ["İki tarafı aynı tarafa al: " + display(c) + " = 0."],
        result: c === 0 ? "Eşitlik özdeşliktir." : "Çözüm yok.",
      };
    if (!a)
      return {
        title: "Birinci derece denklem",
        steps: [
          display(b) + "x = " + display(-c),
          "İki tarafı " + display(b) + " ile böl.",
        ],
        result: "x = " + display(-c / b),
      };
    const d = b * b - 4 * a * c;
    if (!Number.isFinite(d)) return null;
    const steps = [
      "Bir tarafa topla: a = " +
        display(a) +
        ", b = " +
        display(b) +
        ", c = " +
        display(c),
      "Δ = b² − 4ac = " + display(d),
    ];
    if (d < -1e-12)
      return { title: "İkinci derece denklem", steps, result: "Reel kök yok." };
    if (d <= 1e-12)
      return {
        title: "İkinci derece denklem",
        steps,
        result: "Çift katlı kök: x = " + display(-b / (2 * a)),
      };
    const q = -0.5 * (b + Math.sign(b || 1) * Math.sqrt(d));
    const roots = [q / a, c / q].sort((p, q) => p - q);
    if (!roots.every(Number.isFinite)) return null;
    return {
      title: "İkinci derece denklem",
      steps: [...steps, "x = (−b ± √Δ) / (2a)"],
      result: "x₁ = " + display(roots[0]) + " · x₂ = " + display(roots[1]),
    };
  } catch {
    return null;
  }
}
