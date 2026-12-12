const { _electron: electron, expect } = require("@playwright/test");
const { PDFDocument, degrees } = require("pdf-lib");
const fs = require("node:fs/promises");
const path = require("node:path");
const root = path.resolve(__dirname, ".."),
  results = path.join(root, "test-results");
let app;
async function main() {
  await fs.mkdir(results, { recursive: true });
  app = await electron.launch({
    executablePath: process.argv.includes("--packaged")
      ? path.join(root, "release", "win-unpacked", "YKS Atölye.exe")
      : undefined,
    args: [
      ...(process.argv.includes("--packaged") ? [] : [root]),
      `--user-data-dir=${path.join(results, "profile-" + Date.now())}`,
    ],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log("RENDERER:", m.text());
  });
  await expect(page.getByRole("heading", {name:"Bugün", exact:true})).toBeVisible();
  await expect(page.locator(".app")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".app")).toHaveAttribute("data-paper", "night");
  await page.screenshot({ path: path.join(results, "01-karsilama.png") });
  await page.getByText("Özgün örnek PDF’yi aç").click();
  const canvas = page.getByLabel("Çizim alanı");
  await expect(canvas).toBeVisible();
  await expect(page.locator(".rendering")).toHaveCount(0, { timeout: 20000 });
  await expect(page.locator(".right-sidebar")).toHaveCount(0);
  let box = await canvas.boundingBox();
  await page.mouse.move(box.x + 100, box.y + 190);
  await page.mouse.down();
  for (let i = 0; i < 35; i++)
    await page.mouse.move(
      box.x + 100 + i * 3,
      box.y + 190 + Math.sin(i / 4) * 15,
    );
  await page.mouse.up();
  await expect(page.locator(".status-left")).toContainText("1 çizim");
  await page.getByLabel("Geri al (Ctrl+Z)").click();
  await expect(page.locator(".status-left")).toContainText("0 çizim");
  await page.getByLabel("Yinele (Ctrl+Y)").click();
  await expect(page.locator(".status-left")).toContainText("1 çizim");
  await page.mouse.click(box.x + 125, box.y + 200, { button: "right" });
  await expect(page.locator(".status-left")).toContainText("0 çizim");
  await page.getByLabel("Geri al (Ctrl+Z)").click();
  await expect(page.locator(".status-left")).toContainText("1 çizim");
  await page.getByLabel("Fosforlu kalem (H)").click();
  await page.getByLabel("Renk #6754cf").click();
  await expect(page.getByLabel("Renk #6754cf")).toHaveClass(/selected/);
  await page.getByLabel("Renk #f5cf42").click();
  await page.keyboard.down("Shift");
  await page.mouse.move(box.x + 80, box.y + 130);
  await page.mouse.down();
  await page.mouse.move(box.x + 260, box.y + 145, { steps: 20 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(page.locator(".status-left")).toContainText("2 çizim");
  await page.getByLabel("Şekiller", { exact: true }).click();
  await page.getByLabel("Dikdörtgen (R)").click();
  await page.mouse.move(box.x + 75, box.y + 255);
  await page.mouse.down();
  await page.mouse.move(box.x + 230, box.y + 295, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator(".status-left")).toContainText("3 çizim");
  await page.getByLabel("Kalem ayarları", { exact: true }).click();
  await page.getByLabel("Kalem kalınlığı").focus();
  await page.keyboard.press("Control+z");
  await expect(page.locator(".status-left")).toContainText("2 çizim");
  await page.keyboard.press("Control+y");
  await expect(page.locator(".status-left")).toContainText("3 çizim");
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+Shift+z");
  await expect(page.locator(".status-left")).toContainText("3 çizim");
  await page.getByLabel("Notlar ve sayfa işaretleri").click();
  await page
    .getByLabel("Kenar notum")
    .fill("Kökler toplamı = -b/a. Türkçe not: ç, ğ, ı, ö, ş, ü.");
  await page.keyboard.press("Control+z");
  await expect(page.getByLabel("Kenar notum")).toHaveValue("");
  await page.keyboard.press("Control+y");
  await expect(page.getByLabel("Kenar notum")).toHaveValue(/Kökler/);
  await page.getByTitle("Tekrar bak", { exact: true }).click();
  await page.getByLabel("Sonraki sayfa").click();
  await expect(page.getByLabel("Kenar notum")).toHaveValue("");
  await page.keyboard.press("Control+z");
  await expect(page.getByLabel("Sayfa numarası")).toHaveValue("1");
  await expect(page.locator(".page-flags button.selected")).toHaveCount(0);
  await page.keyboard.press("Control+Shift+z");
  await expect(page.locator(".page-flags button.selected")).toHaveCount(1);
  await page.getByLabel("Sonraki sayfa").click();
  await page.getByLabel("Önceki sayfa").click();
  await expect(page.getByLabel("Kenar notum")).toHaveValue(/Kökler toplamı/);
  await expect(page.locator(".status-left")).toContainText("3 çizim");
  await page.getByLabel("Yakınlaştır", { exact: true }).click();
  await expect(page.locator(".zoom-controls")).toContainText("%115");
  await expect(page.locator(".rendering")).toHaveCount(0);
  await page.getByLabel("Genişliğe sığdır").click();
  await expect(page.locator(".rendering")).toHaveCount(0);
  await canvas.hover();
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect(page.locator(".zoom-controls")).toContainText("%108");
  await page.getByLabel("Genişliğe sığdır").click();
  await expect(page.locator(".rendering")).toHaveCount(0);
  await page.getByLabel("PDF içinde ara").fill("ucgen");
  await page.getByLabel("PDF içinde ara").press("Enter");
  await expect(page.locator(".search-results button")).toHaveCount(4);
  await page
    .locator(".inspector-tabs")
    .getByRole("button", { name: "Odak", exact: true })
    .click();
  await page.getByRole("button", { name: "Odaklan", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Duraklat", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Duraklat", exact: true }).click();
  await expect(page.locator(".status-left")).toContainText("Kaydedildi");
  const docs = await page.evaluate(() => window.desktop.list()),
    id = docs[0].id;
  const saved = await page.evaluate((id) => window.desktop.load(id), id);
  expect(saved.state.pages[1].marks).toHaveLength(3);
  expect(saved.state.pages[1].flag).toBe("review");
  const exportPath = path.join(results, "isaretli.pdf");
  await app.evaluate(({ dialog }, filename) => {
    dialog.showSaveDialog = async () => ({
      canceled: false,
      filePath: filename,
    });
  }, exportPath);
  await page
    .getByRole("button", { name: "PDF dışa aktar", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("vektör");
  const exported = await PDFDocument.load(await fs.readFile(exportPath));
  expect(exported.getPageCount()).toBe(3);
  const backupPath = path.join(results, "yedek.yks");
  await app.evaluate(({ dialog }, filename) => {
    dialog.showSaveDialog = async () => ({
      canceled: false,
      filePath: filename,
    });
  }, backupPath);
  await page.getByRole("button", { name: /Düzenlenebilir yedek al/ }).click();
  await expect(page.getByRole("status")).toContainText(".yks");
  const backup = JSON.parse(await fs.readFile(backupPath, "utf8"));
  expect(backup.state.pages[1].marks).toHaveLength(3);
  expect(backup.state.pages[1].note).toContain("Kökler");
  await page.locator(".right-sidebar").evaluate((el) => {
    el.scrollTop = 0;
  });
  await page.getByLabel("Bildirimi kapat").click();
  await page
    .locator(".inspector-tabs")
    .getByRole("button", { name: "Notlar", exact: true })
    .click();
  await page.screenshot({ path: path.join(results, "02-calisma-masasi.png") });
  await page.reload();
  await page.getByRole("button", { name: /Atölye · Deneme alanı.pdf/ }).click();
  await page.getByLabel("Notlar ve sayfa işaretleri").click();
  await expect(page.getByLabel("Kenar notum")).toHaveValue(/Kökler/);
  await expect(page.locator(".status-left")).toContainText("3 çizim");
  await expect(page.locator(".rendering")).toHaveCount(0);
  // Verify real export placement visually, including rotated pages and nonzero crop boxes.
  for (const angle of [0, 90, 180, 270]) {
    const source = await PDFDocument.create();
    const p = source.addPage([600, 800]);
    p.setCropBox(20, 30, 560, 740);
    p.setRotation(degrees(angle));
    const file = path.join(results, `rotation-${angle}.pdf`);
    await fs.writeFile(file, await source.save());
    await page.locator('input[type=file][accept*="pdf"]').setInputFiles(file);
    await expect(page.locator(".document-title")).toContainText(
      `rotation-${angle}.pdf`,
    );
    await expect(page.locator(".rendering")).toHaveCount(0);
    await page.getByLabel("Kalem (P)", { exact: true }).click();
    await page.getByLabel("Renk #dd5359").click();
    box = await canvas.boundingBox();
    const x = box.x + box.width * 0.35,
      y = box.y + box.height * 0.25;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 50, y, { steps: 10 });
    await page.mouse.up();
    await expect(page.locator(".status-left")).toContainText("1 çizim");
    const filename = path.join(results, `rotation-${angle}-export.pdf`);
    await app.evaluate(({ dialog }, filename) => {
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: filename,
      });
    }, filename);
    await page
      .getByRole("button", { name: "PDF dışa aktar", exact: true })
      .click();
    await expect(page.locator(".busy-overlay")).toHaveCount(0);
    await page.locator('input[type=file][accept*="pdf"]').setInputFiles(filename);
    await expect(page.locator(".document-title")).toContainText(
      `rotation-${angle}-export.pdf`,
    );
    await expect(page.locator(".rendering")).toHaveCount(0);
    const red = await page.locator(".pdf-layer").evaluate((canvas) => {
      const ctx = canvas.getContext("2d");
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let hits = 0,
        minX = Infinity,
        minY = Infinity;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 160 && data[i + 1] < 130 && data[i + 2] < 150) {
          const pixel = i / 4;
          hits++;
          minX = Math.min(minX, pixel % canvas.width);
          minY = Math.min(minY, Math.floor(pixel / canvas.width));
        }
      }
      return { hits, x: minX / canvas.width, y: minY / canvas.height };
    });
    expect(red.hits).toBeGreaterThan(20);
    expect(Math.abs(red.x - 0.35)).toBeLessThan(0.03);
    expect(Math.abs(red.y - 0.25)).toBeLessThan(0.03);
    console.log(
      `PASS: rotation ${angle}° + cropbox export alignment (${red.hits} colored pixels)`,
    );
  }
  expect(errors).toEqual([]);
  await app.evaluate(({ dialog }, filename) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [filename],
    });
  }, backupPath);
  await page.getByTitle("Kütüphanem", { exact: true }).click();
  await page.getByRole("button", { name: "Yedek aç", exact: true }).click();
  await expect(page.getByLabel("Kenar notum")).toHaveValue(/Kökler/);
  await expect(page.locator(".status-left")).toContainText("3 çizim");
  await expect(page.locator(".rendering")).toHaveCount(0);
  console.log("PASS: editable project restoration");
  const userData = await app.evaluate(({ app }) => app.getPath("userData"));
  await page
    .getByLabel("Kenar notum")
    .fill("Pencere kapatılırken son not da kaydedildi.");
  const closed = app.waitForEvent("close");
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].close(),
  );
  await closed;
  const closedState = JSON.parse(
    await fs.readFile(path.join(userData, "library", id, "state.json"), "utf8"),
  );
  expect(closedState.pages[1].note).toBe(
    "Pencere kapatılırken son not da kaydedildi.",
  );
  console.log("PASS: native window close flushes unsaved edits before exiting");
  console.log(
    "PASS: drawing, right-click eraser, undo/redo, shapes, notes, flags, navigation, zoom, text search, timer, autosave, reload, PDF export, project backup, all rotations.",
  );
}
main().catch(async (e) => {
  console.error(e);
  if (app) {
    try {
      const page = await app.firstWindow();
      await page.screenshot({ path: path.join(results, "error.png") });
    } catch {}
    await app.close();
  }
  process.exitCode = 1;
});
