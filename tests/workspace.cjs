const { _electron, expect } = require("@playwright/test");
const path = require("node:path"),
  fs = require("node:fs/promises");
const root = path.resolve(__dirname, ".."),
  out = path.join(root, "test-results");
(async () => {
  const packaged = process.argv.includes("--packaged"),
    profile = path.join(out, "workflow-" + Date.now());
  const now = Date.now(),
    date = new Date(now),
    day = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
  await fs.mkdir(profile, { recursive: true });
  await fs.writeFile(
    path.join(profile, "learning.json"),
    JSON.stringify({
      version: 1,
      target: "",
      firstMock: "",
      coachUrl: "",
      topics: [
        {
          id: "topic",
          exam: "TYT",
          subject: "Biyoloji",
          unit: "",
          name: "Hücre",
          stage: 2,
          evidence: [],
        },
      ],
      tasks: [],
      sessions: [],
      exams: [],
      rests: [],
    }),
  );
  await fs.writeFile(
    path.join(profile, "notebook.json"),
    JSON.stringify([
      {
        id: "card",
        title: "Hücre tekrarı",
        body: "Hücre zarı",
        subject: "biyo",
        tags: "tekrar",
        topicId: "topic",
        createdAt: now - 1000,
        dueAt: now - 100,
        reviews: 0,
      },
    ]),
  );
  const app = await _electron.launch({
    executablePath: packaged
      ? path.join(root, "release/win-unpacked/YKS Atölye.exe")
      : undefined,
    args: [
      ...(packaged ? [] : [root]),
      "--user-data-dir=" + profile,
      "--use-fake-device-for-media-stream",
    ],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
  });
  try {
    await app.evaluate(({ shell }) => {
      shell.openExternal = async (url) => {
        globalThis.opened = url;
      };
    });
    const page = await app.firstWindow();
    await page.evaluate(() =>
      localStorage.setItem(
        "yks-voice-v2",
        JSON.stringify({ autoStart: false }),
      ),
    );
    await page.reload();
    await expect(page.getByRole("button", { name: "Paylaşılan sohbet" })).toHaveCount(0);
    await page
      .getByRole("button", { name: "Tekrara başla", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Cevabı göster", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Hızlı tekrar" }),
    ).toContainText("Hücre zarı");
    await page.getByRole("button", { name: "Kolay", exact: true }).click();
    await page.getByRole("button", { name: "Kapat", exact: true }).click();
    await expect(
      page.getByRole("region", { name: "Tekrar kuyruğu" }),
    ).toContainText("0");
    await page
      .getByRole("button", { name: "Bugüne ekle", exact: true })
      .click();
    await expect(page.getByRole("region", { name: "Gün planı" })).toContainText(
      "45 dk",
    );
    await page.screenshot({ path: path.join(out, "v3-bugun.png") });
    await page
      .getByRole("button", { name: "Oturumu başlat", exact: true })
      .click();
    await expect(
      page.getByRole("group", { name: "Etkin çalışma sayacı" }),
    ).toContainText("45 dk");
    await page
      .getByRole("button", { name: "Öğrenme merkezini kapat", exact: true })
      .click();
    await page.waitForTimeout(1050);
    await page
      .getByRole("group", { name: "Etkin çalışma sayacı" })
      .getByRole("button")
      .click();
    await expect
      .poll(async () => {
        try {
          const s = JSON.parse(
            await fs.readFile(path.join(profile, "learning.json"), "utf8"),
          );
          return s.tasks[0]?.date === day && s.sessions[0]?.seconds > 0;
        } catch {
          return false;
        }
      })
      .toBe(true);
    await page
      .locator('input[type=file][accept*="pdf"]')
      .setInputFiles(path.join(out, "studio-questions.pdf"));
    await expect(page.locator(".question-box")).toHaveCount(4, {
      timeout: 45000,
    });
    await page.getByRole("button", { name: "Seri çözüm", exact: true }).click();
    await page.keyboard.press("1");
    await expect(page.getByLabel("PDF soru 1 cevap A")).toBeAttached();
    await expect(page.getByLabel("Hızlı soru cevabı")).toContainText("Soru 2");
    await page.keyboard.press("2");
    await expect(page.getByLabel("PDF soru 2 cevap B")).toBeAttached();
    await expect(page.getByLabel("Hızlı soru cevabı")).toContainText("Soru 3");
    await page.getByRole("button", { name: "Bugün", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Bugün", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "PDF’ye dön", exact: true }).click();
    await expect(page.getByLabel("PDF soru 2 cevap B")).toBeAttached();
    console.log(
      "PASS: 3.0 Today, coach shortcuts, one-click review, plan suggestion, timer persistence and rapid answers",
    );
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
