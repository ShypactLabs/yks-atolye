const { _electron, expect } = require("@playwright/test"),
  path = require("node:path");
const root = path.resolve(__dirname, "..");
const pdf = process.argv.find((a) => a.startsWith("--pdf="))?.slice(6);
async function run() {
  if (!pdf) throw new Error("--pdf gerekli");
  const packed = process.argv.includes("--packaged");
  const fs = require("node:fs/promises");
  const app = await _electron.launch({
    executablePath: packed
      ? path.join(root, "release/win-unpacked/YKS Atölye.exe")
      : undefined,
    args: [
      ...(packed ? [] : [root]),
      "--user-data-dir=" +
        path.join(root, "test-results", "false-ocr-" + Date.now()),
    ],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
  });
  try {
    const page = await app.firstWindow();
    await page.evaluate(() =>
      localStorage.setItem(
        "yks-voice-v2",
        JSON.stringify({ autoStart: false }),
      ),
    );
    await page.reload();
    await page.locator('input[type=file][accept*="pdf"]').setInputFiles(pdf);
    const field = page.getByLabel("Sayfa numarası");
    await field.waitFor();
    for (const [p, wanted] of [
      [3, []],
      [4, []],
      [7, []],
      [8, []],
      [9, [1, 2, 3, 4, 5, 6]],
      [10, [7, 8, 9, 10]],
    ]) {
      await field.fill(String(p));
      await field.press("Enter");
      const base = await app.evaluate(({ app }) => app.getPath("userData"));
      await expect
        .poll(
          async () => {
            try {
              const [id] = await fs.readdir(path.join(base, "library"));
              const state = JSON.parse(
                await fs.readFile(
                  path.join(base, "library", id, "state.json"),
                  "utf8",
                ),
              );
              if (!state.study?.verifiedScans?.includes(p)) return null;
              return state.study.questions
                .filter((q) => q.page === p)
                .map((q) => q.number);
            } catch {
              return null;
            }
          },
          { timeout: 30000 },
        )
        .toEqual(wanted);
      console.log(
        "PASS:",
        p,
        wanted.length ? wanted.join(",") : "no spurious question boxes",
      );
      if (p === 9) {
        const cmd = async (text) => {
          await page.keyboard.press("Control+k");
          await page.getByLabel("Kısa komut").fill(text);
          await page.getByLabel("Kısa komut").press("Enter");
        };
        await cmd("a");
        await expect(page.getByLabel("PDF soru 1 cevap A")).toBeAttached();
        await cmd("a");
        await expect(page.getByLabel("PDF soru 1 cevap A")).toBeAttached();
        console.log(
          "PASS: A placed on PDF option and repeated A did not erase it",
        );
        await page.screenshot({
          path: path.join(root, "test-results", "v22-answer.png"),
        });
      }
    }
  } finally {
    await app.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
