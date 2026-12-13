const { spawn } = require("node:child_process");
const { mkdtemp, writeFile, readFile, stat } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { resolve, join } = require("node:path");
const { chromium } = require("@playwright/test");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
(async () => {
  const file = resolve(process.argv[2] || "release/yaprak-4/Yaprak.exe");
  let last = 0,
    stable = false;
  for (let i = 0; i < 150 && !stable; i++) {
    const size = await stat(file)
      .then((result) => result.size)
      .catch(() => 0);
    stable = size > 100_000_000 && size === last;
    last = size;
    if (!stable) await wait(1000);
  }
  if (!stable) throw Error("Windows package not ready.");
  const profile = await mkdtemp(join(tmpdir(), "yks-shypact-"));
  await writeFile(join(profile, "backup-before-3.0"), "existing");
  const app = spawn(
    file,
    [
      "--remote-debugging-port=0",
      "--user-data-dir=" + profile,
      "--use-fake-device-for-media-stream",
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  let browser;
  try {
    let port;
    for (let i = 0; i < 45 && !port; i++) {
      port = await readFile(join(profile, "DevToolsActivePort"), "utf8")
        .then((t) => t.split(/\r?\n/)[0])
        .catch(() => null);
      if (!port) await wait(1000);
    }
    if (!port) throw Error("Windows package did not launch.");
    browser = await chromium.connectOverCDP("http://127.0.0.1:" + port);
    const context = browser.contexts()[0],
      page = context.pages()[0] || (await context.waitForEvent("page"));
    const started = Date.now();
    page.on("pageerror", (error) => console.log(error.message));
    page.on("requestfailed", (r) =>
      console.log(r.url().slice(0, 100), r.failure()),
    );
    page.on("framenavigated", (f) =>
      console.log(Date.now() - started, f.url().slice(0, 100)),
    );
    await page
      .frameLocator(".stitch-workspace iframe")
      .locator("#home-todo-input")
      .waitFor({ timeout: 30000 })
      .catch(async (error) => {
        console.log((await page.locator("body").innerText()).slice(0, 300));
        throw error;
      });
    console.log("Home ready ms", Date.now() - started);
    await page.locator(".screen-menu summary").click();
    await page
      .getByRole("button", { name: "Özgün örnek PDF’yi aç", exact: true })
      .click();
    await page.getByLabel("Çizim alanı").waitFor();
    console.log(
      "PASS: final portable EXE opened and rendered its sample PDF. Size:",
      last,
    );
    await (
      await browser.newBrowserCDPSession()
    )
      .send("Browser.close")
      .catch(() => {});
  } finally {
    await browser?.close().catch(() => {});
    app.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
