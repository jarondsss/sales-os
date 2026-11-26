// Run: node --env-file=env.local scripts/cleanup-old-leads.mts
// Deletes leads with hash-based IDs (not sequential LEAD-000001 format)
// from MASTER_LEADS, RAW_IMPORT, and associated journal metadata.

import { registerHooks } from "node:module";
registerHooks({ resolve: (specifier, context, next) => { try { return next(specifier, context); } catch { return next(`${specifier}.ts`, context); } } });

const { sheetsConnection } = await import("../lib/google-sheets.ts");
const { client, spreadsheetUrl } = sheetsConnection();

const isSequential = (id: unknown) => typeof id === "string" && /^LEAD-\d{6}$/.test(id);
const timeout = 15_000;

// 1. Read all sheets
const ranges = new URLSearchParams({ valueRenderOption: "UNFORMATTED_VALUE" });
for (const r of ["MASTER_LEADS!A:A", "RAW_IMPORT!A:J"]) ranges.append("ranges", r);

const { data } = await client.request<{ valueRanges: { values?: (string | number)[][] }[] }>({
  url: `${spreadsheetUrl}/values:batchGet?${ranges}`, timeout,
});
const [masterCol, rawRows] = data.valueRanges.map((r) => r.values ?? []);

// 2. Find rows to delete in MASTER_LEADS (column A = lead_id)
const masterDeletes: number[] = [];
for (let i = 1; i < masterCol.length; i++) {
  const id = masterCol[i]?.[0];
  if (typeof id === "string" && id.startsWith("LEAD-") && !isSequential(id)) {
    masterDeletes.push(i);
  }
}

// 3. Find rows to delete in RAW_IMPORT (column H = lead_id, index 7)
const rawDeletes: number[] = [];
const batchIds = new Set<string>();
for (let i = 1; i < rawRows.length; i++) {
  const leadId = rawRows[i]?.[7];
  if (typeof leadId === "string" && leadId.startsWith("LEAD-") && !isSequential(leadId)) {
    rawDeletes.push(i);
    const batchId = rawRows[i]?.[0];
    if (typeof batchId === "string") batchIds.add(batchId);
  }
}

// 4. Find journal metadata to delete
const layout = await client.request<{
  sheets: { properties: { sheetId: number; title: string } }[];
  developerMetadata?: { metadataId: number; metadataKey: string; metadataValue?: string }[];
}>({
  url: spreadsheetUrl,
  params: { fields: "sheets(properties(sheetId,title)),developerMetadata(metadataId,metadataKey,metadataValue)" },
  timeout,
});
const sheetIds = Object.fromEntries(layout.data.sheets.map((s) => [s.properties.title, s.properties.sheetId]));
const metaDeletes = (layout.data.developerMetadata ?? [])
  .filter((m) => m.metadataKey === "sales_os_inbound_batch" && batchIds.has(m.metadataValue?.split(":")[0] ?? ""))
  .map((m) => m.metadataId);

console.log(`MASTER_LEADS: ${masterDeletes.length} rows to delete`);
console.log(`RAW_IMPORT: ${rawDeletes.length} rows to delete`);
console.log(`Journal metadata: ${metaDeletes.length} entries to delete`);
console.log(`Batch IDs affected: ${[...batchIds].join(", ") || "(none)"}`);

if (!masterDeletes.length && !rawDeletes.length && !metaDeletes.length) {
  console.log("Nothing to clean up.");
  process.exit(0);
}

// 5. Build batch update requests (delete rows bottom-up to preserve indices)
const requests: object[] = [];

for (const id of metaDeletes) {
  requests.push({ deleteDeveloperMetadata: { dataFilter: { developerMetadataLookup: { metadataId: id } } } });
}

function deleteRowRequests(sheetTitle: string, rowIndices: number[]) {
  const sheetId = sheetIds[sheetTitle];
  if (sheetId === undefined) throw new Error(`Sheet ${sheetTitle} not found`);
  // Sort descending so deletions don't shift indices
  for (const row of [...rowIndices].sort((a, b) => b - a)) {
    requests.push({ deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: row, endIndex: row + 1 } } });
  }
}

deleteRowRequests("RAW_IMPORT", rawDeletes);
deleteRowRequests("MASTER_LEADS", masterDeletes);

// Also clean ENGINE_LOGS rows for affected batch IDs
const logRanges = new URLSearchParams({ valueRenderOption: "UNFORMATTED_VALUE" });
logRanges.append("ranges", "ENGINE_LOGS!A:B");
const logData = await client.request<{ valueRanges: { values?: (string | number)[][] }[] }>({
  url: `${spreadsheetUrl}/values:batchGet?${logRanges}`, timeout,
});
const logRows = logData.data.valueRanges[0]?.values ?? [];
const logDeletes: number[] = [];
for (let i = 1; i < logRows.length; i++) {
  const batchId = logRows[i]?.[1];
  if (typeof batchId === "string" && batchIds.has(batchId)) logDeletes.push(i);
}
if (logDeletes.length) {
  console.log(`ENGINE_LOGS: ${logDeletes.length} rows to delete`);
  deleteRowRequests("ENGINE_LOGS", logDeletes);
}

await client.request({ method: "POST", url: `${spreadsheetUrl}:batchUpdate`, data: { requests }, timeout: 30_000 });
console.log("Cleanup done.");
