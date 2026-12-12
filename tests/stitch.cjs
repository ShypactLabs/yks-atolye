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
    await screens
      .getByRole("button", { name: "Çalışma masası", exact: true })
      .click();
    await frame.locator("#home-todo-input").fill("Canlı görev testi");
    await frame.locator("#home-todo-add").click();
    await expect(
      frame.getByRole("checkbox", { name: "Canlı görev testi" }),
    ).toBeVisible();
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
    await screens
      .getByRole("button", { name: "Soru ve Pomodoro", exact: true })
      .click();
    await frame.getByRole("button", { name: /Mola/ }).click();
    await expect(frame.locator("#timer-display")).toHaveText("05:00");
    await frame.locator("#timer-toggle").click();
    await expect(frame.locator("#timer-btn-label")).toHaveText("Durdur");
    await frame.locator("#timer-reset").click();
    await expect(frame.locator("#timer-btn-label")).toHaveText("Başlat");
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
    await page.getByLabel("Düzenlenecek PDF dosyaları").setInputFiles(source);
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
    await page.reload();
    await expect(
      frame.getByRole("checkbox", { name: "Canlı görev testi" }),
    ).toBeChecked();
    await screens
      .getByRole("button", { name: "Özgün örnek PDF’yi aç", exact: true })
      .click();
    await expect(page.getByLabel("Çizim alanı")).toBeVisible();
    await page.getByRole("button", { name: "Bugün", exact: true }).click();
    await screens
      .getByRole("button", { name: "PDF ve not", exact: true })
      .click();
    const board = frame.getByLabel("Çizim alanı");
    await expect(board).toBeVisible();
    await expect(frame.locator(".rendering")).toHaveCount(0);
    const box = await board.boundingBox();
    await page.mouse.move(box.x + 100, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + 160, box.y + 125, { steps: 15 });
    await page.mouse.up();
    await page
      .getByRole("button", {
        name: "Canlı PDF çalışma alanını aç",
        exact: true,
      })
      .click();
    await expect(page.locator(".status-left")).toContainText("1 çizim");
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
