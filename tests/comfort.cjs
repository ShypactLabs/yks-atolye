const { _electron: electron, expect } = require("@playwright/test");
const fs = require("node:fs/promises");
const path = require("node:path");
const root = path.resolve(__dirname, ".."),
  results = path.join(root, "test-results");
let app;
async function screenshotStats(page, clip) {
  const bytes = await page.screenshot({ clip });
  return app.evaluate(({ nativeImage }, data) => {
    const image = nativeImage.createFromBuffer(Buffer.from(data, "base64")),
      pixels = image.toBitmap();
    let r = 0,
      g = 0,
      b = 0,
      light = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      b += pixels[i];
      g += pixels[i + 1];
      r += pixels[i + 2];
      if ((pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3 > 100) light++;
    }
    const n = pixels.length / 4;
    return { r: r / n, g: g / n, b: b / n, light };
  }, bytes.toString("base64"));
}
async function main() {
  await fs.mkdir(results, { recursive: true });
  app = await electron.launch({
    executablePath: process.argv.includes("--packaged")
      ? path.join(root, "release/win-unpacked/YKS Atölye.exe")
      : undefined,
    args: [
      ...(process.argv.includes("--packaged") ? [] : [root]),
      `--user-data-dir=${path.join(results, "comfort-profile-" + Date.now())}`,
    ],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
  });
  const page = await app.firstWindow();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.getByText("Özgün örnek PDF’yi aç").click();
  await expect(page.locator(".rendering")).toHaveCount(0);
  const box = await page.getByLabel("Çizim alanı").boundingBox();
  const clip = { x: box.x + 8, y: box.y + 8, width: 22, height: 22 };
  const dark = await screenshotStats(page, clip);
  expect(Math.max(dark.r, dark.g, dark.b)).toBeLessThan(65);
  await page.getByLabel("Renk #252b38").click();
  await page.mouse.move(box.x + 60, box.y + 220);
  await page.mouse.down();
  await page.mouse.move(box.x + 160, box.y + 220, { steps: 15 });
  await page.mouse.up();
  const blackInk = await screenshotStats(page, {
    x: box.x + 90,
    y: box.y + 210,
    width: 30,
    height: 20,
  });
  expect(blackInk.light).toBeGreaterThan(15);
  await page
    .getByRole("button", { name: "Özgün renkler", exact: true })
    .click();
  await expect(page.locator(".app")).toHaveAttribute("data-paper", "original");
  const original = await screenshotStats(page, clip);
  expect(Math.min(original.r, original.g, original.b)).toBeGreaterThan(235);
  await page.getByRole("button", { name: "Koyu sayfa", exact: true }).click();
  await page.getByLabel("Görünüm ve okuma ayarları").click();
  await page.getByLabel("Sıcak görünümü").click();
  await expect(page.locator(".app")).toHaveAttribute("data-theme", "warm");
  await expect(page.locator(".app")).toHaveAttribute("data-paper", "cream");
  await page.getByLabel("Krem görünümü").click();
  await expect(page.locator(".app")).toHaveAttribute("data-theme", "sand");
  for (const theme of ["Gece", "Sıcak", "Krem"]) {
    await page.getByLabel(theme + " görünümü").click();
    const ratio = await page.locator(".comfort-intro").evaluate((el) => {
      const getRGB = (s) =>
        s
          .match(/[\d.]+/g)
          .slice(0, 3)
          .map(Number);
      const luminance = (rgb) =>
        rgb
          .map((c) => {
            c /= 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          })
          .reduce((v, c, i) => v + c * [0.2126, 0.7152, 0.0722][i], 0);
      const fg = luminance(getRGB(getComputedStyle(el).color)),
        bg = luminance(
          getRGB(
            getComputedStyle(el.closest(".comfort-panel")).backgroundColor,
          ),
        );
      return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
    });
    expect(ratio).toBeGreaterThan(4.5);
    console.log(
      "PASS: readable interface text contrast in " +
        theme +
        " (" +
        ratio.toFixed(1) +
        ":1)",
    );
  }
  await page.getByLabel("Gece görünümü").click();
  await page.getByLabel("Sayfa parlaklığı").focus();
  await page.keyboard.press("Home");
  for (let i = 0; i < 17; i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByLabel("Sayfa parlaklığı")).toHaveValue("0.72");
  await expect(page.getByLabel("Sayfa numarası")).toHaveValue("1");
  await page.getByRole("button", { name: "Tamam", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.desktop.getAppearance()))
    .toMatchObject({
      theme: "dark",
      paper: "night",
      brightness: 0.72,
      size: "large",
    });
  await page.reload();
  await expect(page.locator(".app")).toHaveAttribute("data-paper", "night");
  await expect(page.locator(".app")).toHaveAttribute(
    "style",
    /brightness\(0.72\)/,
  );
  await page.getByRole("button", { name: /Atölye · Deneme alanı.pdf/ }).click();
  await expect(page.locator(".rendering")).toHaveCount(0);
  await page.getByLabel("Görünüm ve okuma ayarları").click();
  await page.getByLabel("Gece görünümü").click();
  await page.getByRole("button", { name: "Tamam", exact: true }).click();
  const actual = process.argv.find((a) => a.startsWith("--pdf="));
  if (actual) {
    await page.locator('input[type=file][accept*="pdf"]').setInputFiles(actual.slice(6));
    await expect(page.locator(".busy-overlay")).toHaveCount(0, {
      timeout: 60000,
    });
    await expect(page.locator(".rendering")).toHaveCount(0, { timeout: 30000 });
    await page.getByLabel("Sayfa numarası").fill("12");
    await page.getByLabel("Sayfa numarası").press("Enter");
    await expect(page.getByLabel("Sayfa numarası")).toHaveValue("12");
    await expect(page.locator(".rendering")).toHaveCount(0, { timeout: 30000 });
    console.log(
      "PASS: 256-page user textbook opened and rendered in an isolated test profile",
    );
  }
  await page.screenshot({ path: path.join(results, "03-gece-okuma.png") });
  await page.getByLabel("Görünüm ve okuma ayarları").click();
  await page.screenshot({
    path: path.join(results, "04-gorunum-ayarlari.png"),
  });
  await page.getByRole("button", { name: "Tamam", exact: true }).click();
  await page.getByLabel("Notlar ve sayfa işaretleri").click();
  await page.getByLabel("Kenar notum").fill("Geri al ve yinele testi");
  await page.keyboard.press("Control+z");
  await expect(page.getByLabel("Kenar notum")).toHaveValue("");
  await page.keyboard.press("Control+y");
  await expect(page.getByLabel("Kenar notum")).toHaveValue(
    "Geri al ve yinele testi",
  );
  await page.getByTitle("Tamamlandı", { exact: true }).click();
  await page.keyboard.press("Control+z");
  await expect(page.locator(".page-flags button.selected")).toHaveCount(0);
  await page.keyboard.press("Control+Shift+z");
  await expect(page.locator(".page-flags button.selected")).toHaveCount(1);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setSize(1100, 780),
  );
  const overflow = await page
    .locator(".toolbar")
    .evaluate((el) => ({ scroll: el.scrollWidth, width: el.clientWidth }));
  expect(overflow.scroll).toBeLessThanOrEqual(overflow.width);
  await page.screenshot({ path: path.join(results, "05-kucuk-pencere.png") });
  await page.getByLabel("Sayfanın tamamını göster").click();
  const fit = await page.locator(".paper-wrap").boundingBox();
  const area = await page.locator(".workspace").boundingBox();
  expect(fit.height).toBeLessThan(area.height);
  await page.keyboard.press("F11");
  await expect
    .poll(() => page.evaluate(() => !!document.fullscreenElement))
    .toBe(true);
  await page.keyboard.press("F11");
  await expect
    .poll(() => page.evaluate(() => !!document.fullscreenElement))
    .toBe(false);
  expect(errors).toEqual([]);
  console.log(
    "PASS: dark page pixels, visible black ink, original color toggle, presets, brightness controls, saved preferences, note undo/redo, flag undo/redo, compact layout.",
  );
  await app.close();
}
main().catch(async (e) => {
  console.error(e);
  if (app) {
    try {
      await (
        await app.firstWindow()
      ).screenshot({ path: path.join(results, "comfort-error.png") });
    } catch {}
    await app.close();
  }
  process.exitCode = 1;
});
