export function interpretFormula(
  raw: string,
  chemistry = false,
  openCarbon = false,
) {
  const compact = raw
    .replace(/\s+/g, "")
    .replace(/_\{(\d+)\}|_(\d+)/g, "$1$2")
    .replace(/\\(?:longrightarrow|rightarrow|to)\s*/g, "->");
  const corrected =
    chemistry && openCarbon
      ? compact.replace(
          /^6[0Oo]([0Oo])2(?=\+6[Hh]2[Oo0](?:$|->))/,
          (_match, oxygen: string) => "6C" + oxygen + "2",
        )
      : compact;
  const normalized = corrected
    .split(/(->|\+)/)
    .map((token) => {
      if (!chemistry && !/[CHch]/.test(token)) return token;
      return token
        .replace(/^(\d*)[Cc][Oo0]2$/, "$1CO2")
        .replace(/^(\d*)[Hh]2[Oo0]$/, "$1H2O")
        .replace(/^(\d*)[Oo0]2$/, "$1O2")
        .replace(/^(\d*)[Cc]6[Hh]12[Oo0]6$/, "$1C6H12O6");
    })
    .join("");
  // Restrict chemistry conversion to complete molecular expressions.
  const elements =
    "(?:Cl|Na|Mg|Al|Si|Ca|Fe|Cu|Zn|Br|Ag|Ba|Li|He|Ne|Ar|K|I|F|P|S|H|B|C|N|O)";
  const molecule = new RegExp("^(?:\\d+)?(?:" + elements + "\\d*)+$");
  const parts = normalized.split(/->|\+/);
  const chemical =
    parts.every((p) => molecule.test(p)) &&
    /[A-Z]/.test(normalized) &&
    (chemistry || /CO2|H2O|NaCl|C6H12O6/.test(normalized));
  if (chemical) {
    const spaced = normalized.replace(/\+/g, " + ").replace(/->/g, " -> ");
    const photosynthesis =
      /^(?:6CO2\+6H2O|6H2O\+6CO2)(?:->(?:C6H12O6\+6O2|6O2\+C6H12O6))?$/.test(
        normalized,
      );
    return {
      latex: "\\ce{" + spaced + "}",
      label: photosynthesis
        ? normalized.includes("->")
          ? "Fotosentez denklemi"
          : "Fotosentezin girenleri"
        : normalized.includes("->")
          ? "Kimyasal tepkime"
          : "Kimyasal ifade",
    };
  }
  const label = raw.includes("=")
    ? "Denklem"
    : raw.includes("\\sqrt")
      ? "Köklü ifade"
      : raw.includes("\\frac")
        ? "Kesir"
        : raw.includes("^")
          ? "Üslü ifade"
          : /^\s*\d+\s*$/.test(raw)
            ? "Sayı"
            : "Matematiksel ifade";
  return { latex: raw, label };
}
export async function numericFormula(latex: string) {
  if (latex.length > 120) return null;
  let input = latex
    .replace(/\s+/g, "")
    .replace(/\\(?:times|cdot)/g, "*")
    .replace(/\\div/g, "/")
    .replace(/\\(?:left|right)/g, "");
  for (let i = 0; i < 10; i++) {
    const next = input
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "(($1)/($2))")
      .replace(/\\sqrt\{([^{}]+)\}/g, "sqrt(($1))")
      .replace(/\^\{([^{}]+)\}/g, "^($1)");
    if (next === input) break;
    input = next;
  }
  if (
    !/^[0-9+*/().^\-sqrt]+$/.test(input) ||
    !/[+*/^\-]|sqrt/.test(input) ||
    /[a-z]/.test(input.replace(/sqrt/g, ""))
  )
    return null;
  // Math.js evaluates numbers and the square root only after the restricted syntax check.
  try {
    const { evaluate } = await import("mathjs");
    const result = evaluate(input);
    return typeof result === "number" && Number.isFinite(result)
      ? new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 6 }).format(
          result,
        )
      : null;
  } catch {
    return null;
  }
}
