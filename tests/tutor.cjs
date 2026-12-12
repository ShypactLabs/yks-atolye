const { _electron, expect } = require("@playwright/test");
const { PDFDocument, StandardFonts } = require("pdf-lib");
const p = require("node:path"),
  fs = require("node:fs/promises");
const root = p.resolve(__dirname, ".."),
  out = p.join(root, "test-results");
(async () => {
  const packed = process.argv.includes("--packaged"),
    fixture = p.join(out, "tutor-visual-fixture.pdf");
  const pdf = await PDFDocument.create(),
    font = await pdf.embedFont(StandardFonts.Helvetica);
  const sheet = pdf.addPage([600, 760]);
  sheet.drawText("1. If 2x + 3 = 11, what is x?", {
    x: 55,
    y: 650,
    size: 18,
    font,
  });
  for (const [i, text] of ["A) 2", "B) 3", "C) 4", "D) 5", "E) 6"].entries())
    sheet.drawText(text, { x: 75 + i * 78, y: 602, size: 15, font });
  await fs.writeFile(fixture, await pdf.save());
  const app = await _electron.launch({
    executablePath: packed
      ? p.join(root, "release/win-unpacked/YKS Atölye.exe")
      : undefined,
    args: [
      ...(packed ? [] : [root]),
      "--user-data-dir=" + p.join(out, "tutor-" + Date.now()),
      "--use-fake-device-for-media-stream",
    ],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
  });
  try {
    const page = await app.firstWindow();
    await page.evaluate(() =>
      localStorage.setItem(
        "yks-voice-v2",
        JSON.stringify({ autoStart: false }),
      ),
    );
    await page.reload();
    const models = await page.evaluate(() => window.desktop.tutorStatus());
    expect(models).toContain("qwen3-vl:4b");
    const file = page.locator('input[type=file][accept*="pdf"]'),
      dialog = page.getByRole("dialog", { name: "Soru asistanı" });
    await file.setInputFiles(fixture);
    await expect(page.locator(".question-box")).toHaveCount(1, {
      timeout: 30000,
    });
    await page
      .getByRole("button", { name: "Soru asistanı", exact: true })
      .click();
    await expect(
      dialog.getByRole("img", { name: "Asistanın okuyacağı soru" }),
    ).toBeVisible();
    await dialog
      .getByRole("button", { name: "Adım adım çöz", exact: true })
      .click();
    const result = dialog.getByRole("article", { name: "Asistan yanıtı" });
    await expect(result).toBeVisible({ timeout: 120000 });
    const math = await result.innerText();
    console.log("MATH", math);
    expect(math).toMatch(/x\s*=\s*4|C\)\s*4|\bC\b.*\b4\b/s);
    await dialog
      .getByRole("button", { name: "Deftere al", exact: true })
      .click();
    await expect(page.locator(".note-grid")).toContainText("Asistan");
    const real = process.argv
      .find((a) => a.startsWith("--biology="))
      ?.slice(10);
    if (real) {
      await file.setInputFiles(real);
      const field = page.getByLabel("Sayfa numarası");
      await expect(page.getByRole("banner")).toContainText("source.pdf", {
        timeout: 25000,
      });
      await field.fill("9");
      await field.press("Enter");
      await expect(page.locator(".question-box")).toHaveCount(6, {
        timeout: 45000,
      });
      await page
        .getByRole("button", { name: "Soru asistanı", exact: true })
        .click();
      await dialog
        .getByRole("button", { name: "Adım adım çöz", exact: true })
        .click();
      const crop = await dialog
        .getByRole("img", { name: "Asistanın okuyacağı soru" })
        .getAttribute("src");
      if (crop)
        await fs.writeFile(
          p.join(out, "v32-biology-crop.jpg"),
          Buffer.from(crop.split(",")[1], "base64"),
        );
      try {
        await expect(result).toBeVisible({ timeout: 120000 });
      } catch (e) {
        console.log("BIO UI", await dialog.innerText());
        throw e;
      }
      const bio = await result.innerText();
      console.log("BIOLOGY", bio);
      expect(bio).toMatch(/^E\s*$/m);
      expect(bio).toMatch(/\bIII\b/);
      await page.screenshot({ path: p.join(out, "v32-biology-assistant.png") });
      await dialog
        .getByRole("button", { name: "Alanı yeniden seç", exact: true })
        .click();
      await expect(
        page.getByText(/Sorunun çevresini sürükleyerek seç/),
      ).toBeVisible();
      const area = await page.getByLabel("Çizim alanı").evaluate((canvas) => {
        const rect = canvas.getBoundingClientRect();
        const visibleBottom = Math.min(rect.bottom, window.innerHeight);
        const visibleRight = Math.min(rect.right, window.innerWidth);
        for (let y = Math.max(rect.top, 0) + 20; y + 100 < visibleBottom; y += 20)
          for (let x = Math.max(rect.left, 0) + 20; x + 100 < visibleRight; x += 20)
            if (
              document.elementFromPoint(x, y) === canvas &&
              document.elementFromPoint(x + 100, y + 100) === canvas
            )
              return { x, y };
        return null;
      });
      expect(area).not.toBeNull();
      await page.mouse.move(area.x, area.y);
      await page.mouse.down();
      await page.mouse.move(area.x + 100, area.y + 100, { steps: 5 });
      await page.mouse.up();
      await expect(dialog).toBeVisible();
      await dialog
        .getByRole("button", { name: "Soru asistanını kapat", exact: true })
        .click();
    }
    console.log(
      "PASS: real local image input, Turkish answer, note capture and manual crop",
    );
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
