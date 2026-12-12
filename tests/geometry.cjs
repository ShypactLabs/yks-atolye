const { _electron, expect } = require("@playwright/test");
const { mkdir } = require("node:fs/promises");
const { join, resolve } = require("node:path");
const root = resolve(__dirname, "..");
const results = join(root, "test-results");

(async () => {
  await mkdir(results, { recursive: true });
  const app = await _electron.launch({
    executablePath: process.env.YKS_EXE || undefined,
    args: [
      ...(process.env.YKS_EXE ? [] : [root]),
      "--user-data-dir=" + join(results, "live-geometry-" + Date.now()),
      "--use-fake-device-for-media-stream",
    ],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
  });
  try {
    await app.evaluate(({ clipboard }) => {
      clipboard.writeText = (text) => {
        globalThis.copiedText = text;
      };
    });
    const page = await app.firstWindow();
    await page.evaluate(() =>
      localStorage.setItem("yks-live-geometry-v37", "on"),
    );
    await page.reload();
    await page.getByRole("button", { name: "Özgün örnek PDF’yi aç" }).click();
    const canvas = page.getByLabel("Çizim alanı");
    await expect(canvas).toBeVisible();
    await page
      .getByRole("button", { name: "Sayfanın tamamını göster", exact: true })
      .click();
    await expect(page.locator(".rendering")).toHaveCount(0);
    const box = await canvas.boundingBox();
    const draw = async (points, hold = false) => {
      const [first, ...others] = points;
      await page.mouse.move(box.x + first[0], box.y + first[1]);
      await page.mouse.down();
      for (const [x, y] of others)
        await page.mouse.move(box.x + x, box.y + y, { steps: 16 });
      if (!hold) await page.mouse.up();
    };
    await draw(
      [
        [176, 280],
        [268, 297],
        [248, 392],
        [152, 370],
        [173, 284],
      ],
      true,
    );
    await expect(canvas).toHaveAttribute("data-shape-preview", "Kare");
    await expect(page.locator(".status-left")).toContainText("0 çizim");
    await page.screenshot({ path: join(results, "canli-geometri.png") });
    await page.mouse.up();
    await expect(page.locator(".status-left")).toContainText("1 çizim");
    await expect(canvas).not.toHaveAttribute("data-shape-preview", /.+/);

    await page.keyboard.press("Control+a");
    await expect(page.getByText(/Sayfa 1 seçili · 1 çizim/)).toBeVisible();
    await expect(page.locator(".page-mark-selection")).toHaveCount(1);
    expect(await page.evaluate(() => window.getSelection().toString())).toBe(
      "",
    );
    await page.keyboard.press("Control+c");
    await expect
      .poll(() => app.evaluate(() => globalThis.copiedText || ""))
      .toMatch(/Kütüphane atölyesi/);
    await page.keyboard.press("Delete");
    await expect(page.locator(".status-left")).toContainText("0 çizim");
    await page.keyboard.press("Control+z");
    await expect(page.locator(".status-left")).toContainText("1 çizim");
    await page.keyboard.press("Control+a");
    await page.getByRole("button", { name: "Sonraki sayfa" }).click();
    await expect(page.getByText(/Sayfa 1 seçili/)).toHaveCount(0);
    await expect(page.locator(".status-left")).toContainText("0 çizim");

    const search = page.getByPlaceholder("PDF içinde ara…");
    await search.fill("çekirdek");
    await search.press("Control+a");
    expect(
      await search.evaluate((input) => [
        input.selectionStart,
        input.selectionEnd,
      ]),
    ).toEqual([0, 8]);
    console.log(
      "PASS: square preview before release, page-only Ctrl+A, Ctrl+C, undo and standard input selection.",
    );
  } finally {
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
