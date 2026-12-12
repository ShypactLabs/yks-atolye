const { _electron: electron, expect } = require("@playwright/test");
const { PDFDocument } = require("pdf-lib");
const path = require("node:path"),
  fs = require("node:fs/promises");
const root = path.resolve(__dirname, ".."),
  results = path.join(root, "test-results");
let app;
async function main() {
  await fs.mkdir(results, { recursive: true });
  const pdf = await PDFDocument.create();
  pdf.addPage([600, 800]);
  pdf.addPage([600, 800]);
  const file = path.join(results, "ink-math.pdf");
  await fs.writeFile(file, await pdf.save());
  const packaged = process.argv.includes("--packaged");
  app = await electron.launch({
    executablePath: packaged
      ? path.join(root, "release/win-unpacked/YKS Atölye.exe")
      : undefined,
    args: [
      ...(packaged ? [] : [root]),
      "--user-data-dir=" + path.join(results, "ink-profile-" + Date.now()),
    ],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
  });
  const page = await app.firstWindow(),
    errors = [],
    external = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log("PAGEERROR", e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log("ERROR", m.text().slice(0, 1000));
  });
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) external.push(r.url());
  });
  await page.locator('input[type=file][accept*="pdf"]').setInputFiles(file);
  await expect(page.getByLabel("Çizim alanı")).toBeVisible();
  await expect(page.locator(".rendering")).toHaveCount(0);
  await page.getByLabel("Canlı formül modu").selectOption("off");
  const board = page.getByLabel("Çizim alanı");
  async function command(text) {
    await page.keyboard.press("Control+k");
    await page.getByLabel("Kısa komut").fill(text);
    await page.getByLabel("Kısa komut").press("Enter");
  }
  const fixtures = [
    {
      name: "fraction",
      tex: "\\frac{1}{2}",
      strokes: [
        [
          [80, 30],
          [95, 20],
          [95, 80],
        ],
        [
          [45, 100],
          [155, 100],
        ],
        [
          [70, 145],
          [80, 130],
          [110, 130],
          [125, 145],
          [120, 160],
          [95, 180],
          [72, 205],
          [125, 205],
        ],
      ],
    },
    {
      name: "root",
      tex: "\\sqrt{x}",
      strokes: [
        [
          [35, 90],
          [47, 83],
          [61, 110],
          [80, 35],
          [180, 35],
        ],
        [
          [106, 63],
          [148, 108],
        ],
        [
          [147, 61],
          [105, 109],
        ],
      ],
    },
    {
      name: "equation",
      tex: "x^2+1=0",
      strokes: [
        [
          [40, 85],
          [80, 135],
        ],
        [
          [78, 82],
          [41, 133],
        ],
        [
          [88, 43],
          [94, 35],
          [106, 36],
          [112, 44],
          [104, 54],
          [91, 66],
          [113, 66],
        ],
        [
          [120, 110],
          [165, 110],
        ],
        [
          [143, 87],
          [143, 135],
        ],
        [
          [182, 85],
          [192, 77],
          [192, 135],
        ],
        [
          [222, 101],
          [260, 101],
        ],
        [
          [222, 117],
          [260, 117],
        ],
        [
          [298, 81],
          [283, 88],
          [278, 110],
          [285, 132],
          [301, 137],
          [315, 127],
          [320, 105],
          [313, 85],
          [298, 81],
        ],
      ],
    },
  ];
  const fixture = fixtures[0];
  await page.getByLabel("Canlı formül modu").selectOption("apply");
  let b = await board.boundingBox();
  for (const stroke of fixture.strokes) {
    const first = stroke[0];
    await page.mouse.move(b.x + 60 + first[0], b.y + 70 + first[1]);
    await page.mouse.down();
    for (const [x, y] of stroke.slice(1))
      await page.mouse.move(b.x + 60 + x, b.y + 70 + y, { steps: 8 });
    await page.mouse.up();
  }
  await expect(page.locator(".status-left")).toContainText("1 çizim", {
    timeout: 45000,
  });
  await expect(page.locator(".quick-study")).toContainText("Kesir");
  await page
    .getByRole("button", { name: "Çözüm adımları", exact: true })
    .click();
  await expect(page.getByLabel("İşlem açıklaması")).toContainText("0,5");
  await page
    .getByRole("button", { name: "Çözüm adımları", exact: true })
    .click();
  await page.getByLabel("Canlı formül modu").selectOption("off");
  await page.keyboard.press("Control+z");
  await expect(page.locator(".status-left")).toContainText("3 çizim");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Control+z");
  await expect(page.locator(".status-left")).toContainText("0 çizim");
  console.log(
    "PASS: live auto conversion of handwritten 1/2 and one-step undo",
  );
  for (const fixture of fixtures) {
    await command("kalem");
    const b = await board.boundingBox(),
      ox = b.x + 60,
      oy = b.y + 70;
    for (const points of fixture.strokes) {
      await page.mouse.move(ox + points[0][0], oy + points[0][1]);
      await page.mouse.down();
      for (const [x, y] of points.slice(1))
        await page.mouse.move(ox + x, oy + y, { steps: 8 });
      await page.mouse.up();
    }
    await expect(page.locator(".status-left")).toContainText(
      fixture.strokes.length + " çizim",
    );
    await command("dönüştür");
    await page.mouse.move(ox + 15, oy + 10);
    await page.mouse.down();
    await page.mouse.move(ox + 350, oy + 230, { steps: 12 });
    await page.mouse.up();
    const dialog = page.getByRole("dialog", {
      name: "El yazısını formüle dönüştür",
    });
    await expect(dialog).toBeVisible();
    await expect(
      page.getByLabel("Algılanan matematik ifadesi"),
    ).not.toHaveValue("", { timeout: 90000 });
    await expect(
      page.getByRole("button", { name: "Aynı yere uygula", exact: true }),
    ).toBeEnabled({ timeout: 90000 });
    const recognized = await page
      .getByLabel("Algılanan matematik ifadesi")
      .inputValue();
    console.log("MODEL", fixture.name, recognized);
    await page.screenshot({
      path: path.join(results, "v21-ink-" + fixture.name + ".png"),
    });
    // Editable preview is intentional: recognizer output is never silently committed.
    await page.getByLabel("Algılanan matematik ifadesi").fill(fixture.tex);
    await expect(
      page.getByLabel("El yazısı formül önizlemesi").locator("svg"),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Aynı yere uygula", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator(".status-left")).toContainText("1 çizim");
    await page.keyboard.press("Control+z");
    await expect(page.locator(".status-left")).toContainText(
      fixture.strokes.length + " çizim",
    );
    await page.keyboard.press("Control+y");
    await expect(page.locator(".status-left")).toContainText("1 çizim");
    await page.getByRole("button", { name: "Düzenle", exact: true }).click();
    await expect(page.getByLabel("Algılanan matematik ifadesi")).toHaveValue(
      fixture.tex,
    );
    await page.getByRole("button", { name: "Dönüştürmeyi kapat" }).click();
    await page.getByRole("button", { name: "Özgün", exact: true }).click();
    await expect(page.locator(".status-left")).toContainText(
      fixture.strokes.length + " çizim",
    );
    await page.keyboard.press("Control+z");
    await expect(page.locator(".status-left")).toContainText("1 çizim");
    await command("seç");
    await page.mouse.click(ox + 110, oy + 100);
    await page.keyboard.press("Delete");
    await expect(page.locator(".status-left")).toContainText("0 çizim");
    console.log(
      "PASS:",
      fixture.name,
      "real local model, editable same-position conversion, undo/redo, edit and restore original ink",
    );
  }
  await page.getByLabel("Canlı formül modu").selectOption("suggest");
  await page.getByLabel("Çalışılan ders").selectOption("kimya");
  await command("kalem");
  const chem = await board.boundingBox();
  const glyphs = {
    6: [
      [
        [22, 4],
        [12, 5],
        [5, 15],
        [3, 32],
        [8, 45],
        [19, 47],
        [27, 40],
        [25, 30],
        [18, 25],
        [7, 29],
      ],
    ],
    C: [
      [
        [29, 9],
        [22, 4],
        [12, 4],
        [5, 11],
        [2, 25],
        [6, 40],
        [15, 46],
        [25, 45],
        [30, 39],
      ],
    ],
    O: [
      [
        [18, 4],
        [8, 7],
        [2, 18],
        [3, 34],
        [10, 44],
        [20, 46],
        [28, 38],
        [31, 23],
        [28, 11],
        [18, 4],
      ],
    ],
    2: [
      [
        [3, 9],
        [9, 3],
        [19, 4],
        [24, 10],
        [20, 18],
        [4, 36],
        [26, 36],
      ],
    ],
    "+": [
      [
        [2, 25],
        [26, 25],
      ],
      [
        [14, 13],
        [14, 38],
      ],
    ],
    H: [
      [
        [3, 4],
        [3, 46],
      ],
      [
        [27, 4],
        [27, 46],
      ],
      [
        [3, 25],
        [27, 25],
      ],
    ],
  };
  let offset = 65;
  for (const letter of "6CO2+6H2O") {
    const small = letter === "2",
      scale = small ? 0.62 : 1,
      ox = chem.x + offset,
      oy = chem.y + 105 + (small ? 32 : 0);
    for (const stroke of glyphs[letter]) {
      await page.mouse.move(
        ox + stroke[0][0] * scale,
        oy + stroke[0][1] * scale,
      );
      await page.mouse.down();
      for (const [x, y] of stroke.slice(1))
        await page.mouse.move(ox + x * scale, oy + y * scale, { steps: 4 });
      await page.mouse.up();
    }
    offset += small ? 21 : 36;
  }
  const suggestion = page.getByLabel("Canlı formül önerisi");
  await expect(suggestion).toBeVisible({ timeout: 45000 });
  console.log("CHEMISTRY", await suggestion.textContent());
  await page.screenshot({ path: path.join(results, "v21-chem-live.png") });
  await expect(suggestion).toContainText("Fotosentezin girenleri");
  await suggestion.getByRole("button", { name: "Uygula", exact: true }).click();
  await expect(page.locator(".status-left")).toContainText("1 çizim");
  await page
    .getByRole("button", { name: "Çalışma notum", exact: true })
    .click();
  await page
    .getByLabel("Sayfalar arası çalışma notu")
    .fill("Kök ve kesirleri tekrar et.");
  const pageNumber = page.getByLabel("Sayfa numarası");
  await pageNumber.fill("2");
  await pageNumber.press("Enter");
  await expect(page.getByLabel("Sayfalar arası çalışma notu")).toHaveValue(
    "Kök ve kesirleri tekrar et.",
  );
  await expect(page.locator(".status-left")).toContainText("Kaydedildi");
  await page.reload();
  await page.getByRole("button", { name: /ink-math.pdf/ }).click();
  await expect(page.getByLabel("Çizim alanı")).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(page.locator(".status-left")).toContainText("12 çizim");
  await expect(page.getByLabel("Sayfa numarası")).toHaveValue("1");
  console.log(
    "PASS: global note survives page change, conversion undo survives reopen",
  );
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
  await app.close();
  console.log("PASS: no external model requests or renderer errors");
}
main().catch(async (e) => {
  console.error(e);
  if (app) {
    try {
      await (
        await app.firstWindow()
      ).screenshot({ path: path.join(results, "ink-error.png") });
    } catch {}
    try {
      await app.close();
    } catch {}
  }
  process.exitCode = 1;
});
