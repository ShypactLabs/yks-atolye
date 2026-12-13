const { _electron, expect } = require("@playwright/test");
const { PDFDocument, StandardFonts } = require("pdf-lib");
const {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  writeFile,
} = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const {
  lockNotebook,
  unlockNotebook,
} = require("../electron/notebookCrypto.cjs");
const root = resolve(__dirname, "..");
const { syncFolder } = require("../electron/markdown.cjs");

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
  const conflictFolder = join(profile, "conflict");
  await mkdir(conflictFolder);
  const note = { id: "merge-test", title: "Enerji", body: "İlk sürüm" };
  const first = await syncFolder(conflictFolder, [note]);
  expect(first.patches).toHaveLength(1);
  const link = first.patches[0].markdown;
  const conflictFile = join(conflictFolder, link.file);
  await writeFile(conflictFile, "# Enerji\n\nDisk içeriği", "utf8");
  const merge = await syncFolder(conflictFolder, [
    { ...note, markdown: link, body: "Defter içeriği" },
  ]);
  expect(merge.conflicts).toBe(1);
  expect(merge.patches[0].body).toBe("Disk içeriği");
  expect(merge.imports[0].body).toBe("Defter içeriği");
  expect(await readFile(conflictFile, "utf8")).toContain("Disk içeriği");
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
      .locator('input[type=file][accept*="pdf"]:not([multiple])')
      .setInputFiles(fixture);
    await expect(
      window.frameLocator(".stitch-workspace iframe").getByLabel("Çizim alanı"),
    ).toBeVisible();
    await window.locator(".screen-menu summary").click();
    await window
      .getByRole("button", { name: "Canlı PDF çalışma alanını aç" })
      .click();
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
    await panel.getByText("Yerel dosyalar", { exact: true }).click();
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

    const notes = join(profile, "Markdown");
    await mkdir(notes);
    const external = join(notes, "harici.md");
    await writeFile(external, "# Dış not\n\n[[Hücre]]", "utf8");
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({
        filePaths: [folder],
        canceled: false,
      });
    }, notes);
    await panel
      .getByRole("button", { name: "Markdown klasörü", exact: true })
      .click();
    await expect(
      panel.getByRole("button", { name: /^Dış not / }),
    ).toBeVisible();
    await expect.poll(async () => (await readdir(notes)).length).toBe(2);
    const created = (await readdir(notes)).find((name) =>
      name.startsWith("yks-"),
    );
    await window.getByLabel("Defter notu").fill("Uygulama içi düzenleme");
    await expect
      .poll(() => readFile(join(notes, created), "utf8"))
      .toContain("Uygulama içi düzenleme");
    await writeFile(join(notes, "sakla.pdf"), original);
    await writeFile(
      join(notes, created),
      "# Hücre\n\nDiskten düzenleme",
      "utf8",
    );
    await panel.getByRole("button", { name: "Eşitle", exact: true }).click();
    await expect(window.getByLabel("Defter notu")).toHaveValue(
      "Diskten düzenleme",
    );
    expect(await readFile(join(notes, "sakla.pdf"))).toEqual(original);
    expect(await readFile(fixture)).toEqual(original);
    if (process.env.YKS_AUDIO_FIXTURE) {
      await panel
        .getByLabel("Ses dosyası", { exact: true })
        .setInputFiles(process.env.YKS_AUDIO_FIXTURE);
      await expect(
        panel.getByText("Metin deftere eklendi.", { exact: true }),
      ).toBeVisible({ timeout: 90000 });
      await expect(window.getByLabel("Defter notu")).toHaveValue(/\S/);
      console.log("PASS: offline Vosk audio file to notebook");
    }

    if (process.argv.includes("--rag")) {
      await search.fill("enerji molekülü hangi yapıda elde edilir?");
      await window
        .getByRole("button", { name: "Anlamla ara", exact: true })
        .click();
      await expect(window.getByText("s. 1 · §1", { exact: true }))
        .toBeVisible({
          timeout: 90000,
        })
        .catch(async (error) => {
          console.log(
            await window
              .locator(".toast,.pdf-source-results")
              .allTextContents(),
          );
          throw error;
        });
      await search.fill(
        "Hücre madde taşımak için mitokondrinin ürettiği hangi molekülü kullanır?",
      );
      await window
        .getByRole("button", { name: "Belgeye sor", exact: true })
        .click();
      const response = window.getByRole("region", { name: "Belge yanıtı" });
      await expect(response).toContainText(/ATP/, { timeout: 120000 });
      await expect(
        response.getByRole("button", { name: "s. 1 · §1" }).first(),
      ).toBeVisible();
      console.log(
        "PASS: actual local answer with bounded source and semantic search",
      );
    }
    console.log(
      "PASS: offline OCR and navigation, immutable source PDF, Markdown folder sync and JSON, authenticated encrypted export.",
    );
  } finally {
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
