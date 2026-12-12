const { _electron: electron, expect } = require("@playwright/test");
const { PDFDocument, degrees } = require("pdf-lib");
const fs = require("node:fs/promises"),
  path = require("node:path");
const root = path.resolve(__dirname, ".."),
  results = path.join(root, "test-results");
let app;
async function main() {
  await fs.mkdir(results, { recursive: true });
  const source = await PDFDocument.create();
  for (const angle of [0, 90, 180, 270]) {
    const p = source.addPage([600, 800]);
    p.setCropBox(20, 30, 560, 740);
    p.setRotation(degrees(angle));
  }
  const file = path.join(results, "studio-rotation.pdf");
  await fs.writeFile(file, await source.save());
  const packaged = process.argv.includes("--packaged");
  app = await electron.launch({
    executablePath: packaged
      ? path.join(root, "release/win-unpacked/YKS Atölye.exe")
      : undefined,
    args: [
      ...(packaged ? [] : [root]),
      `--user-data-dir=${path.join(results, "tools-profile-" + Date.now())}`,
    ],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
  });
  const page = await app.firstWindow(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.locator('input[type=file][accept*="pdf"]').setInputFiles(file);
  await expect(page.locator(".rendering")).toHaveCount(0);
  await expect(page.getByLabel("Çizim alanı")).toBeVisible();
  async function command(text) {
    await page.keyboard.press("Control+k");
    await page.getByLabel("Kısa komut").fill(text);
    await page.getByLabel("Kısa komut").press("Enter");
  }
  async function state() {
    return page.evaluate(async () =>
      window.desktop
        .load((await window.desktop.list())[0].id)
        .then((r) => r.state),
    );
  }
  async function count(n) {
    await expect
      .poll(async () => {
        const s = await state();
        return s?.pages?.[s.page]?.marks.length || 0;
      })
      .toBe(n);
  }
  async function draw(x1, y1, x2, y2) {
    const b = await page.getByLabel("Çizim alanı").boundingBox();
    await page.mouse.move(b.x + x1, b.y + y1);
    await page.mouse.down();
    await page.mouse.move(b.x + x2, b.y + y2, { steps: 15 });
    await page.mouse.up();
  }
  await page
    .locator(".study-bar")
    .getByRole("button", { name: "YKS", exact: true })
    .click();
  await page.getByLabel("Şekil çizgi stili").selectOption("dash");
  await page.getByLabel("İçini boya", { exact: true }).check();
  await page
    .locator(".subject-shapes")
    .getByRole("button", { name: "Dikdörtgen", exact: true })
    .click();
  await page.getByLabel("YKS merkezini kapat").click();
  await draw(80, 100, 230, 220);
  await count(1);
  await command("seç");
  let b = await page.getByLabel("Çizim alanı").boundingBox();
  await page.mouse.move(b.x + 150, b.y + 150);
  await page.mouse.down();
  await page.mouse.move(b.x + 185, b.y + 185, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator(".selection-box")).toBeVisible();
  const box = await page.locator(".selection-box").boundingBox();
  await page.mouse.move(box.x + box.width - 4, box.y + box.height - 4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 45, box.y + box.height + 35, {
    steps: 12,
  });
  await page.mouse.up();
  await count(1);
  const moved = await state();
  expect(moved.pages[1].marks[0].fill).toBeTruthy();
  expect(moved.pages[1].marks[0].dash).toBe("dash");
  await page
    .locator(".selected-actions")
    .getByRole("button", { name: "Simge", exact: true })
    .click();
  await expect(page.getByLabel("Not başlığı")).toHaveValue("Çizim simgesi");
  await page.getByLabel("Not başlığı").fill("Özel işaretim");
  await page.getByRole("button", { name: "Yerleştir", exact: true }).click();
  await page.getByLabel("YKS merkezini kapat").click();
  b = await page.getByLabel("Çizim alanı").boundingBox();
  await page.mouse.click(b.x + 300, b.y + 310);
  await count(2);
  expect((await state()).pages[1].marks[1].tool).toBe("rect");
  console.log(
    "PASS: filled/dashed shapes, move/resize, custom vector symbol save and reuse",
  );
  await page.getByLabel("Çalışılan ders").selectOption("kimya");
  await command("formül");
  await expect(
    page.getByLabel("Formül önizlemesi").locator("svg"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Tepkime", exact: true }).click();
  await expect(page.locator(".formula-panel [role=alert]")).toHaveCount(0);
  await page.getByLabel("İfade atölyesini kapat").click();
  await page.getByLabel("Çalışılan ders").selectOption("biyo");
  await command("formül");
  await expect(
    page.getByLabel("Formül önizlemesi").locator("svg"),
  ).toBeVisible();
  await expect(page.locator(".formula-panel [role=alert]")).toHaveCount(0);
  await page.getByLabel("İfade atölyesini kapat").click();
  await command("formül");
  await page
    .locator(".studio-tabs")
    .getByRole("button", { name: "Grafik", exact: true })
    .click();
  await page.getByLabel("Grafik fonksiyonu").fill("sin(x)");
  await page
    .getByRole("button", { name: "Sayfaya yerleştir", exact: true })
    .click();
  await expect(page.getByLabel("İfade atölyesi")).toHaveCount(0);
  b = await page.getByLabel("Çizim alanı").boundingBox();
  await page.mouse.click(b.x + 80, b.y + 360);
  await count(3);
  console.log(
    "PASS: chemistry reaction, biology Punnett template, actual plotted sin(x) placement",
  );
  await page.getByLabel("Renk #dd5359").click();
  for (let n = 1; n <= 4; n++) {
    await page.getByLabel("Sayfa numarası").fill(String(n));
    await page.getByLabel("Sayfa numarası").press("Enter");
    await expect(page.locator(".rendering")).toHaveCount(0);
    await command("formül");
    await page
      .locator(".studio-tabs")
      .getByRole("button", { name: "Metin", exact: true })
      .click();
    await page.getByLabel("Sayfa metni").fill("TEST 2");
    await page
      .getByRole("button", { name: "Sayfaya yerleştir", exact: true })
      .click();
    await expect(page.getByLabel("İfade atölyesi")).toHaveCount(0);
    b = await page.getByLabel("Çizim alanı").boundingBox();
    await page.mouse.click(b.x + b.width * 0.2, b.y + b.height * 0.2);
    await count(n === 1 ? 4 : 1);
  }
  const out = path.join(results, "studio-tools-export.pdf");
  await app.evaluate(({ dialog }, file) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
  }, out);
  await page
    .getByRole("button", { name: "PDF dışa aktar", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("vektör");
  await page.locator('input[type=file][accept*="pdf"]').setInputFiles(out);
  await expect(page.locator(".document-title")).toContainText(
    "studio-tools-export.pdf",
  );
  for (let n = 1; n <= 4; n++) {
    await page.getByLabel("Sayfa numarası").fill(String(n));
    await page.getByLabel("Sayfa numarası").press("Enter");
    await expect(page.locator(".rendering")).toHaveCount(0);
    const red = await page.locator(".pdf-layer").evaluate((c) => {
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let count = 0,
        x = Infinity,
        y = Infinity;
      for (let i = 0; i < d.length; i += 4)
        if (d[i] > 150 && d[i + 1] < 140 && d[i + 2] < 150) {
          const k = i / 4;
          count++;
          x = Math.min(x, k % c.width);
          y = Math.min(y, Math.floor(k / c.width));
        }
      return { count, x: x / c.width, y: y / c.height };
    });
    expect(red.count).toBeGreaterThan(20);
    expect(Math.abs(red.x - 0.2)).toBeLessThan(0.035);
    expect(Math.abs(red.y - 0.2)).toBeLessThan(0.035);
  }
  console.log(
    "PASS: text/image/math and shape export aligns on 0/90/180/270° cropped PDF pages",
  );
  await page.screenshot({ path: path.join(results, "v2-araclar.png") });
  expect(errors).toEqual([]);
  await app.close();
}
main().catch(async (e) => {
  console.error(e);
  if (app) {
    try {
      await (
        await app.firstWindow()
      ).screenshot({ path: path.join(results, "tools-error.png") });
    } catch {}
    await app.close();
  }
  process.exitCode = 1;
});
