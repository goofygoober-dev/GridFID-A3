// Builds seed/seed.sql from seed/export/{ideas,goals}/*.json (an export of the claude.ai vault).
// seed/ is gitignored because it holds your personal data and this repo is public.
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
const root = new URL("../seed/", import.meta.url).pathname;
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const lines = [];
for (const col of ["ideas", "goals"]) {
  const dir = join(root, "export", col);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter(f => f.endsWith(".json"))) {
    const id = f.replace(/\.json$/, "");
    const data = JSON.stringify(JSON.parse(readFileSync(join(dir, f), "utf8")));
    lines.push(`INSERT OR REPLACE INTO docs (collection,id,data) VALUES (${q(col)},${q(id)},${q(data)});`);
  }
}
writeFileSync(join(root, "seed.sql"), lines.join("\n") + "\n");
console.log(`seed.sql: ${lines.length} documents`);
