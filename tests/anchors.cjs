const { _electron, expect } = require("@playwright/test");
const { mkdtemp } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");

(async () => {
  const profile = await mkdtemp(join(tmpdir(), "yks-links-"));
  const app = await _electron.launch({
    args: [resolve("."), "--user-data-dir=" + profile],
  });
  try {
    const win = await app.firstWindow();
    const menu = () => win.locator(".screen-menu summary").click();
    await menu();
    await win
      .getByRole("button", { name: "PDF kütüphanesi", exact: true })
      .click();
    await expect(win.locator(".stitch-workspace iframe")).toHaveAttribute(
      "title",
      "PDF kütüphanesi",
    );
    await menu();
    await win
      .getByRole("button", { name: "Çalışma masası", exact: true })
      .click();
    await menu();
    await win.getByRole("button", { name: "Özgün örnek PDF’yi aç" }).click();
    const reader = win.frameLocator(".stitch-workspace iframe");
    const canvas = reader.getByLabel("Çizim alanı");
    await expect(canvas).toBeVisible();
    await expect(reader.locator(".rendering")).toHaveCount(0);
    await menu();
    await win
      .getByRole("button", { name: "Kesiti nota al", exact: true })
      .click();
    const bounds = await canvas.boundingBox();
    await win.mouse.move(bounds.x + 90, bounds.y + 215);
    await win.mouse.down();
    await win.mouse.move(bounds.x + 250, bounds.y + 365, { steps: 12 });
    await win.mouse.up();
    const note = win.getByLabel("Defter notu");
    await expect(note).toBeVisible();
    await note.fill("- [ ] Bu kesiti yeniden çöz");
    await win
      .getByRole("button", { name: "PDF kesitini kaynağında aç" })
      .click();
    const anchor = reader.getByRole("button", { name: /Bağlı PDF kesiti/ });
    await expect(anchor).toBeInViewport();
    const rect = await anchor.boundingBox();
    expect(rect.width).toBeGreaterThan(20);
    await menu();
    await win
      .getByRole("button", { name: "Çalışma masası", exact: true })
      .click();
    await win
      .frameLocator(".stitch-workspace iframe")
      .getByRole("button", { name: /Bu kesiti yeniden çöz/ })
      .click();
    await expect(anchor).toBeInViewport();
    if (process.env.YKS_CAPTURE) {
      await win.screenshot({ path: "docs/assets/pdf-kesit-baglantisi.png" });
    }
    await expect
      .poll(() =>
        win.evaluate(async () =>
          (await window.desktop.getNotebook()).some(
            (card) =>
              card.body.includes("Bu kesiti yeniden çöz") &&
              card.region?.width > 0,
          ),
        ),
      )
      .toBe(true);
    await win.reload();
    const deskButton = win.getByRole("button", { name: "Bugün", exact: true });
    if (await deskButton.isVisible()) await deskButton.click();
    const linked = win
      .frameLocator(".stitch-workspace iframe")
      .getByRole("button", { name: /Bu kesiti yeniden çöz/ });
    await expect(linked).toBeVisible();
    if (process.env.YKS_CAPTURE) {
      await win.screenshot({ path: "docs/assets/calisma-masasi-37.png" });
    }
    await linked.click();
    await expect(anchor).toBeInViewport();
    console.log("PASS: workspace navigation, PDF crop and linked task anchor.");
  } finally {
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
