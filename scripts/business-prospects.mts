import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { searchBusinesses } from "../lib/business-prospects.ts";

async function main() {
  const [term, area, ...extra] = process.argv.slice(2);
  if (!term || !area || extra.length) {
    throw new Error('Jalankan npm run scrape:business -- "grosir frozen food" "Ciputat"');
  }

  if (existsSync(".env.local")) loadEnvFile(".env.local");
  console.log(JSON.stringify(await searchBusinesses(term, area), null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Pilot scraper gagal.");
  process.exitCode = 1;
});
