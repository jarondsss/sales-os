// Run: node scripts/lead-import-check.mts
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({ resolve: (specifier, context, next) => { try { return next(specifier, context); } catch { return next(`${specifier}.ts`, context); } } });
const { parseImportBatch } = await import("../lib/lead-import.ts");

const batch = parseImportBatch({ source_file_id: "PROSPECT-MAP-1", rows: [
  { source_record_id: "MAP-1", lead_name: "Toko A", phone: "+6281234567890" },
  { lead_name: "Toko B", phone: "0812" },
  { lead_name: "Toko C" },
] });
assert.equal(batch?.rows[0].phone, "+6281234567890");
assert.equal(batch?.rows[0].issue, "");
assert.equal(batch?.rows[1].issue, "Nomor HP harus format +62.");
assert.equal(batch?.rows[2].phone, "");
console.log("lead-import ok");
