const { _electron, expect } = require("@playwright/test");
const { PDFDocument, StandardFonts } = require("pdf-lib");
const { mkdtemp, readFile, writeFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const {
  lockNotebook,
  unlockNotebook,
} = require("../electron/notebookCrypto.cjs");
const root = resolve(__dirname, "..");

(async () => {
  const sample = { version: 1, cards: [{ title: "Gizli test notu" }] };
  const sealed = await lockNotebook(sample, "sadece-test-parolasi");
  expect(JSON.stringify(sealed)).not.toContain("Gizli test notu");
  expect(await unlockNotebook(sealed, "sadece-test-parolasi")).toEqual(sample);
  await expect(
    unlockNotebook(sealed, "yanlis-test-parolasi"),
  ).rejects.toThrow();
  const changed = (sealed.tag[0] === "A" ? "B" : "A") + sealed.tag.slice(1);
  await expect(
    unlockNotebook({ ...sealed, tag: changed }, "sadece-test-parolasi"),
  ).rejects.toThrow();

  const profile = await mkdtemp(join(tmpdir(), "yks-open-workflow-"));
  const fixture = join(profile, "ornek-orijinal.pdf");
  const app = await _electron.launch({
    executablePath: process.env.YKS_EXE || undefined,
    args: [
      ...(process.env.YKS_EXE ? [] : [root]),
      "--user-data-dir=" + profile,
      "--use-fake-device-for-media-stream",
    ],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
  });
  try {
    const window = await app.firstWindow();
    const raster = await window.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 1000;
      canvas.height = 1200;
      const pen = canvas.getContext("2d");
      pen.fillStyle = "white";
      pen.fillRect(0, 0, 1000, 1200);
      pen.font = "38px Arial";
      pen.fillStyle = "black";
      pen.fillText("Fototropizma bitkinin isiga yonelmesidir.", 90, 155);
      pen.fillText("Kokler ve surgunler farkli tepkiler verir.", 90, 225);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    const pdf = await PDFDocument.create(),
      font = await pdf.embedFont(StandardFonts.Helvetica);
    const p1 = pdf.addPage([600, 760]),
      p2 = pdf.addPage([600, 760]);
    p1.drawText(
      "Mitokondri ATP üretir. Hücre bu ATP'yi kullanarak madde tasir.",
      { font, x: 45, y: 670, size: 12 },
    );
    p1.drawText(
      "Mitokondri oksijenli solunumun önemli bir bölümüne ev sahipligi yapar.",
      { font, x: 45, y: 650, size: 12 },
    );
    const img = await pdf.embedPng(Buffer.from(raster, "base64"));
    p2.drawImage(img, { x: 0, y: 0, width: 600, height: 760 });
    const original = Buffer.from(await pdf.save());
    await writeFile(fixture, original);
    await window
      .locator('input[type=file][accept*="pdf"]')
      .setInputFiles(fixture);
    await expect(window.getByLabel("Çizim alanı")).toBeVisible();
    const search = window.getByLabel("PDF içinde ara");
    await search.fill("Mitokondri");
    await search.press("Enter");
    await expect(window.getByText("s. 1 · §1", { exact: true })).toBeVisible();
    await window.getByLabel("Taranmış sayfaları da oku").check();
    await search.fill("fototropizma");
    await search.press("Enter");
    await expect(
      window.getByText("s. 2 · §1 · OCR", { exact: true }),
    ).toBeVisible({ timeout: 60000 });
    await expect(window.getByLabel("Sayfa numarası")).toHaveValue("2");
    await search.blur();
    await window.keyboard.press("Alt+ArrowLeft");
    await expect(window.getByLabel("Sayfa numarası")).toHaveValue("1");

    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ filePath, canceled: false });
    }, fixture);
    const outcome = await window.evaluate(async () => {
      try {
        await window.desktop.exportPdf("ornek", new Uint8Array([4, 5, 6]));
        return "overwritten";
      } catch (error) {
        return error.message;
      }
    });
    expect(outcome).toContain("Mevcut dosya korunuyor");
    expect(await readFile(fixture)).toEqual(original);
    const copied = join(profile, "isaretli-kopya.pdf");
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ filePath, canceled: false });
    }, copied);
    await window
      .getByRole("button", { name: "PDF dışa aktar", exact: true })
      .click();
    await expect
      .poll(() =>
        readFile(copied)
          .then((b) => b.length)
          .catch(() => 0),
      )
      .toBeGreaterThan(1000);
    expect(await readFile(fixture)).toEqual(original);

    await window.getByRole("button", { name: "YKS", exact: true }).click();
    const panel = window.getByRole("complementary", {
      name: "YKS çalışma merkezi",
    });
    await panel.getByRole("button", { name: "Defter", exact: true }).click();
    await panel.getByRole("button", { name: "Not", exact: true }).click();
    await window.getByLabel("Not başlığı").fill("Hücre");
    await window
      .getByLabel("Defter notu")
      .fill("Hücrede $ATP$ kullanılır.\n\n```js\nconst net = 3;\n```");
    await panel.getByText("Markdown önizlemesi", { exact: true }).click();
    await expect(panel.locator(".katex")).toBeVisible();
    await expect(panel.locator(".hljs-keyword")).toHaveText("const");
    await panel.getByText("Açık format", { exact: true }).click();
    const archive = join(profile, "defter.json");
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ filePath, canceled: false });
    }, archive);
    await panel.getByRole("button", { name: "JSON", exact: true }).click();
    await expect
      .poll(
        async () =>
          JSON.parse(await readFile(archive, "utf8").catch(() => "{}"))
            ?.cards?.[0]?.title,
      )
      .toBe("Hücre");

    if (process.argv.includes("--rag")) {
      const response = await window.evaluate(async () => {
        const [model] = await window.desktop.tutorStatus();
        return window.desktop.askDocument(crypto.randomUUID(), {
          model,
          question: "Mitokondri ne üretir?",
          passages: ["Mitokondri ATP üretir."],
        });
      });
      expect(response.answer).toMatch(/ATP/);
      expect(response.refs).toEqual([1]);
      console.log(response.quote ? "PASS: local model tried, exact source quote fallback" : "PASS: actual local model, bounded source index");
    }
    console.log(
      "PASS: offline OCR and navigation, immutable source PDF, Markdown and JSON, authenticated encrypted export.",
    );
  } finally {
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
