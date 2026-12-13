const { _electron, expect } = require("@playwright/test");
const { PDFDocument } = require("pdf-lib");
const { mkdtemp, writeFile, readFile } = require("node:fs/promises");
const { join, resolve } = require("node:path");
(async () => {
  const profile = await mkdtemp(join(require("node:os").tmpdir(), "leaf-"));
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(require("@pdf-lib/fontkit"));
  const font = await pdf.embedFont(
    await readFile(join(process.env.WINDIR, "Fonts", "segoeui.ttf")),
    { subset: true },
  );
  const { rgb } = require("pdf-lib");
  const green = rgb(0.04, 0.48, 0.3),
    inkColor = rgb(0.1, 0.18, 0.2);
  for (let i = 0; i < 3; i++) {
    const sheet = pdf.addPage([720, 840]);
    function text(value, y, size, color = inkColor, x = 50) {
      sheet.drawText(value, { x, y: 840 - y, size, color, font });
    }
    text(
      "BİYOLOJİ     /     HÜCRE BİYOLOJİSİ                                    0" +
        (i + 1) +
        "   —   03",
      55,
      13,
      green,
    );
    text(
      [
        "Enzimler ve aktivasyon enerjisi",
        "Sıcaklık ve enzim etkinliği",
        "Ortamın pH değeri",
      ][i],
      108,
      32,
    );
    if (i) continue;
    text(
      "Bir tepkimenin başlayabilmesi için gereken en düşük enerjiye aktivasyon",
      158,
      17,
    );
    text(
      "enerjisi denir. Enzimler bu eşiği düşürerek tepkimeyi hızlandırır.",
      185,
      17,
    );
    text("Enerji", 245, 13, green, 78);
    function line(x, y, a, b, c, w) {
      sheet.drawLine({
        start: { x, y: 840 - y },
        end: { x: a, y: 840 - b },
        color: c,
        thickness: w,
      });
    }
    line(90, 260, 90, 525, inkColor, 1);
    line(90, 525, 635, 525, inkColor, 1);
    for (const [h, c] of [
      [171, rgb(0.81, 0.38, 0.12)],
      [87, green],
    ]) {
      const y = (t) => 435 + 50 * t - h * Math.pow(Math.sin(t * Math.PI), 4);
      for (let k = 0; k < 200; k++)
        line(
          100 + k * 2.6,
          y(k / 200),
          100 + (k + 1) * 2.6,
          y((k + 1) / 200),
          c,
          2.8,
        );
      text(h > 100 ? "Enzimsiz" : "Enzimli", h > 100 ? 278 : 362, 15, c, 340);
    }
    text("Tepkime ilerleyişi", 553, 14, inkColor, 494);
    text("Girenler", 418, 14, inkColor, 110);
    text("Ürünler", 459, 14, inkColor, 548);
    text("İki eğriyi karşılaştır", 630, 23, green);
    text(
      "Başlangıç ve bitiş enerjileri aynı kalırken hangi değer değişiyor?",
      673,
      17,
    );
  }
  const file = join(profile, "Enzimler.pdf"),
    bytes = Buffer.from(await pdf.save());
  await writeFile(file, bytes);
  const app = await _electron.launch({
    args: [resolve("."), "--user-data-dir=" + profile],
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(5500);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  const answer = async (value) =>
    app.evaluate(({ dialog }, value) => {
      dialog.showMessageBox = async () => {
        global.prompts = (global.prompts || 0) + 1;
        return { response: value };
      };
    }, value);
  const close = () =>
    app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].close(),
    );
  try {
    await answer(2);
    const tab = (name) =>
      page
        .locator(".leaf-tabs")
        .getByRole("button", { name, exact: true })
        .click();
    const frame = page.frameLocator(".stitch-workspace iframe");
    await frame.locator("#home-todo-input").waitFor();
    await frame.locator("[data-theme-toggle]").click();
    await expect(frame.locator("html")).toHaveClass(/day/);
    await frame.locator("[data-theme-toggle]").click();
    for (const [name, selector] of [
      ["Belgeler", "#lib-search"],
      ["Görevler", "#new-task-input"],
      ["Ayarlar", "#pen-size"],
      ["Pomodoro", "#timer-toggle"],
    ]) {
      await tab(name);
      await frame.locator(selector).waitFor();
    }
    await frame.locator('[data-mins="50"]').click();
    await expect(frame.locator("#timer-display")).toHaveText("50:00");
    await frame.locator("#timer-toggle").click();
    await expect(frame.locator("#timer-btn-label")).toHaveText("Durdur");
    await frame.locator("#timer-reset").click();
    await page.evaluate(async () => {
      for (const path of ["./light-rain.mp3", "./birds.mp3"]) {
        const el = new Audio(path);
        el.muted = true;
        await el.play();
        el.pause();
      }
    });
    await tab("Bugün");

    await page
      .locator('input[type=file][accept*="pdf"]:not([multiple])')
      .first()
      .setInputFiles(file);
    const paper = page.locator(".pdf-layer"),
      ink = page.locator(".ink-layer");
    const pixels = (c, index) =>
      c.evaluate((el, i) => {
        const d = el
          .getContext("2d")
          .getImageData(0, 0, el.width, el.height).data;
        for (let j = i; j < d.length; j += 4)
          if (i ? d[j] > 0 : d[j] < 100 && d[j + 3] > 0) return true;
        return false;
      }, index);
    await paper.waitFor();
    await expect.poll(() => pixels(paper, 0)).toBe(true);
    await expect(page.locator(".leaf-top strong")).toHaveText("Enzimler.pdf");
    const button = (name) =>
      page.locator(".leaf").getByRole("button", { name, exact: true }).click();
    await button("Açık sayfa");
    await button("Koyu sayfa");
    await button("Sayfalar");
    await button("Sayfalar");
    await button("Kalem");
    const box = await paper.boundingBox();
    console.log(box);
    await page.mouse.move(box.x + 55, box.y + 170);
    await page.mouse.down();
    await page.mouse.move(box.x + 240, box.y + 190, { steps: 20 });
    await page.mouse.up();
    await expect.poll(() => pixels(ink, 3)).toBe(true);
    await page.keyboard.press("Control+z");
    await expect.poll(() => pixels(ink, 3)).toBe(false);
    await page.keyboard.press("Control+y");
    await expect.poll(() => pixels(ink, 3)).toBe(true);
    await page.screenshot({ path: join(profile, "reader.png") });
    console.log(profile);
    await button("Silgi");
    await page.mouse.move(box.x + 120, box.y + 158);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 205, { steps: 18 });
    await page.mouse.up();
    await expect.poll(() => pixels(ink, 3)).toBe(false);
    await page.keyboard.press("Control+z");
    await expect.poll(() => pixels(ink, 3)).toBe(true);
    await button("Kalem");
    await button("Sonraki sayfa");
    await page.locator('[aria-label="PDF sayfa 2"]').waitFor();
    await page.getByLabel("Sayfa numarası").fill("1");
    await page.keyboard.press("Enter");
    await page.locator('[aria-label="PDF sayfa 1"]').waitFor();
    await button("Metin");
    await page.getByLabel("Sayfa metni").fill("Kontrol");
    await page.getByRole("button", { name: "Sayfaya yerleştir" }).click();
    await page.locator(".cursor-stamp").waitFor();
    await page.mouse.click(box.x + 170, box.y + 225);
    await page.keyboard.press("Control+z");
    await button("Formül");
    await page.getByLabel("Matematik ifadesi").fill("x^2+3");
    await page.locator(".formula-preview svg").first().waitFor();
    await page.getByLabel("İfade atölyesini kapat").click();
    await button("Notlar");
    await page.locator(".leaf-notes textarea").fill("Deneme notu");
    if (process.env.LEAF_DOCS) {
      await page
        .locator(".leaf-notes textarea")
        .fill(
          "Enzimler\n\n• Aktivasyon enerjisi azalır.\n• Tepkimenin enerji farkı değişmez.\n\nTekrar\n\n[ ] Grafiği bakmadan çiz.\n[ ] İki tepeyi karşılaştır.",
        );
      await page.waitForTimeout(650);
      if (await page.locator(".toast button").isVisible())
        await page.locator(".toast button").click();
      await button("Geri al");
      await button("Kalem");
      const r = await paper.boundingBox();
      await page.mouse.move(
        r.x + (49 * r.width) / 720,
        r.y + (191 * r.width) / 720,
      );
      await page.mouse.down();
      await page.mouse.move(
        r.x + (258 * r.width) / 720,
        r.y + (191 * r.width) / 720,
        { steps: 22 },
      );
      await page.mouse.up();
      await page.screenshot({ path: "docs/assets/yaprak-4.png" });
      await page.locator(".leaf-notes textarea").fill("Deneme notu");
    }
    await page.waitForTimeout(900);
    const saved = () =>
      page.evaluate(async () => {
        const d = window.desktop;
        const data = await d.load((await d.list())[0].id);
        return [
          data.state?.pages?.[1]?.marks?.length || 0,
          (await d.getNotebook()).some((c) => c.body === "Deneme notu"),
        ];
      });
    expect(await saved()).toEqual([0, false]);
    await close();
    await page.waitForTimeout(350);
    expect(await app.evaluate(() => global.prompts)).toBe(1);
    await page.keyboard.press("Control+s");
    await expect.poll(saved).toEqual([1, true]);
    await page.locator(".leaf-notes textarea").fill("discard");
    await answer(1);
    await close();
    await page.waitForEvent("close", { timeout: 3000 }).catch(() => {});
    expect(page.isClosed()).toBe(true);
    if (app.process().exitCode === null)
      await new Promise((resolve) => {
        const proc = app.process();
        if (proc.exitCode !== null) resolve();
        else proc.once("exit", resolve);
      });
    const again = await _electron.launch({
      args: [resolve("."), "--user-data-dir=" + profile],
    });
    const second = await again.firstWindow();
    second.setDefaultTimeout(6500);
    try {
      await again.evaluate(({ dialog }) => {
        dialog.showMessageBox = async () => ({ response: 0 });
      });
      await second
        .frameLocator(".stitch-workspace iframe")
        .locator("#home-todo-input")
        .waitFor();
      await second
        .locator('input[type=file][accept*="pdf"]:not([multiple])')
        .first()
        .setInputFiles(file);
      await second
        .locator(".leaf")
        .getByRole("button", { name: "Notlar", exact: true })
        .click();
      const note = second.locator(".leaf-notes textarea");
      await expect(note).toHaveValue("Deneme notu");
      await expect
        .poll(() => pixels(second.locator(".ink-layer"), 3))
        .toBe(true);
      await note.fill("Kapanışta kaydet");
      await again.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].close(),
      );
      await expect.poll(() => second.isClosed()).toBe(true);
      expect(
        JSON.parse(await readFile(join(profile, "notebook.json"), "utf8")).some(
          (c) => c.body === "Kapanışta kaydet",
        ),
      ).toBe(true);
    } finally {
      if (!second.isClosed()) await again.close();
    }
    expect(await readFile(file)).toEqual(bytes);
    expect(errors).toEqual([]);
    console.log(
      "PASS PDF, ink, undo, redo, switch, notes, manual save, cancel, discard, original",
    );
  } catch (e) {
    if (!page.isClosed())
      console.log((await page.locator("body").innerText()).slice(0, 400));
    throw e;
  } finally {
    if (!page.isClosed()) {
      await answer(1);
      await app.close();
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
