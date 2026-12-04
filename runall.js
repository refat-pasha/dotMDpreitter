const { spawnSync } = require("child_process");
const suites = [
  ["unit (markdown/notes/store/exporters)", "selftest.js"],
  ["api (auth + storage + isolation)", "apitest.js"],
  ["cloud client contract", "cloudtest.js"],
  ["desktop shell (Electron wrapper)", "desktop/desktop-selftest.js"],
];
let bad = 0;
for (const [name, file] of suites) {
  const r = spawnSync(process.execPath, [file], { encoding: "utf8" });
  const out = String(r.stdout || "");
  const m = /(\d+) passed, (\d+) failed/.exec(out);
  const p = m ? m[1] : "?";
  const f = m ? m[2] : "?";
  const failed = f !== "0" || r.status !== 0;
  if (failed) bad++;
  console.log(String(failed ? "FAIL" : "OK  ") + "  " + String(p).padStart(3) + " passed  " + name);

  /* A failing suite is useless without the assertions that failed: this output
     is what shows up in CI when a platform-specific test breaks. */
  if (failed) {
    const detail = out.split(/\r?\n/).filter((line) =>
      /(\u2717|harness error|SyntaxError|TypeError|ReferenceError)/i.test(line));
    console.log("      " + (detail.length ? detail.join("\n      ") : "(no assertion detail captured)"));
    if (r.stderr) console.log("      " + String(r.stderr).trim().split(/\r?\n/).slice(-5).join("\n      "));
  }
}
console.log("\n" + (bad ? bad + " suite(s) failing" : "All suites green"));
process.exit(bad ? 1 : 0);
