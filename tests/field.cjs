const { _electron, expect } = require("@playwright/test"),
  { PDFDocument } = require("pdf-lib");
const { join, resolve } = require("node:path"),
  { tmpdir } = require("node:os"),
  { mkdtemp, readFile, stat } = require("node:fs/promises");
(async () => {
  const profile = await mkdtemp(join(tmpdir(), "field-")),
    scan = process.env.LEAF_SCAN || join(tmpdir(), "leaf-240.pdf");
  const app = await _electron.launch({
    args: [
      resolve("."),
      "--user-data-dir=" + profile,
      "--use-fake-device-for-media-stream",
    ],
  });
  const p = await app.firstWindow(),
    errors = [];
  p.setDefaultTimeout(18000);
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  const click = (name) => p.getByRole("button", { name, exact: true }).click(),
    frame = p.frameLocator(".stitch-workspace iframe");
  try {
    await app.evaluate(
      ({ dialog }, filePath) => {
        dialog.showMessageBox = async () => ({ response: 1 });
        dialog.showSaveDialog = async () => ({ filePath, canceled: false });
      },
      join(profile, "output.pdf"),
    );
    await frame.locator("#home-todo-input").waitFor();
    await p.evaluate(() =>
      localStorage.setItem(
        "yks-voice-v2",
        JSON.stringify({ autoStart: false }),
      ),
    );
    await p.reload();
    await frame.locator("#home-todo-input").waitFor();
    await p.keyboard.press("Control+n");
    await p.getByLabel("Defter adı").fill("Alan notları");
    await click("Kareli");
    await p.getByLabel("Sayfa sayısı").fill("2");
    await click("Defteri aç");
    await p.locator(".pdf-layer").waitFor();
    await expect(p.locator(".rendering")).toHaveCount(0);
    const patterned = () =>
      p.locator(".pdf-layer").evaluate((el) =>
        el
          .getContext("2d")
          .getImageData(0, 0, el.width, el.height)
          .data.some((v, i) => i % 4 === 0 && v < 245),
      );
    await expect.poll(patterned).toBe(true);
    await click("Diğer araçlar");
    await click("Kâğıt");
    await click("Düz");
    await click("Uygula");
    await expect.poll(patterned).toBe(false);
    for (const pattern of ["Noktalı", "İzometrik", "Düz"]) {
      await click("Kâğıt");
      await click(pattern);
      await click("Uygula");
      await expect.poll(patterned).toBe(pattern !== "Düz");
      await click("Kâğıt");
      await expect(
        p.getByRole("button", { name: pattern, exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await p.keyboard.press("Escape");
    }
    await click("+ Sayfa");
    await click("Çizgili");
    await p.locator(".leaf-dialog select").selectOption({ label: "Yatay A4" });
    await click("Sayfa ekle");
    await expect(p.getByLabel("Sayfa numarası")).toHaveValue("3");
    await expect.poll(patterned).toBe(true);
    await p.keyboard.press("Control+s");
    await expect(p.locator(".leaf-top small")).toHaveText("Kaydedildi");
    await click("PDF dışa aktar");
    await expect
      .poll(
        () =>
          stat(join(profile, "output.pdf"))
            .then((s) => s.size)
            .catch(() => 0),
        { timeout: 20000 },
      )
      .toBeGreaterThan(0);
    const out = await PDFDocument.load(
      await readFile(join(profile, "output.pdf")),
    );
    expect(out.getPageCount()).toBe(3);
    expect(out.getPage(2).getWidth()).toBe(842);
    await click("Diğer araçlar");
    await click("Panelleri gizle");
    await expect(p.locator(".leaf-top")).toHaveCount(0);
    await p.keyboard.press("Escape");
    await expect(p.locator(".leaf-top")).toBeVisible();
    console.log("notebook OK");
    const resize = async (w, h) => {
      await p.setViewportSize({ width: w, height: h });
      await p.waitForTimeout(250);
    };
    for (const [w, h] of [
      [800, 600],
      [1024, 768],
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
    ]) {
      await resize(w, h);
      await expect
        .poll(async () => (await p.locator(".live-layer").boundingBox()).width)
        .toBeGreaterThan(w - 48);
      await p.keyboard.press("Control+9");
      await expect
        .poll(async () => (await p.locator(".live-layer").boundingBox()).height)
        .toBeLessThan(h - 60);
      await p.keyboard.press("Control+0");
      await expect
        .poll(async () => (await p.locator(".live-layer").boundingBox()).width)
        .toBeGreaterThan(w - 48);
      await p.keyboard.press("F6");
      await expect(p.locator(".leaf-top")).toHaveCount(0);
      await p.keyboard.press("F6");
      await expect(p.locator(".leaf-top")).toBeVisible();
      const metrics = await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            ".leaf-top,.leaf-tools,.leaf-tabs,.leaf-body",
          ),
        ].map((el) => el.scrollWidth - el.clientWidth),
      );
      console.log(w, h, metrics);
      expect(metrics).toEqual([0, 0, 0, 0]);
      await click("Notlar");
      await expect(p.locator(".rendering")).toHaveCount(0);
      const box = await p.locator(".live-layer").boundingBox();
      expect(box.width).toBeGreaterThan(270);
      await click("Kalem");
      await p.mouse.move(box.x + 35, box.y + 42);
      await p.mouse.down();
      await p.mouse.move(box.x + 140, box.y + 65, { steps: 10 });
      await p.mouse.up();
      await expect
        .poll(() =>
          p.locator(".ink-layer").evaluate((el) =>
            el
              .getContext("2d")
              .getImageData(0, 0, el.width, el.height)
              .data.some((x, i) => i % 4 === 3 && x > 0),
          ),
        )
        .toBe(true);
      await p.keyboard.press("Control+z");
      await click("Notlar");
      if (w <= 1366) {
        for (const [label, sel] of [
          ["Bugün", "#home-todo-input"],
          ["Görevler", "#new-task-input"],
          ["Pomodoro", "#timer-toggle"],
          ["Belgeler", "#lib-search"],
          ["Ayarlar", "#pen-size"],
        ]) {
          await p
            .locator(".leaf-tabs")
            .getByText(label, { exact: true })
            .click();
          await frame.locator(sel).waitFor();
          const delta = await frame
            .locator("body")
            .evaluate((e) => e.scrollWidth - e.clientWidth);
          if (delta > 1) console.log("overflow", w, label, delta);
        }
        await p.locator(".leaf-tabs").getByText("PDF", { exact: true }).click();
        await p.locator(".pdf-layer").waitFor();
      }
    }
    await resize(1366, 768);
    await p.keyboard.press("Control+s");
    await expect(p.locator(".leaf-top small")).toHaveText("Kaydedildi");
    const start = Date.now();
    await p
      .locator('input[type=file][accept*="pdf"]:not([multiple])')
      .first()
      .setInputFiles(scan, { timeout: 100000 });
    await expect(p.locator(".leaf-top strong")).toContainText("leaf-240", {
      timeout: 100000,
    });
    await expect(p.locator(".rendering")).toHaveCount(0, { timeout: 30000 });
    console.log("scan ready ms", Date.now() - start);
    for (const i of [2, 85, 120, 239, 240, 1]) {
      const field = p.getByLabel("Sayfa numarası");
      await field.fill(String(i));
      await field.press("Enter");
      await p.locator('[aria-label="PDF sayfa ' + i + '"]').waitFor();
      await expect(p.locator(".rendering")).toHaveCount(0, { timeout: 18000 });
      await expect
        .poll(() =>
          p.locator(".pdf-layer").evaluate((el) =>
            el
              .getContext("2d")
              .getImageData(0, 0, el.width, el.height)
              .data.some((v) => v < 70),
          ),
        )
        .toBe(true);
    }
    await click("Sayfalar");
    await p.getByText("Gelişmiş arama").click();
    await p.getByLabel("Taranmış sayfaları da oku").check();
    const search = p.getByLabel("PDF içinde ara", { exact: true });
    await search.fill("Fotosentez");
    await search.press("Enter");
    await p.locator(".pdf-source-hit").first().waitFor({ timeout: 65000 });
    await click("Aramayı durdur");
    console.log("ocr OK");
    await p.locator(".leaf-tabs").getByText("Belgeler").click();
    await frame
      .getByText(/Alan notları.pdf/)
      .first()
      .click();
    await expect(p.getByLabel("Sayfa numarası")).toHaveValue("3");
    await expect.poll(patterned).toBe(true);
    expect(errors).toEqual([]);
    console.log("PASS");
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
