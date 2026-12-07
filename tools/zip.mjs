/** Packs the extension for the Chrome Web Store / Edge Add-ons: dist/salesforce-limits-<version>.zip. */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
const FILES = ["manifest.json", "popup.html", "page.html", "styles.css", "src", "icons"];
const out = path.join(ROOT, "dist", `salesforce-limits-${version}.zip`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.rmSync(out, { force: true });
// bsdtar (Windows' own tar.exe, and macOS tar) writes real zip files with --format zip
const tar = process.platform === "win32" ? "C:/Windows/System32/tar.exe" : "tar";
execFileSync(tar, ["--format", "zip", "-cf", out, ...FILES], { cwd: ROOT });
console.log(`${out} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
