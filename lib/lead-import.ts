import { createHash } from "node:crypto";
import { sheetsConnection } from "./google-sheets";

const sourceId = "INBOUND";
const journalKey = "sales_os_inbound_batch";
const firstJournalId = 1_000_000_000;
const timeout = 10_000;
const masterHeaders = "lead_id created_at source_id source_record_id source_url lead_name area contact_channel contact_value consent_status consent_at consent_evidence buying_intent first_car_buyer preferred_model payment_method purchase_timeline budget_dp_idr monthly_budget_idr lead_score score_reason notes updated_at";
const rawHeaders = "batch_id source_id source_file_id row_number source_record_id received_at validation_status lead_id issue processed_at";
const logHeaders = "run_id batch_id engine started_at finished_at status received_count accepted_count duplicate_count invalid_count error_summary";

type Cell = string | number;
type Row = { recordId: string; name: string; area: string; phone: string; issue: string };
type Batch = { fileId: string; rows: Row[] };
type Metadata = { metadataId: number; metadataKey: string; metadataValue?: string };
type Layout = { sheets: { properties: { sheetId: number; title: string } }[]; developerMetadata?: Metadata[] };
export type ImportRowResult = { row_number: number; status: "accepted" | "duplicate" | "invalid"; lead_id: string; issue: string };

export class ImportConflict extends Error {}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function parseRow(value: unknown): Row {
  const input = record(value);
  const id = input?.source_record_id;
  const name = input?.lead_name;
  const area = input?.area;
  const phone = input?.phone;
  const recordId = typeof id === "string" && id.trim().length <= 128 ? id.trim() : "";
  const row = { recordId, name: "", area: "", phone: "", issue: "" };

  if (!input) row.issue = "Baris harus berupa objek JSON.";
  else if (Object.keys(input).some((key) => !["source_record_id", "lead_name", "area", "phone"].includes(key))) row.issue = "Baris memuat kolom yang belum didukung.";
  else if (phone !== undefined && (typeof phone !== "string" || !/^\+62\d{8,13}$/.test(phone))) row.issue = "Nomor HP harus format +62.";
  else if (id !== undefined && (typeof id !== "string" || id.trim().length > 128)) row.issue = "ID record harus teks maksimal 128 karakter.";
  else if (typeof name !== "string" || !name.trim() || name.trim().length > 160) row.issue = "Nama lead wajib diisi, maksimal 160 karakter.";
  else if (area !== undefined && (typeof area !== "string" || area.trim().length > 120)) row.issue = "Area harus teks maksimal 120 karakter.";
  else {
    row.name = name.trim().replace(/\s+/g, " ");
    row.area = typeof area === "string" ? area.trim().replace(/\s+/g, " ") : "";
    row.phone = typeof phone === "string" ? phone : "";
  }
  return row;
}

export function parseImportBatch(value: unknown): Batch | null {
  const input = record(value);
  const fileId = typeof input?.source_file_id === "string" ? input.source_file_id.trim() : "";
  if (!input || Object.keys(input).some((key) => !["source_file_id", "rows"].includes(key))) return null;
  if (!fileId || fileId.length > 128 || !Array.isArray(input.rows) || !input.rows.length || input.rows.length > 100) return null;
  return { fileId, rows: input.rows.map(parseRow) };
}

function digest(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function identity(source: Cell, recordId: Cell, fileId: Cell, row: Cell) {
  return recordId === "" ? JSON.stringify([source, "file-row", fileId, Number(row)]) : JSON.stringify([source, "record", String(recordId).trim()]);
}

function summary(batchId: string, rows: ImportRowResult[], replayed: boolean) {
  let accepted = 0, duplicate = 0, invalid = 0;
  for (const row of rows) {
    if (row.status === "accepted") accepted++;
    else if (row.status === "duplicate") duplicate++;
    else invalid++;
  }
  return { batch_id: batchId, replayed, accepted, duplicate, invalid, rows };
}

function assertHeaders(values: Cell[][], headers: string) {
  const expected = headers.split(" ");
  if (!expected.every((name, index) => values[0]?.[index] === name)) {
    throw new Error("Spreadsheet headers do not match the import schema");
  }
}

function nextSequentialId(leadIds: Set<string>) {
  let max = 0;
  for (const id of leadIds) {
    const match = /^LEAD-(\d+)$/.exec(id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return max + 1;
}

function buildRows(batch: Batch, master: Cell[][], raw: Cell[][]) {
  const known = new Map<string, string | null>();
  const leadIds = new Set<string>();
  function remember(key: string, leadId: string) {
    known.set(key, known.has(key) && known.get(key) !== leadId ? null : leadId);
  }

  for (const [leadId, , source, recordId] of master.slice(1)) {
    if (typeof leadId !== "string" || !leadId) continue;
    leadIds.add(leadId);
    if (source === sourceId && recordId !== undefined && String(recordId).trim()) {
      remember(identity(source, recordId, "", 0), leadId);
    }
  }
  for (const [, source, fileId, row, recordId, , status, leadId] of raw.slice(1)) {
    if (source === sourceId && fileId && (recordId === undefined || recordId === "") && row && (status === "accepted" || status === "duplicate") && typeof leadId === "string" && leadIds.has(leadId)) {
      remember(identity(source, "", fileId, row), leadId);
    }
  }

  let nextSeq = nextSequentialId(leadIds);
  const leads: { id: string; row: Row }[] = [];
  const results = batch.rows.map((row, index): ImportRowResult => {
    const rowNumber = index + 1;
    const key = identity(sourceId, row.recordId, batch.fileId, rowNumber);
    const match = known.get(key);
    const issue = row.issue || (match === null ? "ID sumber ambigu di workbook." : "");

    if (issue) return { row_number: rowNumber, status: "invalid", lead_id: "", issue };
    if (match) return { row_number: rowNumber, status: "duplicate", lead_id: match, issue: "Lead sudah tercatat." };
    const id = `LEAD-${String(nextSeq++).padStart(6, "0")}`;
    leadIds.add(id);
    remember(key, id);
    leads.push({ id, row });
    return { row_number: rowNumber, status: "accepted", lead_id: id, issue: "" };
  });
  return { leads, results };
}

function nextJournalId(layout: Layout) {
  const metadata = layout.developerMetadata ?? [];
  const usedIds = new Set(metadata.map((item) => item.metadataId));
  let next = firstJournalId;
  for (const item of metadata) {
    if (item.metadataKey === journalKey) next = Math.max(next, item.metadataId + 1);
  }
  while (usedIds.has(next)) next++;
  return next;
}

function appendRows(layout: Layout, title: string, rows: Cell[][]) {
  const sheet = layout.sheets.find((item) => item.properties.title === title);
  if (!sheet) throw new Error(`Missing import sheet ${title}`);
  return {
    appendCells: {
      sheetId: sheet.properties.sheetId,
      rows: rows.map((row) => ({ values: row.map((value) => ({ userEnteredValue: typeof value === "number" ? { numberValue: value } : { stringValue: value } })) })),
      fields: "userEnteredValue",
    },
  };
}

function timestamp() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().replace("Z", "+07:00");
}

export async function importInboundBatch(batch: Batch) {
  const { client, spreadsheetUrl } = sheetsConnection();
  const batchId = `BATCH-${digest([sourceId, batch.fileId]).slice(0, 24)}`;
  const fingerprint = digest(batch.rows);
  const markerValue = `${batchId}:${fingerprint}`;
  const startedAt = timestamp();
  const ranges = new URLSearchParams({ valueRenderOption: "UNFORMATTED_VALUE" });
  for (const range of ["MASTER_LEADS!A1:W1", "MASTER_LEADS!A2:D", "RAW_IMPORT!A1:J", "ENGINE_LOGS!A1:K1", "SOURCE_REGISTRY!A1:C"]) {
    ranges.append("ranges", range);
  }
  async function readLayout() {
    return (await client.request<Layout>({ url: spreadsheetUrl, params: { fields: "sheets(properties(sheetId,title)),developerMetadata(metadataId,metadataKey,metadataValue)" }, timeout })).data;
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const layout = await readLayout();
    const generation = nextJournalId(layout);
    const marker = layout.developerMetadata?.find((item) => item.metadataKey === journalKey && item.metadataValue?.startsWith(`${batchId}:`));
    if (marker && marker.metadataValue !== markerValue) {
      throw new ImportConflict("ID file sudah dipakai untuk isi berbeda. Gunakan ID file baru.");
    }

    const { data } = await client.request<{ valueRanges: { values?: Cell[][] }[] }>({ url: `${spreadsheetUrl}/values:batchGet?${ranges}`, timeout });
    const [masterHeader, masterBody, raw, logs, sources] = data.valueRanges.map((range) => range.values ?? []);
    assertHeaders(masterHeader, masterHeaders);
    assertHeaders(raw, rawHeaders);
    assertHeaders(logs, logHeaders);
    assertHeaders(sources, "source_id source_name source_type");

    if (marker) {
      const previous = raw.slice(1).filter((row) => row[0] === batchId).map((row): ImportRowResult => {
        const status = row[6];
        if (status !== "accepted" && status !== "duplicate" && status !== "invalid") throw new Error("Unexpected stored import status");
        return { row_number: Number(row[3]), status, lead_id: String(row[7] ?? ""), issue: String(row[8] ?? "") };
      }).sort((left, right) => left.row_number - right.row_number);
      if (previous.length !== batch.rows.length || previous.some((row, index) => row.row_number !== index + 1)) {
        throw new ImportConflict("Staging batch lama tidak lengkap. Cek RAW_IMPORT sebelum mencoba lagi.");
      }
      return summary(batchId, previous, true);
    }

    if (raw.slice(1).some((row) => row[0] === batchId)) {
      throw new ImportConflict("Staging batch sudah ada tanpa jurnal impor. Cek RAW_IMPORT sebelum mencoba lagi.");
    }

    if (!sources.slice(1).some((row) => row[0] === sourceId && row[2] === "inbound")) {
      throw new ImportConflict("Sumber INBOUND belum tersedia di SOURCE_REGISTRY.");
    }

    const { leads, results } = buildRows(batch, [masterHeader[0], ...masterBody], raw);
    const report = summary(batchId, results, false);
    const finishedAt = timestamp();
    // Each successful import claims the next ID in the same atomic write as its rows.
    const requests: object[] = [{ createDeveloperMetadata: { developerMetadata: {
      metadataId: generation, metadataKey: journalKey, metadataValue: markerValue,
      location: { spreadsheet: true }, visibility: "DOCUMENT",
    } } }];
    requests.push(appendRows(layout, "RAW_IMPORT", results.map((result, index) => [
      batchId, sourceId, batch.fileId, result.row_number, batch.rows[index].recordId, startedAt,
      result.status, result.lead_id, result.issue, finishedAt,
    ])));
    if (leads.length) requests.push(appendRows(layout, "MASTER_LEADS", leads.map(({ id, row }) => [
      id, finishedAt, sourceId, row.recordId, "", row.name, row.area, row.phone ? "whatsapp" : "", row.phone, "unknown", "", "",
      "unknown", "unknown", "", "unknown", "", "", "", "", "", "", finishedAt,
    ])));
    requests.push(appendRows(layout, "ENGINE_LOGS", [[
      `RUN-${batchId.slice(6)}`, batchId, "inbound_json", startedAt, finishedAt, "completed",
      batch.rows.length, report.accepted, report.duplicate, report.invalid, report.invalid ? "Lihat alasan per baris di RAW_IMPORT." : "",
    ]]));

    try {
      await client.request({ method: "POST", url: `${spreadsheetUrl}:batchUpdate`, data: { requests }, timeout });
      return report;
    } catch (error) {
      if (nextJournalId(await readLayout()) === generation) throw error;
    }
  }
  throw new ImportConflict("Ada impor lain yang sedang berjalan. Coba ulang dengan ID file yang sama.");
}
