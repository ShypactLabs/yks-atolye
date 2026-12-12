const { _electron: electron, expect } = require("@playwright/test");
const path = require("node:path"),
  fs = require("node:fs/promises");
const root = path.resolve(__dirname, ".."),
  results = path.join(root, "test-results");
let app;
async function main() {
  const pdf = process.argv.find((a) => a.startsWith("--pdf="))?.slice(6);
  if (!pdf) throw new Error("--pdf parameter required");
  await fs.mkdir(results, { recursive: true });
  const packaged = process.argv.includes("--packaged");
  app = await electron.launch({
    executablePath: packaged
      ? path.join(root, "release/win-unpacked/YKS Atölye.exe")
      : undefined,
    args: [
      ...(packaged ? [] : [root]),
      `--user-data-dir=${path.join(results, "ocr-profile-" + Date.now())}`,
    ],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
  });
  const page = await app.firstWindow(),
    errors = [],
    external = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log("ERROR", e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log("CONSOLE", m.text().slice(0, 700));
  });
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) external.push(r.url());
  });
  await page.evaluate(() =>
    localStorage.setItem("yks-voice-v2", JSON.stringify({ autoStart: false })),
  );
  await page.reload();
  await page.locator('input[type=file][accept*="pdf"]').setInputFiles(pdf);
  await expect(page.getByLabel("Çizim alanı")).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".rendering")).toHaveCount(0, { timeout: 30000 });
  await page.getByLabel("Sayfa numarası").fill("4");
  await page.getByLabel("Sayfa numarası").press("Enter");
  await expect(page.locator(".rendering")).toHaveCount(0, { timeout: 30000 });
  await page.keyboard.press("Control+k");
  await page.getByLabel("Kısa komut").fill("kitap");
  const started = Date.now();
  await page.getByLabel("Kısa komut").press("Enter");
  await expect(page.locator(".question-box")).toHaveCount(5, {
    timeout: 90000,
  });
  await expect(page.locator(".status-left")).toContainText("Kaydedildi");
  const list = await page.evaluate(async () => {
    const meta = (await window.desktop.list())[0];
    const saved = await window.desktop.load(meta.id);
    return saved.state?.study?.questions;
  });
  await page
    .locator(".study-bar")
    .getByRole("button", { name: "YKS", exact: true })
    .click();
  await page
    .locator(".yks-tabs")
    .getByRole("button", { name: "Soru", exact: true })
    .click();
  await page.getByLabel("YKS merkezini kapat").click();
  await page.getByLabel("Sayfanın tamamını göster").click();
  await expect(page.locator(".rendering")).toHaveCount(0);
  await page.screenshot({ path: path.join(results, "v2-ocr-full.png") });
  await page
    .locator(".study-bar")
    .getByRole("button", { name: "YKS", exact: true })
    .click();
  await expect(
    page.locator(".question-list>div").filter({ hasText: "Sayfa 4" }),
  ).toHaveCount(5);
  console.log(
    "PASS: offline OCR found all 5 question regions on actual 256-page scanned biology textbook in " +
      ((Date.now() - started) / 1000).toFixed(1) +
      " seconds",
  );
  console.log(
    JSON.stringify(
      list?.map((q) => ({ number: q.number, source: q.source, page: q.page })),
    ),
  );
  await page.screenshot({ path: path.join(results, "v2-biyoloji-ocr.png") });
  await page
    .locator(".question-list>div")
    .first()
    .getByRole("button")
    .first()
    .click();
  await page.locator(".study-bar").getByLabel("Sonraki soru").click();
  await expect(page.locator(".study-bar")).toContainText("Soru 2");
  await page.screenshot({ path: path.join(results, "v2-soru-odak.png") });
  const q2 = list.find((q) => q.page === 4 && q.number === 2);
  console.log(
    "OPTIONS",
    JSON.stringify(
      list.filter((q) => q.page === 4).map((q) => [q.number, q.options]),
    ),
  );
  const opt = q2?.options?.find((o) => o.letter === "A");
  expect(opt).toBeTruthy();
  const resize = await page.getByLabel("Çizim alanı").boundingBox();
  const base = await page.locator(".status-left").textContent();
  const width = Number(base.match(/(\d+) ×/)[1]);
  const scale = resize.width / width;
  const x = resize.x + (opt.x + opt.width / 2) * scale,
    y = resize.y + (opt.y + opt.height / 2) * scale;
  const rx = Math.max(11, opt.width * scale * 0.9),
    ry = Math.max(10, opt.height * scale * 0.85);
  await page.mouse.move(x + rx, y);
  await page.mouse.down();
  for (let i = 1; i <= 28; i++) {
    const t = (i * Math.PI * 2) / 28;
    await page.mouse.move(x + rx * Math.cos(t), y + ry * Math.sin(t));
  }
  await page.mouse.up();
  await expect(
    page.getByRole("button", { name: "Hızlı cevap A" }),
  ).toHaveAttribute("aria-pressed", "true");
  console.log(
    "PASS: circling A on original scanned question selected the answer",
  );
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
  console.log(
    "PASS: all OCR/model requests stayed local; next-question focus works",
  );
  await app.close();
}
main().catch(async (e) => {
  console.error(e);
  if (app) {
    try {
      await (
        await app.firstWindow()
      ).screenshot({ path: path.join(results, "ocr-error.png") });
    } catch {}
    await app.close();
  }
  process.exitCode = 1;
});
