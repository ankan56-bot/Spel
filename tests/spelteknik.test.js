// Kör: node tests/spelteknik.test.js – klassiska spelföringslägen för den ärliga datorn (tools/spelteknik.js).
// Kräver dds/build/cli (bash dds/build-native.sh); saknas den hoppas testet över.
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
if (!fs.existsSync(path.join(__dirname, "../dds/build/cli"))) { console.log("Hoppar över – dds/build/cli saknas"); process.exit(0); }
const r = spawnSync(process.execPath, [path.join(__dirname, "../tools/spelteknik.js"), "32", "3", "--test"], { encoding: "utf8" });
if (r.status !== 0) { console.error(r.stdout); process.exit(1); }
console.log("spelteknik.test.js: ok");
