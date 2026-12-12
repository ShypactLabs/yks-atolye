const { _electron, expect } = require("@playwright/test");
const { readFile, mkdir } = require("node:fs/promises");
const { join, resolve } = require("node:path");

const root = resolve(__dirname, "..");
const results = join(root, "test-results");

(async () => {
  await mkdir(results, { recursive: true });
  const app = await _electron.launch({
    executablePath: process.env.YKS_EXE || undefined,
    args: [
      ...(process.env.YKS_EXE ? [] : [root]),
      "--user-data-dir=" + join(results, "community-" + Date.now()),
      "--use-fake-device-for-media-stream",
    ],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
  });
  try {
    const page = await app.firstWindow();
    await expect(
      page.getByRole("heading", { name: "Bugün", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Paylaşılan sohbet" }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Özgün örnek PDF’yi aç" }).click();
    await expect(page.getByLabel("Çizim alanı")).toBeVisible();
    await expect(page.locator(".question-box")).toHaveCount(1, {
      timeout: 30000,
    });
    await page.getByRole("button", { name: "Soru 1", exact: true }).click();
    await expect(page.locator(".rendering")).toHaveCount(0);
    await page.screenshot({ path: join(results, "community-pdf.png") });

    await page.getByRole("button", { name: "YKS", exact: true }).click();
    await page.getByRole("button", { name: "Soru", exact: true }).click();
    await page.getByText("Kitap veya sayfa aralığı tara").click();
    await page.getByLabel("İlk sayfa").fill("2");
    await page.getByLabel("Son sayfa").fill("6");
    await page.getByRole("button", { name: "Aralığı tara" }).click();
    await expect(page.getByText(/5 yeni sayfa tarandı/)).toBeVisible({
      timeout: 90000,
    });
    const pageNumber = page.getByLabel("Sayfa numarası");
    await pageNumber.fill("6");
    await pageNumber.press("Enter");
    await expect(page.locator(".question-box")).toHaveCount(1);
    await page
      .getByRole("button", { name: "Soru asistanı", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Soru asistanı" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Soru asistanını kapat" }).click();
    await page.getByRole("complementary", { name: "YKS çalışma merkezi" }).getByRole("button", { name: "Deneme", exact: true }).click();
    await page.getByRole("button", { name: "YDT", exact: true }).click();
    await page
      .getByRole("button", { name: "Deneme oluştur", exact: true })
      .click();

    await page.getByRole("button", { name: "Bugün", exact: true }).click();
    await page.getByRole("region", { name: "Kaynaklar" })
      .locator('input[type="file"]').setInputFiles(join(root, "examples", "soru-paketi.json"));
    await expect(page.getByRole("banner")).toContainText("soru-paketi.pdf");
    await expect(page.locator(".question-box")).toHaveCount(1, {
      timeout: 25000,
    });
    const json = JSON.parse(
      await readFile(join(root, "examples", "soru-paketi.json"), "utf8"),
    );
    expect(json.questions[0].answer).toBe("D");
    console.log(
      "PASS: original PDF, saved range scan, YDT preset, question assistant and custom pack import.",
    );
  } finally {
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
