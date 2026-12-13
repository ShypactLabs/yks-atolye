// SPDX-FileCopyrightText: 2026 Çağdaş Yusuf / Shypact Labs (github.com/cagdas-y)
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
const {
  app,
  clipboard,
  nativeImage,
  BrowserWindow,
  ipcMain,
  dialog,
  nativeTheme,
  protocol,
  net,
  session,
  shell,
} = require("electron");
const {
  lockNotebook,
  unlockNotebook,
  format: lockedNotebook,
} = require("./notebookCrypto.cjs");
const tutorService = require("./tutor.cjs");
tutorService.registerTutor(ipcMain);
require("./markdown.cjs").registerMarkdown(ipcMain, app, dialog, BrowserWindow);
app.on("will-quit", tutorService.stopOwnedTutor);
const fs = require("node:fs/promises");
const { COPYFILE_EXCL } = require("node:fs").constants;
const path = require("node:path");
const crypto = require("node:crypto");
const { pathToFileURL } = require("node:url");
protocol.registerSchemesAsPrivileged([
  {
    scheme: "atolye",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);
let win;
ipcMain.handle("note:copy-image", (event, data) => {
  if (
    event.sender !== win?.webContents ||
    typeof data !== "string" ||
    data.length > 12_000_000 ||
    !/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(data)
  )
    throw new Error("Geçersiz not görseli.");
  const image = nativeImage.createFromDataURL(data);
  if (image.isEmpty()) throw new Error("Not görseli okunamadı.");
  clipboard.writeImage(image);
});
ipcMain.handle("page:copy-text", (event, text) => {
  if (
    event.sender !== win?.webContents ||
    typeof text !== "string" ||
    text.length > 500_000
  )
    throw new Error("Sayfa metni kopyalanamadı.");
  clipboard.writeText(text);
});
nativeTheme.themeSource = "dark";
app.setName("Yaprak");
if (!app.commandLine.hasSwitch("user-data-dir"))
  app.setPath("userData", path.join(app.getPath("appData"), "YKS Atolye"));
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
if (!app.requestSingleInstanceLock()) {
  app.quit();
}
app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
});
const root = () => path.join(app.getPath("userData"), "library");
const validId = (id) => {
  if (!/^[a-f0-9]{64}$/.test(id)) throw new Error("Geçersiz belge kimliği");
  return id;
};
const docPath = (id) => path.join(root(), validId(id));
async function atomic(file, data) {
  const temp = file + ".tmp";
  await fs.writeFile(temp, data);
  await fs.rename(temp, file);
}
const appearanceFile = () =>
  path.join(app.getPath("userData"), "appearance.json");
const notebookFile = () => path.join(app.getPath("userData"), "notebook.json");
const learningFile = () => path.join(app.getPath("userData"), "learning.json");
async function baseline30() {
  const home = app.getPath("userData"),
    backup = path.join(home, "backup-before-3.0"),
    marker = path.join(backup, "complete.json");
  try {
    await fs.access(marker);
    return;
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  await fs.mkdir(backup, { recursive: true });
  const copy = async (from, to) => {
    try {
      await fs.copyFile(from, to, COPYFILE_EXCL);
    } catch (e) {
      if (e.code !== "ENOENT" && e.code !== "EEXIST") throw e;
    }
  };
  for (const name of ["notebook.json", "appearance.json", "learning.json"])
    await copy(path.join(home, name), path.join(backup, name));
  const dirs = await fs.readdir(root(), { withFileTypes: true }).catch((e) => {
    if (e.code === "ENOENT") return [];
    throw e;
  });
  for (const dir of dirs.filter(
    (d) => d.isDirectory() && /^[a-f0-9]{64}$/.test(d.name),
  )) {
    const target = path.join(backup, "library", dir.name);
    await fs.mkdir(target, { recursive: true });
    for (const file of ["state.json", "meta.json"])
      await copy(path.join(root(), dir.name, file), path.join(target, file));
  }
  await atomic(
    marker,
    JSON.stringify({
      schema: 1,
      createdAt: new Date().toISOString(),
      sourcePDFs: "../library",
    }),
  );
}
let learningWrites = Promise.resolve();
ipcMain.handle("learning:load", async () => {
  try {
    return JSON.parse(await fs.readFile(learningFile(), "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
});
ipcMain.handle("learning:save", (_, value) => {
  if (
    value?.version !== 1 ||
    !Array.isArray(value.topics) ||
    !Array.isArray(value.tasks) ||
    !Array.isArray(value.sessions)
  )
    throw new Error("Öğrenme verisi biçimi geçersiz.");
  const data = JSON.stringify(value);
  if (data.length > 12_000_000)
    throw new Error("Öğrenme dosyası sınırı aşıldı.");
  learningWrites = learningWrites
    .catch(() => {})
    .then(() => atomic(learningFile(), data));
  return learningWrites.then(() => true);
});
ipcMain.handle("learning:report", async (_, name, body, format) => {
  if (
    !["md", "json"].includes(format) ||
    typeof body !== "string" ||
    body.length > 12_000_000
  )
    throw new Error("Geçersiz rapor.");
  const selected = await dialog.showSaveDialog(win, {
    defaultPath: path.basename(name) + "." + format,
    filters: [{ name: format.toUpperCase(), extensions: [format] }],
  });
  if (selected.canceled || !selected.filePath) return false;
  if (!selected.filePath.toLowerCase().endsWith("." + format))
    throw new Error("Seçilen çıktı biçimine uygun bir uzantı kullan.");
  await fs.writeFile(selected.filePath, body, "utf8");
  return true;
});
ipcMain.handle("learning:coach", async (_, input) => {
  const url = new URL(input);
  if (
    url.origin !== "https://chatgpt.com" ||
    url.username ||
    url.password ||
    !/^\/(?:g\/[a-zA-Z0-9_-]+\/)?c\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname)
  )
    throw new Error("Özel ChatGPT sohbet adresi gerekli.");
  await shell.openExternal(url.origin + url.pathname);
});
let notebookWrites = Promise.resolve();
ipcMain.handle("notebook:load", async () => {
  try {
    return JSON.parse(await fs.readFile(notebookFile(), "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return [];
    throw e;
  }
});
ipcMain.handle("notebook:save", (_, cards) => {
  if (!Array.isArray(cards) || cards.length > 20000)
    throw new Error("Defter biçimi geçersiz");
  const job = notebookWrites
    .catch(() => {})
    .then(async () => {
      await fs.mkdir(app.getPath("userData"), { recursive: true });
      await atomic(notebookFile(), JSON.stringify(cards));
      return true;
    });
  notebookWrites = job;
  return job;
});
ipcMain.handle("notebook:backup", async (_, cards, passphrase) => {
  if (!Array.isArray(cards) || cards.length > 20000)
    throw new Error("Defter biçimi geçersiz.");
  const r = await dialog.showSaveDialog(win, {
    defaultPath: passphrase
      ? "Yaprak Defterim - şifreli.yksdefter"
      : "Yaprak Defterim.yksdefter",
    filters: [{ name: "Yaprak defter yedeği", extensions: ["yksdefter"] }],
  });
  if (r.canceled) return false;
  if (!r.filePath.toLowerCase().endsWith(".yksdefter"))
    throw new Error("Defter yedeği .yksdefter uzantılı olmalı.");
  const value = { version: 1, cards };
  await atomic(
    r.filePath,
    JSON.stringify(passphrase ? await lockNotebook(value, passphrase) : value),
  );
  return true;
});
ipcMain.handle("notebook:restore", async (_, passphrase) => {
  const r = await dialog.showOpenDialog(win, {
    filters: [
      { name: "Yaprak defter yedeği", extensions: ["yksdefter", "json"] },
    ],
    properties: ["openFile"],
  });
  if (r.canceled) return null;
  const file = r.filePaths[0];
  if ((await fs.stat(file)).size > 80_000_000)
    throw new Error("Defter yedeği 80 MB sınırını aşıyor.");
  const parsed = JSON.parse(await fs.readFile(file, "utf8"));
  const data =
    parsed?.format === lockedNotebook
      ? await unlockNotebook(parsed, passphrase)
      : parsed;
  if (
    data?.version !== 1 ||
    !Array.isArray(data.cards) ||
    data.cards.length > 20000 ||
    data.cards.some(
      (c) =>
        !c ||
        typeof c.id !== "string" ||
        typeof c.body !== "string" ||
        typeof c.title !== "string",
    )
  )
    throw new Error("Defter yedeği geçersiz");
  return data.cards;
});
const applyTheme = (value) => {
  const light = value?.theme === "sand";
  nativeTheme.themeSource = light ? "light" : "dark";
  if (win && !win.isDestroyed()) {
    win.setBackgroundColor(light ? "#ece6da" : "#181b20");
    win.setTitleBarOverlay({
      color: light ? "#e7e0d3" : "#1b1f25",
      symbolColor: light ? "#48463e" : "#d8dce5",
      height: 32,
    });
  }
};
ipcMain.handle("appearance:load", async () => {
  try {
    return JSON.parse(await fs.readFile(appearanceFile(), "utf8"));
  } catch (e) {
    if (e.code === "ENOENT" || e instanceof SyntaxError) return null;
    throw e;
  }
});
let appearanceWrites = Promise.resolve();
ipcMain.handle("appearance:save", (_, value) => {
  if (!value || !["dark", "warm", "sand"].includes(value.theme))
    throw new Error("Geçersiz görünüm");
  applyTheme(value);
  const job = appearanceWrites
    .catch(() => {})
    .then(async () => {
      await fs.mkdir(app.getPath("userData"), { recursive: true });
      await atomic(appearanceFile(), JSON.stringify(value));
      return true;
    });
  appearanceWrites = job;
  return job;
});
async function ingest(name, raw) {
  const bytes = Buffer.from(raw);
  if (!bytes.subarray(0, 1024).includes(Buffer.from("%PDF-")))
    throw new Error("Geçerli bir PDF dosyası seçmelisin.");
  const id = crypto.createHash("sha256").update(bytes).digest("hex");
  const dir = docPath(id);
  await fs.mkdir(dir, { recursive: true });
  await atomic(path.join(dir, "source.pdf"), bytes);
  try {
    await fs.access(path.join(dir, "meta.json"));
  } catch {
    await atomic(
      path.join(dir, "meta.json"),
      JSON.stringify({ id, name: path.basename(name), updatedAt: Date.now() }),
    );
  }
  return id;
}
ipcMain.handle("library:list", async () => {
  await fs.mkdir(root(), { recursive: true });
  const entries = await fs.readdir(root());
  const docs = await Promise.all(
    entries
      .filter((id) => /^[a-f0-9]{64}$/.test(id))
      .map(async (id) => {
        try {
          return JSON.parse(
            await fs.readFile(path.join(docPath(id), "meta.json"), "utf8"),
          );
        } catch {
          return null;
        }
      }),
  );
  return docs.filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt);
});
ipcMain.handle("pdf:open", async () => {
  const result = await dialog.showOpenDialog(win, {
    title: "Çalışacağın PDF’yi seç",
    filters: [{ name: "PDF", extensions: ["pdf"] }],
    properties: ["openFile"],
  });
  if (result.canceled) return null;
  return ingest(
    path.basename(result.filePaths[0]),
    await fs.readFile(result.filePaths[0]),
  );
});
ipcMain.handle("pdf:import", (_, name, bytes) => ingest(name, bytes));
ipcMain.handle("document:load", async (_, id) => {
  const dir = docPath(id);
  let state = null;
  try {
    state = JSON.parse(await fs.readFile(path.join(dir, "state.json"), "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  return {
    meta: JSON.parse(await fs.readFile(path.join(dir, "meta.json"), "utf8")),
    bytes: new Uint8Array(await fs.readFile(path.join(dir, "source.pdf"))),
    state,
  };
});
// Serialize writes so a slow older save can never replace a newer one.
let saves = Promise.resolve();
ipcMain.handle("document:save", (_, id, state) => {
  const job = saves
    .catch(() => {})
    .then(async () => {
      const dir = docPath(id);
      await atomic(path.join(dir, "state.json"), JSON.stringify(state));
      const meta = JSON.parse(
        await fs.readFile(path.join(dir, "meta.json"), "utf8"),
      );
      meta.updatedAt = Date.now();
      meta.page = state.page;
      meta.pages = state.pageCount;
      meta.drawnPages = Object.values(state.pages || {}).filter(
        (p) => p?.marks?.length,
      ).length;
      meta.completedPages = Object.values(state.pages || {}).filter(
        (p) => p?.flag === "done",
      ).length;
      await atomic(path.join(dir, "meta.json"), JSON.stringify(meta));
      return true;
    });
  saves = job;
  return job;
});
ipcMain.handle("pdf:export", async (_, name, raw) => {
  const result = await dialog.showSaveDialog(win, {
    defaultPath: path.basename(name).replace(/\.pdf$/i, "") + " - işaretli.pdf",
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (result.canceled) return false;
  try {
    await fs.writeFile(result.filePath, Buffer.from(raw), { flag: "wx" });
  } catch (e) {
    if (e.code === "EEXIST")
      throw new Error(
        "Mevcut dosya korunuyor. Dışa aktarım için yeni bir dosya adı seç.",
      );
    throw e;
  }
  return true;
});
ipcMain.handle("project:backup", async (_, id, state) => {
  const dir = docPath(id);
  const meta = JSON.parse(
    await fs.readFile(path.join(dir, "meta.json"), "utf8"),
  );
  const result = await dialog.showSaveDialog(win, {
    defaultPath: meta.name.replace(/\.pdf$/i, "") + ".yks",
    filters: [{ name: "Düzenlenebilir Yaprak projesi", extensions: ["yks"] }],
  });
  if (result.canceled) return false;
  if (!result.filePath.toLowerCase().endsWith(".yks"))
    throw new Error("Proje yedeği .yks uzantılı olmalı.");
  await atomic(
    result.filePath,
    JSON.stringify({
      version: 1,
      name: meta.name,
      pdf: (await fs.readFile(path.join(dir, "source.pdf"))).toString("base64"),
      state,
    }),
  );
  return true;
});
ipcMain.handle("project:restore", async () => {
  const result = await dialog.showOpenDialog(win, {
    filters: [{ name: "Yaprak projesi", extensions: ["yks"] }],
    properties: ["openFile"],
  });
  if (result.canceled) return null;
  const project = JSON.parse(await fs.readFile(result.filePaths[0], "utf8"));
  if (
    project.version !== 1 ||
    typeof project.pdf !== "string" ||
    !project.state ||
    !project.state.pages
  )
    throw new Error("Bu proje dosyası desteklenmiyor.");
  const id = await ingest(project.name, Buffer.from(project.pdf, "base64"));
  const stateFile = path.join(docPath(id), "state.json");
  try {
    await fs.copyFile(stateFile, stateFile + ".before-restore-" + Date.now());
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  await atomic(stateFile, JSON.stringify(project.state));
  return id;
});
let startupWarning = "";
ipcMain.handle("app:startup-warning", () => startupWarning);

app
  .whenReady()
  .then(async () => {
    const dist = path.resolve(__dirname, "../dist");
    protocol.handle("atolye", async (request) => {
      const url = new URL(request.url),
        file = path.resolve(dist, "." + decodeURIComponent(url.pathname));
      if (url.host !== "app" || !file.startsWith(dist + path.sep))
        return new Response("Bulunamadı", { status: 404 });
      const response = await net.fetch(pathToFileURL(file).href);
      if (url.pathname === "/runtime/vosk-worker.js") {
        const headers = new Headers(response.headers);
        headers.set(
          "Content-Security-Policy",
          "default-src 'none'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'; connect-src 'self' blob: data:",
        );
        return new Response(response.body, {
          status: response.status,
          headers,
        });
      }
      return response;
    });
    session.defaultSession.setPermissionRequestHandler(
      (webContents, permission, callback, details) =>
        callback(
          webContents.getURL().startsWith("atolye://app/") &&
            (permission === "fullscreen" ||
              (permission === "media" &&
                !!details.mediaTypes?.every((t) => t === "audio"))),
        ),
    );
    win = new BrowserWindow({
      width: 1500,
      height: 980,
      minWidth: 1050,
      minHeight: 720,
      backgroundColor: "#181b20",
      titleBarStyle: "hidden",
      titleBarOverlay: { color: "#1b1f25", symbolColor: "#d8dce5", height: 32 },
      title: "Yaprak",
      icon: path.join(__dirname, "../resources/icon.png"),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, "preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    const url = "atolye://app/index.html";
    let recovering = false;
    const recover = async () => {
      if (recovering || !win || win.isDestroyed()) return;
      recovering = true;
      const { response } = await dialog.showMessageBox(win, {
        type: "error",
        title: "Yaprak",
        message: "Çalışma alanı açılamadı.",
        detail:
          "PDF ve not dosyaların silinmedi. Çalışma alanını yeniden yükleyebilirsin.",
        buttons: ["Yeniden dene", "Kapat"],
        defaultId: 0,
        cancelId: 1,
      });
      recovering = false;
      if (win.isDestroyed()) return;
      if (response === 0) void win.loadURL(url).catch(recover);
      else win.destroy();
    };
    win.webContents.on("render-process-gone", (_, details) => {
      if (details.reason !== "clean-exit") void recover();
    });
    void win.loadURL(url).catch(recover);
    void baseline30().catch((error) => {
      startupWarning =
        "İlk güvenlik yedeği oluşturulamadı. Atölye açıldı. " +
        (error.code ? "(" + error.code + ")" : "");
      if (!win.isDestroyed())
        win.webContents.send("app:startup-warning", startupWarning);
    });
    let closing = false;
    let closeTimer;
    ipcMain.handle("app:ask-save", async (_, switching) => {
      if (closing) clearTimeout(closeTimer);
      return (
        await dialog.showMessageBox(win, {
          type: "question",
          buttons: [
            "Kaydet",
            switching ? "Kaydetmeden değiştir" : "Kaydetmeden çık",
            "İptal",
          ],
          defaultId: 0,
          cancelId: 2,
          title: "Yaprak",
          message: switching
            ? "Belgeyi değiştirmeden önce kaydedilsin mi?"
            : "Kaydedilmemiş değişiklikler kaydedilsin mi?",
          detail: "Orijinal PDF dosyası değişmez.",
        })
      ).response;
    });
    ipcMain.on("app:close-ready", async (_, success) => {
      if (!closing) return;
      clearTimeout(closeTimer);
      if (!success) {
        closing = false;
        return;
      }
      await Promise.all([
        saves.catch(() => {}),
        appearanceWrites.catch(() => {}),
        notebookWrites.catch(() => {}),
      ]);
      win.destroy();
    });
    win.on("close", (e) => {
      if (win.webContents.isCrashed()) return;
      e.preventDefault();
      if (!closing) {
        closing = true;
        win.webContents.send("app:closing");
        closeTimer = setTimeout(async () => {
          if (!closing || win.isDestroyed()) return;
          const { response } = await dialog.showMessageBox(win, {
            type: "warning",
            title: "Yaprak",
            message: "Uygulama kaydetme yanıtı vermedi.",
            detail: "Son düzenlemeler henüz kaydedilmemiş olabilir.",
            buttons: ["Açık tut", "Yine de kapat"],
            defaultId: 0,
            cancelId: 0,
          });
          if (!closing || win.isDestroyed()) return;
          if (response === 1) win.destroy();
          else closing = false;
        }, 8000);
        closeTimer.unref();
      }
    });
  })
  .catch((error) => {
    dialog.showErrorBox("Yaprak açılamadı", String(error.message));
    app.quit();
  });
app.on("window-all-closed", () => app.quit());
