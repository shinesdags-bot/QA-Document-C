import { access, readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const exec = promisify(execFile);
const project = dirname(dirname(fileURLToPath(import.meta.url)));
const required = ["index.html", "config.js", "qa-backend.js", "native-bridge.js", "hark.js", "README.md", "xplicitdags-logo.jpeg"];

for (const file of required) await access(join(project, file));
const html = await readFile(join(project, "index.html"), "utf8");
const backend = await readFile(join(project, "qa-backend.js"), "utf8");
if (html.includes("2027-01-15")) throw new Error("Sample inspection date is still present");
if (!html.includes("No inspection date set")) throw new Error("Inspection-date empty state is missing");
if (!html.includes("Created By XplicitDags")) throw new Error("Creator credit is missing");
if (!backend.includes("pageSize = 1000")) throw new Error("Paginated data loading is missing");
await exec("node", ["--check", join(project, "qa-backend.js")]);
console.log("Validation passed");
