const { _electron, expect } = require("@playwright/test");
const { mkdtemp } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");

(async () => {
  const profile = await mkdtemp(join(tmpdir(), "yks-studio-"));
  const app = await _electron.launch({
    args: [resolve("."), "--user-data-dir=" + profile],
  });
  try {
    const page = await app.firstWindow();
    const external = [];
    page.on("request", (request) => {
      if (/^https?:/.test(request.url())) external.push(request.url());
    });
    await page.getByRole("button", { name: "Stüdyo tasarımı" }).click();
    const picker = page.getByLabel("Tasarım ekranı");
    const options = await picker
      .locator("option")
      .evaluateAll((nodes) => nodes.map((node) => node.value));
    expect(options).toHaveLength(10);
    for (const view of options) {
      await picker.selectOption(view);
      const frame = page.frameLocator(".stitch-studio iframe");
      await expect(frame.locator("body")).toBeVisible();
      await expect
        .poll(() =>
          frame.locator("body").evaluate((node) => ({
            sheet: node.ownerDocument.styleSheets.length,
            missingImage: [...node.querySelectorAll("img")].some(
              (img) => img.complete && !img.naturalWidth,
            ),
          })),
        )
        .toMatchObject({ sheet: expect.any(Number), missingImage: false });
      expect(
        await frame
          .locator("body")
          .evaluate((node) => node.ownerDocument.styleSheets.length),
      ).toBeGreaterThan(0);
    }
    await picker.selectOption("ayarlar");
    await page.getByRole("button", { name: "Görünüm ayarlarını aç" }).click();
    await expect(page.locator(".stitch-studio")).toHaveCount(0);
    expect(external).toEqual([]);
    console.log(
      "PASS: ten local Stitch screens, packaged styles and images, no network requests, native settings shortcut.",
    );
  } finally {
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
