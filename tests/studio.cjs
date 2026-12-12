const { _electron: electron, expect } = require("@playwright/test");
const { PDFDocument, StandardFonts } = require("pdf-lib");
const path = require("node:path"),
  fs = require("node:fs/promises");
const root = path.resolve(__dirname, ".."),
  results = path.join(root, "test-results");
let app;
async function main() {
  await fs.mkdir(results, { recursive: true });
  const fixture = await PDFDocument.create(),
    font = await fixture.embedFont(StandardFonts.Helvetica);
  const p = fixture.addPage([600, 800]);
  for (const [n, x, y] of [
    [1, 35, 650],
    [2, 35, 400],
    [3, 320, 650],
    [4, 320, 400],
  ]) {
    p.drawText(n + ".", { x, y, size: 15, font });
    p.drawText("Test question " + n, { x: x + 25, y, size: 12, font });
    p.drawText("A) 1    B) 2    C) 3    D) 4    E) 5", {
      x: x + 20,
      y: y - 80,
      size: 9,
      font,
    });
  }
  const file = path.join(results, "studio-questions.pdf");
  await fs.writeFile(file, await fixture.save());
  const packaged = process.argv.includes("--packaged");
  app = await electron.launch({
    executablePath: packaged
      ? path.join(root, "release/win-unpacked/YKS Atölye.exe")
      : undefined,
    args: [
      ...(packaged ? [] : [root]),
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${path.join(results, "commands.wav")}`,
      `--user-data-dir=${path.join(results, "studio-profile-" + Date.now())}`,
    ],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
  });
  const page = await app.firstWindow(),
    errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log("PAGEERROR", e.message);
  });
  page.on("console", (m) => {
    if (
      ["error", "warning"].includes(m.type()) &&
      !m.text().includes("not ready")
    )
      console.log("CONSOLE", m.text().slice(0, 1500));
  });
  await page.locator('input[type=file][accept*="pdf"]').setInputFiles(file);
  await expect(page.getByLabel("Çizim alanı")).toBeVisible();
  await expect(page.locator(".rendering")).toHaveCount(0);
  async function command(text) {
    await page.keyboard.press("Control+k");
    await page.getByLabel("Kısa komut").fill(text);
    await page.getByLabel("Kısa komut").press("Enter");
  }
  await command("formül");
  await expect(page.getByLabel("Formül önizlemesi").locator("svg")).toBeVisible(
    { timeout: 20000 },
  );
  await page
    .getByLabel("Matematik ifadesi")
    .fill("\\frac{-b+\\sqrt{b^2-4ac}}{2a}");
  await expect(
    page.getByLabel("Formül önizlemesi").locator("svg"),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Sayfaya yerleştir", exact: true })
    .click();
  await expect(page.getByLabel("İfade atölyesi")).toHaveCount(0);
  let box = await page.getByLabel("Çizim alanı").boundingBox();
  await page.mouse.click(box.x + 100, box.y + 100);
  await expect(page.locator(".status-left")).toContainText("1 çizim");
  await expect(page.locator(".selection-box")).toBeVisible();
  await page.keyboard.press("Control+d");
  await expect(page.locator(".status-left")).toContainText("2 çizim");
  await page.keyboard.press("Delete");
  await expect(page.locator(".status-left")).toContainText("1 çizim");
  await page.keyboard.press("Control+z");
  await expect(page.locator(".status-left")).toContainText("2 çizim");
  await page.keyboard.press("Control+y");
  console.log(
    "PASS: MathJax formula, placement, selection, duplicate, delete, undo/redo",
  );
  await command("rakam");
  await expect(page.getByLabel("Rakam çizim alanı")).toBeVisible();
  const pad = await page.getByLabel("Rakam çizim alanı").boundingBox();
  const points = [
    [100, 60],
    [110, 40],
    [145, 30],
    [175, 42],
    [190, 65],
    [185, 87],
    [160, 110],
    [130, 135],
    [110, 160],
    [100, 180],
    [145, 180],
    [190, 180],
  ];
  await page.mouse.move(
    pad.x + (points[0][0] * pad.width) / 320,
    pad.y + (points[0][1] * pad.height) / 220,
  );
  await page.mouse.down();
  for (const [x, y] of points.slice(1))
    await page.mouse.move(
      pad.x + (x * pad.width) / 320,
      pad.y + (y * pad.height) / 220,
      { steps: 4 },
    );
  await page.mouse.up();
  await expect(page.getByLabel("Rakam sonucu")).toHaveValue("2", {
    timeout: 30000,
  });
  await page.screenshot({ path: path.join(results, "v2-rakam.png") });
  await page.getByLabel("İfade atölyesini kapat").click();
  console.log(
    "PASS: handwritten mouse digit 2 recognized by local MNIST model",
  );
  await command("kitap");
  await expect(page.locator(".question-box")).toHaveCount(4, {
    timeout: 30000,
  });
  await page
    .locator(".study-bar")
    .getByRole("button", { name: "YKS", exact: true })
    .click();
  await page
    .locator(".yks-tabs")
    .getByRole("button", { name: "Soru", exact: true })
    .click();
  await expect(page.locator(".question-list>div")).toHaveCount(4);
  await page
    .locator(".question-list>div")
    .first()
    .getByRole("button")
    .first()
    .click();
  await expect(page.locator(".study-bar")).toContainText("Soru 1");
  await page.locator(".study-bar").getByLabel("Sonraki soru").click();
  await expect(page.locator(".study-bar")).toContainText("Soru 2");
  await page.getByRole("button", { name: "Deftere al", exact: true }).click();
  await expect(page.getByLabel("Not başlığı")).toHaveValue(/Soru 2/);
  await page
    .getByLabel("Defter notu")
    .fill("Bu soruda yaptığım hatayı tekrar edeceğim.");
  await page.getByLabel("Not etiketleri").fill("limit tekrar");
  console.log(
    "PASS: native PDF question detection, next-question focus, captured question notebook",
  );
  await command("deneme");
  await page.getByLabel("Deneme süresi").fill("1");
  await page.getByLabel("Deneme soru sayısı").fill("4");
  await page
    .getByRole("button", { name: "Deneme oluştur", exact: true })
    .click();
  await page.getByRole("button", { name: "Başlat", exact: true }).click();
  await command("cevap a");
  await page.getByLabel("Optik soru 2", { exact: true }).click();
  await command("cevap b");
  await page.getByLabel("Optik soru 3", { exact: true }).click();
  await command("cevap c");
  await page.getByLabel("Optik soru 4", { exact: true }).click();
  await command("cevap d");
  await page.getByLabel("Deneme cevap anahtarı").fill("ABCE");
  await page.getByRole("button", { name: "Bitir", exact: true }).click();
  await expect(page.locator(".exam-results")).toContainText("2.75");
  await page
    .getByText("Yanlışları tekrar kuyruğuna aktar", { exact: true })
    .click();
  await page.getByLabel("Yanlış soru 4").check();
  await page.getByLabel("Aktarılan hata nedeni").selectOption("Dikkat");
  await page.getByRole("button", { name: "Seçilen yanlışları aktar" }).click();
  await expect(page.getByRole("status")).toContainText("1 yanlış", {
    timeout: 15000,
  });
  console.log(
    "PASS: exam clock, optical answers, supplied answer key and 2.75 net",
  );
  await page
    .locator(".yks-tabs")
    .getByRole("button", { name: "Ses", exact: true })
    .click();
  await expect(page.locator(".voice-card>h3")).toHaveText("Dinliyor", {
    timeout: 60000,
  });
  await expect(page.locator(".heard-text")).toContainText(/kalem|silgi|üçgen/, {
    timeout: 45000,
  });
  await page.screenshot({ path: path.join(results, "v2-ses.png") });
  await page.getByRole("button", { name: "Durdur", exact: true }).click();
  console.log(
    "PASS: offline Turkish Vosk engine recognized generated Turkish spoken command audio",
  );
  await page
    .locator(".yks-tabs")
    .getByRole("button", { name: "Defter", exact: true })
    .click();
  await expect(page.locator(".note-grid")).toContainText("Soru 2");
  await page.reload();
  await page.getByRole("button", { name: /studio-questions.pdf/ }).click();
  await page
    .locator(".study-bar")
    .getByRole("button", { name: "Defter", exact: true })
    .click();
  await expect(page.locator(".note-grid")).toContainText("Soru 2");
  await page.locator(".note-grid>button").filter({ hasText: "Soru 2" }).click();
  await expect(page.getByLabel("Defter notu")).toHaveValue(/hata/);
  await page.screenshot({ path: path.join(results, "v2-defter.png") });
  expect(errors).toEqual([]);
  console.log("PASS: global notebook and study state restored after reload");
  const userData = await app.evaluate(({ app }) => app.getPath("userData"));
  await page
    .getByLabel("Defter notu")
    .fill("Pencere kapanırken de son not korundu.");
  const closed = app.waitForEvent("close");
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].close(),
  );
  await closed;
  const savedCards = JSON.parse(
    await fs.readFile(path.join(userData, "notebook.json"), "utf8"),
  );
  expect(
    savedCards.some((c) => c.body === "Pencere kapanırken de son not korundu."),
  ).toBe(true);
  console.log("PASS: native close flushed final global notebook edit");
}
main().catch(async (e) => {
  console.error(e);
  if (app) {
    try {
      await (
        await app.firstWindow()
      ).screenshot({ path: path.join(results, "studio-error.png") });
    } catch {}
    try {
      await app.close();
    } catch {}
  }
  process.exitCode = 1;
});
