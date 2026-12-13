const { _electron, expect } = require("@playwright/test");
const { mkdtemp, writeFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
(async () => {
  const root = await mkdtemp(join(tmpdir(), "studio-buttons-"));
  const app = await _electron.launch({
    args: [
      resolve("."),
      "--user-data-dir=" + root,
      "--use-fake-device-for-media-stream",
    ],
  });
  const log = [],
    errors = [];
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(6500);
    page.on("pageerror", (e) => errors.push(e.message));
    const f = page.frameLocator(".stitch-workspace iframe"),
      l = (s) => f.locator(s);
    const menu = async (name) => {
      await page.locator(".screen-menu summary").click();
      await page
        .getByRole("navigation", { name: "Atölye ekranları" })
        .getByRole("button", { name, exact: true })
        .click();
    };
    async function go(name) {
      await menu(name);
      await expect(page.locator(".stitch-workspace iframe")).toHaveAttribute(
        "title",
        name,
      );
      await l("body").waitFor();
      if (process.env.YKS_CAPTURE)
        await page.screenshot({ path: join("test-results", name + ".png") });
    }
    async function click(button) {
      const b = typeof button === "string" ? l(button) : button;
      const title = await b.evaluate(
        (el) => el.id || el.getAttribute("aria-label") || el.innerText.trim(),
      );
      await b.click();
      log.push(title);
    }
    async function group(sel, verify) {
      const all = await l(sel).all();
      expect(all.length).toBeGreaterThan(0);
      for (const b of all) {
        await click(b);
        if (verify) await verify(b);
      }
    }
    const pressed = (b) => expect(b).toHaveAttribute("aria-pressed", "true");
    await l("#home-todo-input").waitFor();
    await l("#home-todo-input").fill("Fizik notları");
    await click("#home-todo-add");
    await go("Günlük hedefler");
    await l("#new-task-input").fill("Yarın tekrarla");
    await click("#add-task-form button");
    await expect(l("#task-list input")).toHaveCount(2);
    await l("#task-list input").first().check();
    await expect(l("#study-xp")).toContainText("5 XP");
    await group("button[data-filter]", pressed);
    await expect(l("#task-list input")).toHaveCount(1);
    await go("Ayarlar ve kısayollar");
    await group(".paper-opt", pressed);
    for (const b of await l("[role=switch]").all()) {
      const first = await b.getAttribute("aria-checked");
      await click(b);
      await expect(b).not.toHaveAttribute("aria-checked", first);
      await click(b);
      await expect(b).toHaveAttribute("aria-checked", first);
    }
    await go("Soru ve Pomodoro");
    await group(".opt-btn", pressed);
    await click("#next-q-btn");
    await expect(l("#q-number")).toContainText("2");
    await group("button[data-mins]", pressed);
    await group(".sound-opt", pressed);
    await click(l(".sound-opt").first());
    await click("#timer-toggle");
    await expect(l("#timer-btn-label")).toHaveText("Durdur");
    await click("#timer-reset");
    await expect(l("#timer-btn-label")).toHaveText("Başlat");
    await l("#quick-sol-note").fill("Önce birimleri eşitle");
    await go("PDF kütüphanesi");
    await group("button.h-full");
    await group("button[data-filter]", pressed);
    await click('[aria-label="Liste görünümü"]');
    await click('[aria-label="Izgara görünümü"]');
    await go("Formül ve ispat defteri");
    await group("button[data-group]", async (b) => {
      const cat = await b.getAttribute("data-group");
      await expect(l("article[data-group]:visible")).toHaveCount(
        cat === "all" ? 8 : 4,
      );
    });
    await click("button[data-group=all]");
    await group("button[data-sim]", pressed);
    await group("button[data-jump-search]", async (b) =>
      expect(l("#notebook-search")).toHaveValue(
        await b.getAttribute("data-jump-search"),
      ),
    );
    await l("#notebook-search").fill("");
    await group("button[data-answer]", (b) =>
      expect(b).toHaveAttribute("aria-expanded", "true"),
    );
    for (const b of await f
      .getByRole("button", { name: /PDF Notuna Aktar/ })
      .all())
      await click(b);
    await go("Konu ve PDF analizi");
    await group("button[data-subj]");
    for (const days of [1, 3, 7]) {
      await click("#fsrs-reveal-btn");
      await click('[data-days="' + days + '"]');
    }
    await menu("Özgün örnek PDF’yi aç");
    await f.getByLabel("Çizim alanı").waitFor();
    await group("[data-answer-letter]", pressed);
    await click('[aria-label="Sonraki soru"]');
    await expect(l("#studio-current-q")).toContainText("2");
    await click("[data-tool=formula]");
    await expect(page.locator(".studio-expression")).toBeVisible();
    await page.getByLabel("İfade atölyesini kapat").click();
    await group("[data-tool]:not([data-tool=formula])", pressed);
    await click("[data-tool=pen]");
    await group("[data-color]", pressed);
    await group("[data-paper]", pressed);
    await click('[aria-label="Sonraki sayfa"]');
    await click('[aria-label="Önceki sayfa"]');
    await click('[aria-label="Yer imi ekle"]');
    await pressed(l('[aria-label="Yer imi ekle"]'));
    await group(".rail-switch button", pressed);
    await click(l(".rail-switch button").first());
    await click("#toggle-atlas-btn");
    await expect(l("#formula-atlas")).toBeHidden();
    await click("#toggle-atlas-btn");
    await group(".atlas-tab", pressed);
    await click(".atlas-tab[data-cat=all]");
    await group(".insert-formula-btn");
    await group(".math-btn");
    for (const cmd of await l(".slash-cmd").all()) {
      await l("#clean-note-editor").fill("Kontrol /");
      await click(cmd);
      await expect(l("#slash-menu")).toBeHidden();
      await expect(l("#clean-note-editor")).not.toHaveValue(/Kontrol \//);
    }
    await click("#insert-template-btn");
    await expect(l("#clean-note-editor")).toHaveValue(/Verilenler/);
    await click("#fasikul-toggle-btn");
    await expect(l("#formula-preview")).toBeVisible();
    await click("#clean-draw-toggle");
    await expect(l("#clean-drawing-canvas")).toBeVisible();
    await l("#clean-drawing-canvas").click();
    await click(f.getByRole("button", { name: "Çizimi geri al", exact: true }));
    await click("#ai-summary-btn");
    await click("#note-to-todo-btn");
    await click("#create-flashcard-btn");
    await click("#new-clean-sheet-btn");
    await expect(l("#clean-note-editor")).toHaveValue("");
    await click("#voice-note-btn");
    await expect(l("#voice-note-btn")).toHaveText("Kaydı durdur");
    await click("#voice-note-btn");
    await go("Çalışma masası");
    await click(f.getByRole("button", { name: /PDF veya not ara/ }));
    await expect(l("#lib-search")).toBeVisible();
    expect(errors).toEqual([]);
    console.log("PASS", log.length, "button actions");
  } finally {
    console.log(log.slice(-4), errors);
    await writeFile(
      "test-results/button-audit.json",
      JSON.stringify({ log, errors }, null, 2),
    );
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
