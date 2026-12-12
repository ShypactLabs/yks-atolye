import { loadStamp } from "./drawing";
const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
export async function svgPng(svg: string, width: number, height: number) {
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * 3);
  canvas.height = Math.ceil(height * 3);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(3, 3);
  ctx.drawImage(image, 0, 0, width, height);
  const data = canvas.toDataURL("image/png");
  await loadStamp(data);
  return data;
}
let engine: Promise<(text: string) => string> | null = null;
async function mathEngine() {
  if (!engine)
    engine = (async () => {
      const [
        { mathjax },
        { TeX },
        { SVG },
        { liteAdaptor },
        { RegisterHTMLHandler },
        { AllPackages },
      ] = await Promise.all([
        import("mathjax-full/js/mathjax.js"),
        import("mathjax-full/js/input/tex.js"),
        import("mathjax-full/js/output/svg.js"),
        import("mathjax-full/js/adaptors/liteAdaptor.js"),
        import("mathjax-full/js/handlers/html.js"),
        import("mathjax-full/js/input/tex/AllPackages.js"),
      ]);
      const adaptor = liteAdaptor();
      RegisterHTMLHandler(adaptor);
      const document = mathjax.document("", {
        InputJax: new TeX({
          packages: AllPackages.filter(
            (p) => !["autoload", "require", "html"].includes(p),
          ),
          maxBuffer: 5000,
          maxMacros: 1000,
        }),
        OutputJax: new SVG({ fontCache: "local" }),
      });
      return (text: string) =>
        adaptor.outerHTML(
          adaptor.firstChild(
            document.convert(text, { display: true }),
          ) as Parameters<typeof adaptor.outerHTML>[0],
        );
    })();
  return engine;
}
export async function formulaSvg(text: string, color = "#252b38") {
  if (text.length > 2000)
    throw new Error("Formülü 2000 karakterin altında tut.");
  const compact = text.replace(/\s+/g, "");
  if (/^[0-9()+.,=×÷−+*/-]+$/.test(compact)) {
    const plain = compact
      .replace(/[*]/g, "×")
      .replace(/-/g, "−")
      .replace(/([+×÷−=])/g, " $1 ")
      .trim();
    const width = Math.max(28, plain.length * 13 + 12),
      height = 37;
    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><text x="5" y="26" fill="${esc(color)}" font-family="Segoe UI,Arial,sans-serif" font-size="23" font-weight="500">${esc(plain)}</text></svg>`,
      width,
      height,
    };
  }
  const engine = await mathEngine();
  let svg = engine(text);
  if (svg.includes("data-mjx-error"))
    throw new Error("Formül yazımını kontrol et.");
  const box = svg.match(/viewBox="([^"]+)"/);
  if (!box) throw new Error("Formül oluşturulamadı.");
  const b = box[1].split(/\s+/).map(Number),
    width = Math.max(18, (b[2] / 1000) * 22),
    height = Math.max(18, (b[3] / 1000) * 22);
  svg = svg
    .replace(/xmlns="[^"]*"/g, "")
    .replace(/width="[^"]*"/, `width="${width}"`)
    .replace(/height="[^"]*"/, `height="${height}"`)
    .replace(
      "<svg ",
      `<svg xmlns="http://www.w3.org/2000/svg" color="${color}" `,
    );
  return { svg, width, height };
}
export async function formulaStamp(text: string, color: string) {
  const r = await formulaSvg(text, color);
  return {
    image: await svgPng(r.svg, r.width + 4, r.height + 4),
    width: r.width + 4,
    height: r.height + 4,
  };
}
export async function textStamp(text: string, color: string, size = 22) {
  if (text.length > 4000)
    throw new Error(
      "Sayfa metnini 4000 karakterin altında tut. Uzun notlarını Defter’de saklayabilirsin.",
    );
  const lines: string[] = [],
    canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d")!;
  ctx.font = `${size}px Segoe UI`;
  for (const raw of text.split("\n")) {
    let line = "";
    for (const char of raw) {
      if (ctx.measureText(line + char).width > 900) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
    lines.push(line);
  }
  const width = Math.min(
      950,
      Math.max(20, ...lines.map((l) => ctx.measureText(l).width)) + 8,
    ),
    height = lines.length * size * 1.5 + 8;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g fill="${color}" font-family="Segoe UI,Arial,sans-serif" font-size="${size}">${lines.map((l, i) => `<text x="4" y="${size + 4 + i * size * 1.5}">${esc(l)}</text>`).join("")}</g></svg>`;
  return { image: await svgPng(svg, width, height), width, height };
}
export const templates: Record<string, { name: string; tex: string }[]> = {
  mat: [
    { name: "Kesir", tex: "\\frac{a}{b}" },
    { name: "Kök", tex: "\\sqrt{x}" },
    { name: "Üs", tex: "x^{2}" },
    { name: "İntegral", tex: "\\int_a^b f(x)\\,dx" },
    { name: "Türev", tex: "f'(x)" },
    { name: "Limit", tex: "\\lim_{x\\to a} f(x)" },
    { name: "Denklem", tex: "ax^2+bx+c=0" },
    { name: "Kökler", tex: "x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}" },
    { name: "Trig", tex: "\\sin^2 x+\\cos^2 x=1" },
    { name: "Mutlak", tex: "\\left|x\\right|" },
    { name: "Log", tex: "\\log_a b" },
    { name: "Vektör", tex: "\\vec{v}" },
    { name: "Matris", tex: "\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}" },
  ],
  fizik: [
    { name: "Kuvvet", tex: "\\vec{F}=m\\vec{a}" },
    { name: "Hareket", tex: "x=v_0t+\\frac{1}{2}at^2" },
    { name: "Enerji", tex: "E_k=\\frac{1}{2}mv^2" },
    { name: "İş", tex: "W=Fd\\cos\\theta" },
    { name: "Ohm", tex: "V=IR" },
    { name: "Yay", tex: "F=-kx" },
    { name: "Dalga", tex: "v=\\lambda f" },
    { name: "Basınç", tex: "P=\\frac{F}{A}" },
  ],
  kimya: [
    { name: "Tepkime", tex: "\\ce{2H2 + O2 -> 2H2O}" },
    { name: "Denge", tex: "\\ce{N2 + 3H2 <=> 2NH3}" },
    { name: "İyon", tex: "\\ce{SO4^{2-}}" },
    { name: "Mol", tex: "n=\\frac{m}{M}" },
    { name: "Gaz", tex: "PV=nRT" },
    { name: "Derişim", tex: "M=\\frac{n}{V}" },
    { name: "pH", tex: "\\mathrm{pH}=-\\log[\\mathrm{H}^+]" },
  ],
  biyo: [
    {
      name: "Çaprazlama",
      tex: "\\begin{array}{c|cc}&A&a\\\\\\hline A&AA&Aa\\\\a&Aa&aa\\end{array}",
    },
    { name: "Fotosentez", tex: "\\ce{6CO2 + 6H2O -> C6H12O6 + 6O2}" },
    { name: "Solunum", tex: "\\ce{C6H12O6 + 6O2 -> 6CO2 + 6H2O}" },
    { name: "Oran", tex: "\\frac{3}{4}:\\frac{1}{4}" },
    { name: "ATP", tex: "\\ce{ADP + P_i -> ATP}" },
  ],
  turkce: [],
};
