const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const LOADER = path.join(__dirname, "..", "google-calendar.js");

function writePackage(dir, name, source) {
  const pkgDir = path.join(dir, "node_modules", ...name.split("/"));
  fs.mkdirSync(pkgDir, { recursive: true });
  fs.writeFileSync(path.join(pkgDir, "package.json"), JSON.stringify({ name, main: "index.js" }));
  fs.writeFileSync(path.join(pkgDir, "index.js"), source);
}

/**
 * Load google-calendar.js in a separate node process, from a temp directory
 * whose node_modules holds only the given stub packages. This exercises Node's
 * real module resolution rather than jest's module registry.
 */
function loadWith({ standalone, legacy }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gcal-loader-"));
  try {
    fs.copyFileSync(LOADER, path.join(dir, "google-calendar.js"));
    if (standalone === "ok") {
      writePackage(dir, "@googleapis/calendar",
        "exports.auth = { from: 'standalone' }; exports.calendar = () => 'standalone';");
    } else if (standalone === "broken") {
      writePackage(dir, "@googleapis/calendar", "require('googleapis-common');");
    }
    if (legacy) {
      writePackage(dir, "googleapis",
        "exports.google = { auth: { from: 'googleapis' }, calendar: () => 'googleapis' };");
    }

    const script =
      "const c = require('./google-calendar.js');" +
      "process.stdout.write(JSON.stringify({ auth: c.auth.from, calendar: c.calendar() }));";
    const env = { ...process.env };
    delete env.NODE_PATH;
    const result = spawnSync(process.execPath, ["-e", script], { cwd: dir, env, encoding: "utf8" });
    return {
      status: result.status,
      loaded: result.status === 0 ? JSON.parse(result.stdout) : null,
      stderr: result.stderr
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

describe("google-calendar loader", () => {
  it("exposes the auth and calendar exports of @googleapis/calendar", () => {
    const { auth, calendar } = require("@googleapis/calendar");
    const loaded = require("../google-calendar.js");
    expect(loaded.auth).toBe(auth);
    expect(loaded.calendar).toBe(calendar);
    expect(typeof loaded.auth.OAuth2).toBe("function");
    expect(typeof loaded.auth.fromJSON).toBe("function");
  });

  it("prefers @googleapis/calendar when both packages are installed", () => {
    const { status, loaded } = loadWith({ standalone: "ok", legacy: true });
    expect(status).toBe(0);
    expect(loaded).toEqual({ auth: "standalone", calendar: "standalone" });
  });

  it("falls back to googleapis when @googleapis/calendar is not installed yet", () => {
    const { status, loaded } = loadWith({ standalone: null, legacy: true });
    expect(status).toBe(0);
    expect(loaded).toEqual({ auth: "googleapis", calendar: "googleapis" });
  });

  it("names @googleapis/calendar when neither package is installed", () => {
    const { status, stderr } = loadWith({ standalone: null, legacy: false });
    expect(status).not.toBe(0);
    expect(stderr).toMatch(/Cannot find module '@googleapis\/calendar'/);
  });

  it("reports a broken @googleapis/calendar install instead of falling back", () => {
    const { status, stderr } = loadWith({ standalone: "broken", legacy: true });
    expect(status).not.toBe(0);
    expect(stderr).toMatch(/Cannot find module 'googleapis-common'/);
  });
});
