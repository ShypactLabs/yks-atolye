const { _electron, expect } = require("@playwright/test");
const { mkdtemp, writeFile, readFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { resolve, join } = require("node:path");

(async () => {
  const profile = await mkdtemp(join(tmpdir(), "YKS-çalışma-açılış-"));
  const obstruction = join(profile, "backup-before-3.0");
  const oldBook = join(profile, "notebook.json");
  await writeFile(obstruction, "Kullanıcının mevcut dosyası");
  const note = {
    id: "startup-test",
    title: "Korunan not",
    body: "- [ ] Açıldı",
    subject: "mat",
    tags: "",
    reviews: 0,
    createdAt: 1,
    dueAt: 1,
  };
  const original = JSON.stringify([note]);
  await writeFile(oldBook, original);
  const app = await _electron.launch({
    args: [resolve("."), "--user-data-dir=" + profile],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
  });
  try {
    const page = await app.firstWindow();
    const frame = page.frameLocator(".stitch-workspace iframe");
    await expect(frame.getByRole("checkbox", { name: "Açıldı" })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => window.desktop.startupWarning()))
      .toContain("yedeği");
    expect(await readFile(obstruction, "utf8")).toBe(
      "Kullanıcının mevcut dosyası",
    );
    expect(await readFile(oldBook, "utf8")).toBe(original);
    await page.locator(".screen-menu summary").click();
    await page
      .getByRole("navigation", { name: "Atölye ekranları" })
      .getByRole("button", { name: "Formül ve ispat defteri", exact: true })
      .click();
    await frame
      .getByRole("button", { name: "Türev & İntegral", exact: true })
      .click();
    await expect(frame.locator("#lab-eq")).toHaveText("f(x) = x² / 5");
    await frame.locator("#analiz-x").fill("4");
    await expect(frame.locator("#analiz-slope")).toContainText("1.60");
    await expect(frame.locator("#analiz-area-txt")).toContainText("4.27");
    await frame
      .getByRole("button", { name: "Birim Çember & Atış", exact: true })
      .click();
    await frame.locator("#trig-deg").fill("30");
    await expect(frame.locator("#trig-vals")).toContainText("0.50");
    const proof = frame
      .getByRole("button", { name: "Cevabı Gör", exact: true })
      .first();
    await proof.click();
    await expect(proof).toHaveAttribute("aria-expanded", "true");
    await frame
      .getByRole("button", { name: /PDF Notuna Aktar/ })
      .first()
      .click();
    await page.locator(".screen-menu summary").click();
    await page
      .getByRole("navigation", { name: "Atölye ekranları" })
      .getByRole("button", { name: "Konu ve PDF analizi", exact: true })
      .click();
    await expect(frame.locator("#fsrs-counter")).toHaveText("1 kart");
    await frame.locator("#fsrs-reveal-btn").click();
    await expect(frame.locator("#fsrs-answer")).toBeVisible();
    await frame.getByRole("button", { name: "Kolay", exact: true }).click();
    await expect(frame.locator("#fsrs-counter")).toHaveText("0 kart");
    console.log(
      "PASS: startup with blocked legacy backup, preserved profile, live formula sliders and proof reveal.",
    );
  } finally {
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
