const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const revision = (title, body) => digest(JSON.stringify([title, body]));
const maxSize = 1024 * 1024;
const markdownFile = (name) =>
  typeof name === "string" &&
  name === path.basename(name) &&
  /^[^\\/:<>|?*\u0000-\u001f]+\.md$/i.test(name);

function decode(text, name) {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const heading = clean.match(/^# ([^\n]+)\n*/);
  return {
    title: heading ? heading[1] : path.basename(name, path.extname(name)),
    body: heading ? clean.slice(heading[0].length) : clean,
  };
}
function changes(local, disk, base) {
  if (local === disk) return "same";
  if (local === base) return "pull";
  if (disk === base) return "push";
  return "conflict";
}
function registerMarkdown(ipcMain, app, dialog, BrowserWindow) {
  const setting = () =>
    path.join(app.getPath("userData"), "markdown-folder.json");
  const folder = async () => {
    try {
      return JSON.parse(await fs.readFile(setting(), "utf8")).folder;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return null;
    }
  };
  ipcMain.handle("markdown:folder", folder);
  ipcMain.handle("markdown:choose", async (event) => {
    const result = await dialog.showOpenDialog(
      BrowserWindow.fromWebContents(event.sender),
      {
        title: "Markdown not klasörü",
        properties: ["openDirectory", "createDirectory"],
      },
    );
    if (result.canceled) return folder();
    const selected = await fs.realpath(result.filePaths[0]);
    await fs.writeFile(setting(), JSON.stringify({ folder: selected }));
    return selected;
  });
  ipcMain.handle("markdown:disconnect", async () => {
    await fs.rm(setting(), { force: true });
  });
  let queue = Promise.resolve();
  ipcMain.handle("markdown:sync", (_, expectedFolder, notes) => {
    const next = queue.then(async () => {
      const directory = await folder();
      if (!directory || directory !== expectedFolder)
        return { patches: [], imports: [], conflicts: 0 };
      return syncFolder(directory, notes);
    });
    queue = next.catch(() => {});
    return next;
  });
}
async function syncFolder(directory, notes) {
  if (!Array.isArray(notes) || notes.length > 5000)
    throw new Error("Not listesi çok büyük.");
  const root = await fs.realpath(directory);
  if (root !== directory)
    throw new Error("Markdown klasörünün konumu değişti.");
  const folderId = digest(root);
  const files = new Map();
  const entries = (await fs.readdir(root, { withFileTypes: true })).filter(
    (entry) => entry.isFile() && markdownFile(entry.name),
  );
  if (entries.length > 1000)
    throw new Error("Markdown eşitleme en fazla 1000 dosya destekler.");
  for (const entry of entries) {
    const file = path.join(root, entry.name);
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.size > maxSize) continue;
    const bytes = await fs.readFile(file);
    if (bytes.length > maxSize || bytes.includes(0)) continue;
    files.set(entry.name.toLowerCase(), {
      file,
      bytes,
      name: entry.name,
      ...decode(bytes.toString("utf8"), entry.name),
    });
  }
  const patches = [],
    imports = [];
  let conflicts = 0;
  const encode = (title, body) => Buffer.from("# " + title + "\n\n" + body);
  const metadata = (file, title, body) => ({
    folderId,
    file,
    revision: revision(title, body),
  });
  for (const note of notes) {
    if (
      !note ||
      !/^[\w-]{1,90}$/.test(note.id) ||
      typeof note.title !== "string" ||
      typeof note.body !== "string"
    )
      continue;
    const title = note.title.replace(/[\r\n]+/g, " ").trim() || "Yeni not";
    const body = note.body.replace(/\r\n/g, "\n");
    const content = encode(title, body);
    const linked =
      note.markdown?.folderId === folderId && markdownFile(note.markdown.file);
    if (linked) {
      const name = note.markdown.file;
      const disk = files.get(name.toLowerCase());
      if (!disk) continue;
      files.delete(name.toLowerCase());
      const change = changes(
        revision(title, body),
        revision(disk.title, disk.body),
        note.markdown.revision,
      );
      if (change === "conflict") {
        const conflictId =
          "md-" + digest(JSON.stringify([note.id, title, body])).slice(0, 36);
        imports.push({ id: conflictId, title: title + " (yerel sürüm)", body });
        conflicts++;
      }
      if (change === "pull" || change === "conflict") {
        patches.push({
          id: note.id,
          title: disk.title,
          body: disk.body,
          markdown: metadata(disk.name, disk.title, disk.body),
        });
      } else if (change === "push" && content.length <= maxSize) {
        const temporary = path.join(root, ".yks-" + randomUUID() + ".tmp");
        try {
          await fs.writeFile(temporary, content, { flag: "wx" });
          const stat = await fs.lstat(disk.file);
          if (!(
            stat.isFile() && (await fs.readFile(disk.file)).equals(disk.bytes)
          ))
            continue;
          await fs.rename(temporary, disk.file);
          patches.push({
            id: note.id,
            markdown: metadata(disk.name, title, body),
          });
        } finally {
          await fs.rm(temporary, { force: true });
        }
      } else if (
        change === "same" &&
        note.markdown.revision !== revision(title, body)
      ) {
        patches.push({
          id: note.id,
          markdown: metadata(disk.name, title, body),
        });
      }
    } else if (
      content.length <= maxSize &&
      (body.trim() || title !== "Yeni not")
    ) {
      const name = "yks-" + note.id + ".md";
      const target = path.join(root, name);
      try {
        await fs.writeFile(target, content, { flag: "wx" });
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
        const disk = files.get(name.toLowerCase());
        if (!disk?.bytes.equals(content)) continue;
        files.delete(name.toLowerCase());
      }
      patches.push({ id: note.id, markdown: metadata(name, title, body) });
    }
  }
  for (const { name, title, body } of files.values())
    imports.push({
      id: "md-" + digest(folderId + ":" + name.toLowerCase()).slice(0, 36),
      title,
      body,
      markdown: metadata(name, title, body),
    });
  return { patches, imports, conflicts };
}
module.exports = { registerMarkdown, syncFolder };
