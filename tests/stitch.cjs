const { _electron, expect } = require("@playwright/test");
const { mkdtemp, writeFile, readFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { PDFDocument } = require("pdf-lib");

(async () => {
  const profile = await mkdtemp(join(tmpdir(), "yks-live-studio-"));
  const app = await _electron.launch({
    args: [resolve("."), "--user-data-dir=" + profile],
  });
  try {
    const page = await app.firstWindow();
    const external = [];
    page.on("request", (request) => {
      if (/^https?:/.test(request.url())) external.push(request.url());
    });
    const screens = page.getByRole("navigation", { name: "Atölye ekranları" });
    const frame = page.frameLocator(".stitch-workspace iframe");
    for (const name of [
      "Çalışma masası",
      "PDF kütüphanesi",
      "PDF ve not",
      "Soru ve Pomodoro",
      "Günlük hedefler",
      "Konu ve PDF analizi",
      "Sayfa düzenleyici",
      "Formül ve ispat defteri",
      "Ayarlar ve kısayollar",
      "Açılış",
    ]) {
      await page.locator(".screen-menu summary").click();
      await screens.getByRole("button", { name, exact: true }).click();
      await expect(page.locator(".stitch-workspace iframe")).toHaveAttribute(
        "title",
        name,
      );
      await expect(frame.locator("body")).toBeVisible();
      await expect
        .poll(() =>
          frame
            .locator("body")
            .evaluate((node) => node.ownerDocument.styleSheets.length),
        )
        .toBeGreaterThan(0);
    }
    await page.locator(".screen-menu summary").click();
    await screens
      .getByRole("button", { name: "Çalışma masası", exact: true })
      .click();
    await frame.locator("#home-todo-input").fill("Canlı görev testi");
    await frame.locator("#home-todo-add").click();
    await expect(
      frame.getByRole("checkbox", { name: "Canlı görev testi" }),
    ).toBeVisible();
    await page.locator(".screen-menu summary").click();
    await screens
      .getByRole("button", { name: "Günlük hedefler", exact: true })
      .click();
    await frame.getByRole("checkbox", { name: "Canlı görev testi" }).check();
    await expect(frame.locator("#goal-summary")).toHaveText(
      "1 / 1 görev tamamlandı",
    );
    await frame
      .getByRole("button", { name: "Yapılacaklar", exact: true })
      .click();
    await expect(
      frame.getByRole("checkbox", { name: "Canlı görev testi" }),
    ).toHaveCount(0);
    await page.locator(".screen-menu summary").click();
    await screens
      .getByRole("button", { name: "Soru ve Pomodoro", exact: true })
      .click();
    await frame.getByRole("button", { name: /Mola/ }).click();
    await expect(frame.locator("#timer-display")).toHaveText("05:00");
    await frame.locator("#timer-toggle").click();
    await expect(frame.locator("#timer-btn-label")).toHaveText("Durdur");
    await frame.locator("#timer-reset").click();
    await expect(frame.locator("#timer-btn-label")).toHaveText("Başlat");
    await page.locator(".screen-menu summary").click();
    await screens
      .getByRole("button", { name: "Sayfa düzenleyici", exact: true })
      .click();
    const source = join(profile, "kaynak.pdf"),
      output = join(profile, "cikti.pdf");
    const pdf = await PDFDocument.create();
    pdf.addPage([300, 400]);
    pdf.addPage([300, 400]);
    const bytes = await pdf.save();
    await writeFile(source, bytes);
    const [picker] = await Promise.all([
      page.waitForEvent("filechooser"),
      frame.locator("#add-pdf-btn").click(),
    ]);
    await picker.setFiles(source);
    await frame.getByRole("checkbox", { name: "kaynak.pdf · 1" }).check();
    await frame.locator("#rotate-selected-btn").click();
    await expect(frame.getByText("Sayfa 1 · 90°")).toBeVisible();
    await frame.locator("#delete-selected-btn").click();
    await expect(
      frame.getByRole("checkbox", { name: "kaynak.pdf · 1" }),
    ).toHaveCount(0);
    await frame.locator("#insert-clean-page-btn").click();
    await frame.getByRole("checkbox", { name: "kaynak.pdf · 2" }).check();
    await frame.locator("#rotate-selected-btn").click();
    await frame.locator("#watermark-btn").click();
    await app.evaluate(({ dialog }, path) => {
      dialog.showSaveDialog = async () => ({ filePath: path, canceled: false });
    }, output);
    await frame.locator("#export-merged-btn").click();
    await expect
      .poll(async () => {
        try {
          return (await readFile(output)).length;
        } catch {
          return 0;
        }
      })
      .toBeGreaterThan(0);
    const exported = await PDFDocument.load(await readFile(output));
    expect(exported.getPageCount()).toBe(2);
    expect(exported.getPage(0).getRotation().angle).toBe(90);
    expect(await readFile(source)).toEqual(Buffer.from(bytes));
    const compact = join(profile, "compact.pdf");
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ filePath, canceled: false });
    }, compact);
    await frame.locator("#compress-btn").click();
    await expect
      .poll(() =>
        readFile(compact)
          .then((b) => b.length)
          .catch(() => 0),
      )
      .toBeGreaterThan(0);
    expect(
      (await PDFDocument.load(await readFile(compact))).getPageCount(),
    ).toBe(2);
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({
        filePaths: [file],
        canceled: false,
      });
    }, source);
    await frame.locator("#ocr-btn").click();
    await expect(frame.getByLabel("Taranmış sayfaları da oku")).toBeChecked();
    await frame.getByRole("button", { name: "Sayfa 2", exact: true }).click();
    await expect(frame.getByLabel("Sayfa numarası")).toHaveValue("2");
    await frame.getByRole("button", { name: "Sayfa 1", exact: true }).click();
    await expect(frame.getByLabel("Sayfa numarası")).toHaveValue("1");
    await frame.locator("#ai-solve-btn").click();
    await expect(frame.locator(".live-layer")).toHaveClass(/cursor-aiRegion/);
    await frame.locator("#jump-to-q3-btn").click();
    await expect(frame.locator(".live-layer")).toHaveClass(/cursor-clip/);
    await frame.locator("[data-tool=pen]").click();
    await frame
      .getByRole("button", { name: /Alıntı Kırp/i })
      .first()
      .click();
    await expect(frame.locator(".live-layer")).toHaveClass(/cursor-clip/);
    await frame.getByRole("button", { name: "Yeni PDF sekmesi" }).click();
    await expect(
      frame.locator('[aria-label="Yeni PDF sekmesi"] >> xpath=..'),
    ).toContainText("kaynak.pdf");
    const annotated = join(profile, "annotated.pdf");
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ filePath, canceled: false });
    }, annotated);
    await frame.getByRole("button", { name: /PDF dışa aktar/ }).click();
    await expect
      .poll(() =>
        readFile(annotated)
          .then((b) => b.length)
          .catch(() => 0),
      )
      .toBeGreaterThan(0);
    expect(await readFile(source)).toEqual(Buffer.from(bytes));
    await page.reload();
    await expect(
      frame.getByRole("checkbox", { name: "Canlı görev testi" }),
    ).toBeChecked();
    await frame.getByRole("button", { name: /PDF ekle/ }).click();
    await expect(frame.getByLabel("Çizim alanı")).toBeVisible();
    await page.locator(".screen-menu summary").click();
    await screens
      .getByRole("button", { name: "Özgün örnek PDF’yi aç", exact: true })
      .click();
    const board = frame.getByLabel("Çizim alanı");
    await expect(board).toBeVisible();
    await expect(frame.locator(".rendering")).toHaveCount(0);
    await expect(page.locator(".topbar")).toHaveCount(0);
    await frame.locator('[data-color="#FFB77D"]').click();
    await expect(frame.locator('[data-color="#FFB77D"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await frame.locator('[aria-label="Yakınlaştır"]').click();
    await expect(
      frame.locator('[aria-label="Yakınlaştır"] >> xpath=..'),
    ).toContainText("%115");
    await frame.locator('[aria-label="Uzaklaştır"]').click();
    await frame.locator("#focus-mode-btn").click();
    await expect(frame.locator("#workspace-grid")).toHaveClass(/focus/);
    await frame.locator("#focus-mode-btn").click();
    await frame.locator("#atlas-search").fill("sin²");
    await expect(frame.locator(".atlas-card:visible")).toHaveCount(1);
    await frame.locator(".atlas-card:visible .insert-formula-btn").click();
    await expect(frame.locator("#clean-note-editor")).toHaveValue(/sin²/);
    await frame.locator("#clean-note-editor").fill("√(25)+3=");
    await frame.locator("#math-eval-btn").click();
    await expect(frame.locator("#clean-note-editor")).toHaveValue(
      "√(25)+3 = 8",
    );
    await frame.locator("#layers-btn").click();
    await frame.locator("#layer-highlights").uncheck();
    await frame.locator("#layers-btn").click();
    await board.scrollIntoViewIfNeeded();
    const box = await board.boundingBox();
    await page.mouse.move(box.x + 100, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + 160, box.y + 125, { steps: 15 });
    await page.mouse.up();
    const tab = frame
      .locator('[aria-label="Yeni PDF sekmesi"] >> xpath=..')
      .locator("span")
      .first();
    await expect(tab).toContainText("1 çizim");
    await frame.getByRole("button", { name: "Geri al", exact: true }).click();
    await expect(tab).toContainText("0 çizim");
    await frame.getByRole("button", { name: "Yinele", exact: true }).click();
    await expect(tab).toContainText("1 çizim");
    await expect(page.locator(".topbar,.toolbar,.statusbar")).toHaveCount(0);
    expect(external).toEqual([]);
    console.log(
      "PASS: ten screens, persisted live tasks, timer controls, PDF edits and immutable original.",
    );
  } finally {
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
