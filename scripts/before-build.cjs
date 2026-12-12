// Vite bundles all renderer dependencies and main/preload use only Electron/Node
// builtins. Tell electron-builder not to collect the parent development tree.
module.exports = async () => false;
