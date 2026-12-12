const { _electron: electron, expect } = require("@playwright/test");
const assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs/promises"),
  { PDFDocument } = require("pdf-lib");
const root = path.resolve(__dirname, ".."),
  results = path.join(root, "test-results");
async function run() {
  const packed = process.argv.includes("--packaged");
  const profile = path.join(results, "learning-profile-" + Date.now()),
    id = "a".repeat(64),
    old = path.join(profile, "library", id);
  await fs.mkdir(old, { recursive: true });
  const initial = {
    version: 1,
    page: 1,
    pageCount: 1,
    pages: { 1: { marks: [], note: "2.1 notu", flag: "done" } },
    minutes: 0,
    zoom: 1,
  };
  await fs.writeFile(path.join(old, "state.json"), JSON.stringify(initial));
  await fs.writeFile(
    path.join(old, "meta.json"),
    JSON.stringify({
      id,
      name: "Korunan 2.1.pdf",
      updatedAt: 1,
      page: 1,
      pages: 1,
    }),
  );
  const pdf = await PDFDocument.create();
  pdf.addPage();
  await fs.writeFile(path.join(old, "source.pdf"), await pdf.save());
  const app = await electron.launch({
    executablePath: packed
      ? path.join(root, "release/win-unpacked/YKS Atölye.exe")
      : undefined,
    args: [
      ...(packed ? [] : [root]),
      "--user-data-dir=" + profile,
      "--use-fake-device-for-media-stream",
    ],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
  });
  try {
    const page = await app.firstWindow(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const md = path.join(results, "v22-coach.md"),
      json = path.join(results, "v22-coach.json");
    await app.evaluate(
      ({ dialog, shell }, files) => {
        dialog.showSaveDialog = async (_, opts) => ({
          canceled: false,
          filePath: opts.defaultPath.endsWith(".json") ? files.json : files.md,
        });
        shell.openExternal = async (url) => {
          globalThis.coachTest = url;
        };
      },
      { md, json },
    );
    const copied = JSON.parse(
      await fs.readFile(
        path.join(profile, "backup-before-3.0", "library", id, "state.json"),
        "utf8",
      ),
    );
    assert.deepEqual(copied, initial);
    await page.getByRole("button", { name: /Korunan 2.1.pdf/ }).click();
    await expect(page.getByLabel("Çizim alanı")).toBeVisible();
    await page.getByRole("button", { name: "Öğrenme", exact: true }).click();
    const panel = page.getByRole("dialog", { name: "Öğrenme merkezi" });
    await expect(panel).toBeVisible();
    await panel.getByLabel("SAY hedefi").fill("110000");
    await panel.getByText("Yeni konu ekle", { exact: true }).click();
    await panel.getByLabel("Konu dersi").selectOption("Biyoloji");
    await panel.getByLabel("Ünite adı").fill("Yaşam Bilimi");
    await panel
      .getByLabel("Yeni konu adı")
      .fill("Canlıların ortak özellikleri");
    await panel
      .getByRole("button", { name: "Konuyu ekle", exact: true })
      .click();
    await panel
      .getByRole("button", { name: "Açık PDF sayfasına bağla" })
      .click();
    await panel.getByLabel("Öğrenme aşaması").selectOption("2");
    await expect(
      panel.getByLabel("Öğrenme aşaması").locator("option[value='4']"),
    ).toBeDisabled();
    await panel
      .getByRole("button", { name: "Seçili konuyu plana ekle" })
      .click();
    await panel.getByText("Ölçüm ekle", { exact: false }).first().click();
    await panel.getByLabel("Ölçüm doğru sayısı").fill("5");
    await panel.getByRole("button", { name: "Ölçümü kaydet" }).click();
    await expect(
      panel.getByLabel("Öğrenme aşaması").locator("option[value='4']"),
    ).toBeDisabled();
    await panel.getByLabel("Ölçüm türü").selectOption("2");
    await panel.getByRole("button", { name: "Ölçümü kaydet" }).click();
    await panel.getByLabel("Öğrenme aşaması").selectOption("4");
    await panel.getByRole("button", { name: "Çalış", exact: true }).click();
    await expect(panel.getByText(/Çalışma ·/)).toBeVisible();
    await page.waitForTimeout(1050);
    await panel.getByRole("button", { name: "Bitir ve kaydet" }).click();
    await panel.getByRole("button", { name: "Mola", exact: true }).click();
    await expect(panel.getByText(/Mola ·/)).toBeVisible();
    await page.waitForTimeout(1050);
    await panel.getByRole("button", { name: "Bitir ve kaydet" }).click();
    await panel
      .getByLabel("Koç sohbet adresi")
      .fill("https://chatgpt.com/share/not-original");
    await expect(
      panel.getByRole("button", { name: "Bağla", exact: true }),
    ).toBeDisabled();
    await panel
      .getByLabel("Koç sohbet adresi")
      .fill("https://chatgpt.com/c/test-coach");
    await panel.getByRole("button", { name: "Bağla", exact: true }).click();
    await panel.getByRole("button", { name: "Koç sohbetini aç" }).click();
    await expect
      .poll(() => app.evaluate(() => globalThis.coachTest))
      .toBe("https://chatgpt.com/c/test-coach");
    await panel.getByRole("button", { name: "Markdown", exact: true }).click();
    await panel.getByRole("button", { name: "JSON", exact: true }).click();
    await expect
      .poll(async () => {
        try {
          return JSON.parse(await fs.readFile(json, "utf8")).topics[0]?.evidence
            .length;
        } catch {
          return 0;
        }
      })
      .toBe(2);
    assert.match(await fs.readFile(md, "utf8"), /Canlıların ortak özellikleri/);
    await page.screenshot({ path: path.join(results, "v22-learning.png") });
    await expect
      .poll(async () => {
        try {
          return JSON.parse(
            await fs.readFile(path.join(profile, "learning.json"), "utf8"),
          ).sessions.length;
        } catch {
          return 0;
        }
      })
      .toBe(2);
    await page.reload();
    await page.getByRole("button", { name: "Öğrenme", exact: true }).click();
    await expect(page.getByLabel("SAY hedefi")).toHaveValue("110000");
    assert.deepEqual(errors, []);
    console.log(
      "PASS: 2.1 snapshot, learning gate, two-session logging, weekly plan, private coach URL, MD/JSON, persisted state",
    );
  } finally {
    await app.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
