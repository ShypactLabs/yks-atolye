const fs = require("node:fs"),
  path = require("node:path");
const root = path.resolve(__dirname, ".."),
  stage = path.resolve(root, "build-app");
if (path.dirname(stage) !== root || path.basename(stage) !== "build-app")
  throw new Error("Unexpected build directory");
// Only this generated staging directory is replaced. User data lives in AppData.
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
for (const dir of ["dist", "electron", "resources"]) {
  fs.cpSync(path.join(root, dir), path.join(stage, dir), {
    recursive: true,
    filter: (entry) =>
      !/^YKS-2\.2-REHBER|^YKS-3\.0-REHBER/i.test(path.basename(entry)),
  });
}
const source = JSON.parse(
  fs.readFileSync(path.join(root, "package.json"), "utf8"),
);
fs.writeFileSync(
  path.join(stage, "package.json"),
  JSON.stringify({
    name: source.name,
    version: source.version,
    description: source.description,
    main: source.main,
    author: source.author,
    license: source.license,
  }),
);
for (const notice of ["LICENSE", "NOTICE"]) {
  fs.copyFileSync(path.join(root, notice), path.join(stage, notice));
}
console.log(
  "Staged desktop app without unused development or server packages.",
);
