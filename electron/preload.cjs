const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  startupWarning: () => ipcRenderer.invoke("app:startup-warning"),
  onStartupWarning: (handler) => {
    const listener = (_, value) => handler(value);
    ipcRenderer.on("app:startup-warning", listener);
    return () => ipcRenderer.removeListener("app:startup-warning", listener);
  },
  copyNoteImage: (data) => ipcRenderer.invoke("note:copy-image", data),
  copyPageText: (text) => ipcRenderer.invoke("page:copy-text", text),
  tutorStart: () => ipcRenderer.invoke("tutor:start"),
  tutorStatus: () => ipcRenderer.invoke("tutor:status"),
  markdownFolder: () => ipcRenderer.invoke("markdown:folder"),
  chooseMarkdownFolder: () => ipcRenderer.invoke("markdown:choose"),
  disconnectMarkdownFolder: () => ipcRenderer.invoke("markdown:disconnect"),
  syncMarkdown: (folder, cards) =>
    ipcRenderer.invoke("markdown:sync", folder, cards),
  documentModelStatus: () => ipcRenderer.invoke("tutor:document-status"),
  embedDocument: (id, input) =>
    ipcRenderer.invoke("tutor:embed", id, { input }),
  askDocument: (id, payload) =>
    ipcRenderer.invoke("tutor:document", id, payload),
  tutorAsk: (id, payload) => ipcRenderer.invoke("tutor:ask", id, payload),
  tutorCancel: (id) => ipcRenderer.invoke("tutor:cancel", id),
  loadLearning: () => ipcRenderer.invoke("learning:load"),
  saveLearning: (value) => ipcRenderer.invoke("learning:save", value),
  exportCoachReport: (name, body, format) =>
    ipcRenderer.invoke("learning:report", name, body, format),
  openCoach: (url) => ipcRenderer.invoke("learning:coach", url),
  getNotebook: () => ipcRenderer.invoke("notebook:load"),
  saveNotebook: (cards) => ipcRenderer.invoke("notebook:save", cards),
  backupNotebook: (cards, passphrase) =>
    ipcRenderer.invoke("notebook:backup", cards, passphrase),
  restoreNotebook: (passphrase) =>
    ipcRenderer.invoke("notebook:restore", passphrase),
  getAppearance: () => ipcRenderer.invoke("appearance:load"),
  setAppearance: (value) => ipcRenderer.invoke("appearance:save", value),
  list: () => ipcRenderer.invoke("library:list"),
  openPdf: () => ipcRenderer.invoke("pdf:open"),
  importPdf: (name, bytes) => ipcRenderer.invoke("pdf:import", name, bytes),
  load: (id) => ipcRenderer.invoke("document:load", id),
  save: (id, state) => ipcRenderer.invoke("document:save", id, state),
  exportPdf: (name, bytes) => ipcRenderer.invoke("pdf:export", name, bytes),
  backup: (id, state) => ipcRenderer.invoke("project:backup", id, state),
  restore: () => ipcRenderer.invoke("project:restore"),
  askSave: (switching = false) => ipcRenderer.invoke("app:ask-save", switching),
  onClosing: (handler) => {
    const listener = async () => {
      try {
        await handler();
        ipcRenderer.send("app:close-ready", true);
      } catch {
        ipcRenderer.send("app:close-ready", false);
      }
    };
    ipcRenderer.on("app:closing", listener);
    return () => ipcRenderer.removeListener("app:closing", listener);
  },
});
