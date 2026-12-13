type Mode = "parabol" | "analiz" | "trig";

export function bindFormulaLab(doc: Document, addNote: (text: string) => void) {
  if (!doc.getElementById("lab-svg")) return;
  let mode: Mode = "parabol";
  let group = "all";
  const id = (name: string) => doc.getElementById(name);
  const value = (name: string) => Number((id(name) as HTMLInputElement).value);
  const set = (name: string, text: string) => {
    const node = id(name);
    if (node) node.textContent = text;
  };
  const attrs = (name: string, properties: Record<string, number | string>) => {
    const node = id(name);
    for (const [key, val] of Object.entries(properties))
      node?.setAttribute(key, String(val));
  };
  const fixed = (n: number) => n.toFixed(2);
  const points = (
    from: number,
    to: number,
    f: (x: number) => [number, number],
  ) =>
    Array.from({ length: 33 }, (_, i) => {
      const [x, y] = f(from + ((to - from) * i) / 32);
      return (i === 0 ? "M" : "L") + fixed(x) + " " + fixed(y);
    }).join(" ");
  const render = () => {
    for (const tab of ["parabol", "analiz", "trig"]) {
      for (const prefix of ["sim-g-", "sim-ctrl-"]) {
        const node = id(prefix + tab);
        if (node) {
          node.toggleAttribute("hidden", mode !== tab);
          (node as HTMLElement).style.display = mode === tab ? "" : "none";
        }
      }
    }
    for (const tab of doc.querySelectorAll<HTMLButtonElement>("[data-sim]"))
      tab.setAttribute("aria-pressed", String(tab.dataset.sim === mode));
    if (mode === "parabol") {
      const a = value("lab-a"),
        r = value("lab-r"),
        k = value("lab-k");
      set("lab-a-val", String(a));
      set("lab-r-val", String(r));
      set("lab-k-val", String(k));
      set("lab-eq", `f(x) = ${a}(x − (${r}))² + (${k})`);
      set(
        "lab-info",
        a === 0
          ? "Sabit fonksiyon"
          : `Tepe noktası T(${r}, ${k}) · Kollar ${a > 0 ? "yukarı" : "aşağı"}`,
      );
      attrs("lab-path", {
        d: points(-5, 5, (x) => [
          84 + 14 * x,
          76 - 12 * (a * (x - r) ** 2 + k),
        ]),
      });
      attrs("lab-vertex", {
        cx: 84 + 14 * r,
        cy: 76 - 12 * k,
        visibility: a === 0 ? "hidden" : "visible",
      });
    } else if (mode === "analiz") {
      const x = value("analiz-x"),
        f = (u: number) => (u * u) / 5,
        slope = (2 * x) / 5;
      const map = (u: number, v: number): [number, number] => [
        28 + 22 * u,
        96 - 17 * v,
      ];
      const [cx, cy] = map(x, f(x));
      const [x1, y1] = map(x - 1, f(x) - slope),
        [x2, y2] = map(x + 1, f(x) + slope);
      set("lab-eq", "f(x) = x² / 5");
      set("analiz-x-val", String(x));
      set("analiz-slope", `Teğet eğimi f′(${x}) = ${fixed(slope)}`);
      set(
        "analiz-area-txt",
        `Taralı alan ∫₀^${x} f(t) dt = ${fixed(x ** 3 / 15)}`,
      );
      attrs("analiz-area", {
        d: points(0, x, (u) => map(u, f(u))) + ` L ${cx} 96 Z`,
      });
      attrs("analiz-tangent", { x1, y1, x2, y2 });
      attrs("analiz-pt", { cx, cy });
      const curve = id("sim-g-analiz")?.querySelector("path[stroke]");
      curve?.setAttribute(
        "d",
        points(0, 5, (u) => map(u, f(u))),
      );
    } else {
      const degrees = value("trig-deg"),
        r = (degrees * Math.PI) / 180;
      const x = 52 + 36 * Math.cos(r),
        y = 64 - 36 * Math.sin(r);
      const range = Math.sin(2 * r),
        end = 96 + 60 * range;
      set("lab-eq", "Birim çember · Normalize atış");
      set("trig-deg-val", degrees + "°");
      set(
        "trig-vals",
        `cos ${degrees}° = ${fixed(Math.cos(r))} · sin ${degrees}° = ${fixed(Math.sin(r))}`,
      );
      set("trig-range", `Menzil / azami menzil = ${fixed(range)}`);
      attrs("trig-rad", { x2: x, y2: y });
      attrs("trig-sin", { x1: x, y1: y, x2: x, y2: 64 });
      attrs("trig-dot", { cx: x, cy: y });
      attrs("trig-proj", {
        d: `M 96 96 Q ${(96 + end) / 2} ${96 - 70 * Math.sin(r) ** 2} ${end} 96`,
      });
    }
  };
  const search = id("notebook-search") as HTMLInputElement | null;
  const filter = () => {
    const query = search?.value.toLocaleLowerCase("tr").trim() || "";
    for (const card of doc.querySelectorAll<HTMLElement>(
      "#notebook-grid > article",
    )) {
      const matchesGroup =
        group === "all" ||
        Object.values(card.dataset).some((v) =>
          v?.split(/\s+/).includes(group),
        );
      card.hidden =
        !matchesGroup ||
        !(card.textContent || "").toLocaleLowerCase("tr").includes(query);
    }
  };
  doc.addEventListener("input", (event) => {
    const target = event.target as HTMLInputElement;
    if (target === search) filter();
    else if (
      ["lab-a", "lab-r", "lab-k", "analiz-x", "trig-deg"].includes(target.id)
    )
      render();
  });
  doc.addEventListener("click", (event) => {
    const node = (event.target as Element | null)?.closest<HTMLButtonElement>(
      "button",
    );
    if (!node) return;
    const { sim, group: nextGroup, jumpSearch, answer } = node.dataset;
    if (sim === "parabol" || sim === "analiz" || sim === "trig") {
      mode = sim;
      render();
    } else if (nextGroup) {
      group = nextGroup;
      for (const tab of doc.querySelectorAll<HTMLElement>("button[data-group]"))
        tab.setAttribute("aria-pressed", String(tab === node));
      filter();
    } else if (jumpSearch && search) {
      group = "all";
      search.value = jumpSearch;
      filter();
      search.focus();
    } else if (answer) {
      let result = node.nextElementSibling as HTMLElement | null;
      if (!result || result.dataset.solution !== "true") {
        result = doc.createElement("p");
        result.dataset.solution = "true";
        result.textContent = answer;
        node.after(result);
      } else result.hidden = !result.hidden;
      node.setAttribute("aria-expanded", String(!result.hidden));
    } else if (node.textContent?.includes("PDF Notuna Aktar")) {
      const card = node.closest("article");
      const heading = card?.querySelector("h3,h2")?.textContent?.trim();
      const solution =
        card?.querySelector<HTMLElement>("[data-answer]")?.dataset.answer;
      if (heading) addNote([heading, solution].filter(Boolean).join("\n\n"));
    }
  });
  render();
}
