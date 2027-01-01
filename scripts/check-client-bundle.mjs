import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { config as loadEnv } from "dotenv";

const envLocal = resolve(process.cwd(), ".env.local");
if (existsSync(envLocal)) {
  loadEnv({ path: envLocal });
}

const staticDir = resolve(process.cwd(), ".next", "static");
if (!existsSync(staticDir)) {
  console.error("Build output not found at .next/static. Run `npm run build` first.");
  process.exit(1);
}

const forbiddenNeedles = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "N8N_DISPATCH_SECRET",
  "N8N_CALLBACK_SECRET",
  "N8N_WEBHOOK_BASE_URL",
];

if (process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY.length >= 20) {
  forbiddenNeedles.push(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

const files = walk(staticDir);
const leaks = [];

for (const file of files) {
  const text = readFileSync(file, "utf8");
  for (const needle of forbiddenNeedles) {
    if (text.includes(needle)) {
      leaks.push({ file, needle: needle.slice(0, 28) });
    }
  }
}

if (leaks.length > 0) {
  console.error("Client bundle secret scan FAILED:");
  for (const leak of leaks) {
    console.error(` - Found "${leak.needle}" in ${leak.file}`);
  }
  process.exit(1);
}

console.log(`Client bundle secret scan passed (${files.length} static files checked).`);
