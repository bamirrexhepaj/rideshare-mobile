// Përdorimi: node --env-file=.env.local scripts/apply-sql.mjs schema-java12.sql
// Ekzekuton çdo deklaratë veç e veç përmes driver-it Neon (HTTP nuk pranon disa deklarata).
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL mungon");
const sql = neon(process.env.DATABASE_URL);

function split(text) {
  const out = []; let cur = ""; let dollar = false; let quote = false;
  const lines = text.split(/\r?\n/).filter((line) => !/^\s*--/.test(line)).join("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const ch = lines[i];
    if (!quote && lines.startsWith("$$", i)) { dollar = !dollar; cur += "$$"; i += 1; continue; }
    if (!dollar && ch === "'") quote = !quote;
    if (!dollar && !quote && ch === ";") { if (cur.trim()) out.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

for (const file of process.argv.slice(2)) {
  const statements = split(readFileSync(file, "utf8"));
  for (const statement of statements) await sql.query(statement);
  console.log(`${file}: ${statements.length} deklarata u aplikuan`);
}
