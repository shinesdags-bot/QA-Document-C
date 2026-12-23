import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const project = dirname(root);
const output = join(project, "dist");
const files = [
  "index.html", "config.js", "qa-backend.js", "native-bridge.js", "hark.js",
  "hark.css", "hark-hero.css", "hark-charts.js", "hark-charts.css",
  "chart.js", "datalabels.js", "fflate.js", "supabase.js",
  "mru-logo.png", "mru-logo-official.png", "mru-favicon.png", "xplicitdags-logo.jpeg"
];

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const file of files) await cp(join(project, file), join(output, file));
console.log(`Built ${files.length} files into ${output}`);
