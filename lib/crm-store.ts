import { createHash, randomUUID } from "node:crypto";
import { canFollowUp, channels, consentStatuses, jakartaToday, nextStages, stages, type Contact, type CrmData, type Event, type Lead, type Order, type Stage, type Task } from "./crm-model";
import { sheetsConnection } from "./google-sheets";
import { isIntent, parseEvidence, scoreLead } from "./lead-score";

const schemas = {
  MASTER_LEADS: "lead_id created_at source_id source_record_id source_url lead_name area contact_channel contact_value consent_status consent_at consent_evidence buying_intent first_car_buyer preferred_model payment_method purchase_timeline budget_dp_idr monthly_budget_idr lead_score score_reason notes updated_at",
  CONTACT_LOG: "contact_id lead_id contacted_at channel direction outcome notes",
  FOLLOW_UP: "task_id lead_id due_at task status completed_at outcome",
  PIPELINE: "event_id lead_id from_stage to_stage changed_at reason",
  SPK_TRACKER: "spk_id lead_id spk_date spk_status leasing_status leasing_decision_date canceled_at delivered_at notes",
  RAW_IMPORT: "batch_id source_id source_file_id row_number source_record_id received_at validation_status lead_id issue processed_at",
  ENGINE_LOGS: "run_id batch_id engine started_at finished_at status received_count accepted_count duplicate_count invalid_count error_summary",
  SETTINGS: "setting_key setting_value description",
  SOURCE_REGISTRY: "source_id source_name source_type source_url intended_use review_status access_notes",
} as const;

type Sheet = keyof typeof schemas;
type Cell = string | number;
type Table = { headers: string[]; rows: Cell[][] };
type Tables = Record<Sheet, Table>;
type Marker = { metadataId: number; metadataKey: string; metadataValue?: string };
type Layout = { sheets: { properties: { title: string; sheetId: number } }[]; developerMetadata?: Marker[] };
export type CrmCommand = Record<string, unknown> & { leadId: string; requestId: string; action: string };
const sheetNames = Object.keys(schemas) as Sheet[];
const journalKey = "sales_os_crm_mutation";
const timeout = 10_000;

export class CrmConflict extends Error {}

function textCell(value: Cell | undefined) { return String(value ?? "").trim(); }

function dateTime(value: Cell | undefined) {
  if (typeof value === "number") {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.round(value * 86_400_000));
    return Number.isNaN(date.valueOf()) || value < 0 ? "" : date.toISOString().replace("Z", "+07:00");
  }
  return textCell(value);
}

function day(value: Cell | undefined) { return dateTime(value).slice(0, 10); }

function timestamp() { return new Date(Date.now() + 25_200_000).toISOString().replace("Z", "+07:00"); }

function oneOf<T extends string>(values: readonly T[], value: unknown): T | undefined {
  return values.find((option) => option === value);
}

function tableRows(tables: Tables, sheet: Sheet) {
  return tables[sheet].rows.slice(1).filter((row) => textCell(row[0]));
}

function activeOrder(orders: Order[], leadId: string) {
  return orders.filter((order) => order.leadId === leadId && order.status !== "canceled" && !order.canceled);
}

function view(tables: Tables): CrmData {
  const events: Event[] = tableRows(tables, "PIPELINE").map((row) => ({ id: textCell(row[0]), leadId: textCell(row[1]), from: textCell(row[2]), to: textCell(row[3]), time: dateTime(row[4]), reason: textCell(row[5]) }));
  const latest = new Map<string, Event>();
  for (const event of events) {
    if (!oneOf(stages, event.to)) continue;
    const previous = latest.get(event.leadId);
    if (!previous || (Date.parse(event.time) || 0) >= (Date.parse(previous.time) || 0)) latest.set(event.leadId, event);
  }
  const orders: Order[] = tableRows(tables, "SPK_TRACKER").map((row) => ({ id: textCell(row[0]), leadId: textCell(row[1]), signed: day(row[2]), status: textCell(row[3]), leasing: textCell(row[4]), decision: day(row[5]), canceled: day(row[6]), delivered: day(row[7]), notes: textCell(row[8]) }));
  const ordersByLead = new Map(orders.filter((order) => order.status !== "canceled" && !order.canceled).map((order) => [order.leadId, order]));
  const leads: Lead[] = tableRows(tables, "MASTER_LEADS").map((row) => {
    const id = textCell(row[0]);
    const order = ordersByLead.get(id);
    const stage = oneOf(stages, latest.get(id)?.to) ?? (order ? order.delivered ? "Delivery" : order.leasing === "approved" ? "Credit Approval" : order.leasing === "rejected" ? "Review" : "SPK" : "New");
    const score = typeof row[19] === "number" ? row[19] : /^\d+$/.test(textCell(row[19])) ? Number(row[19]) : NaN;
    const intent = isIntent(row[12]) ? row[12] : "unknown";
    return { id, createdAt: day(row[1]), name: textCell(row[5]), area: textCell(row[6]), model: textCell(row[14]), source: textCell(row[2]), channel: textCell(row[7]).toLowerCase(), contact: textCell(row[8]), consent: oneOf(consentStatuses, row[9]) ?? "unknown", consentAt: dateTime(row[10]), evidence: textCell(row[11]), stage, intent, score: Number.isInteger(score) && score >= 0 && score <= 100 ? score : null, scoreReason: textCell(row[20]), payment: textCell(row[15]) };
  });
  const tasks: Task[] = tableRows(tables, "FOLLOW_UP").map((row) => ({ id: textCell(row[0]), leadId: textCell(row[1]), date: day(row[2]), title: textCell(row[3]), status: textCell(row[4]), closedAt: dateTime(row[5]), outcome: textCell(row[6]) }));
  const contacts: Contact[] = tableRows(tables, "CONTACT_LOG").map((row) => ({ id: textCell(row[0]), leadId: textCell(row[1]), time: dateTime(row[2]), channel: textCell(row[3]), direction: textCell(row[4]), outcome: textCell(row[5]), notes: textCell(row[6]) }));
  const target = Number(tableRows(tables, "SETTINGS").find((row) => row[0] === "monthly_spk_target")?.[1]);
  const sources = Object.fromEntries(tableRows(tables, "SOURCE_REGISTRY").map((row) => [textCell(row[0]), textCell(row[1])]));
  const areas = tableRows(tables, "SETTINGS").filter((row) => row[0] === "primary_areas" || row[0] === "secondary_areas").map((row) => textCell(row[1])).filter(Boolean);
  const latestImports = tableRows(tables, "ENGINE_LOGS").filter((row) => row[2] === "inbound_json").slice(-12).reverse();
  const issuesByBatch = new Map(latestImports.map((row) => [textCell(row[1]), [] as CrmData["imports"][number]["issues"]]));
  for (const row of tableRows(tables, "RAW_IMPORT")) {
    if (row[6] === "duplicate" || row[6] === "invalid") issuesByBatch.get(textCell(row[0]))?.push({ row: Number(row[3]), status: row[6], issue: textCell(row[8]) });
  }
  const imports = latestImports.map((row) => ({ id: textCell(row[1]), date: day(row[4]), accepted: Number(row[7]) || 0, duplicate: Number(row[8]) || 0, invalid: Number(row[9]) || 0, issues: issuesByBatch.get(textCell(row[1])) ?? [] }));
  return { leads, tasks, contacts, events, orders, imports, target: Number.isSafeInteger(target) && target > 0 ? target : null, areas, sources, today: jakartaToday() };
}

async function readTables(): Promise<Tables> {
  const { client, spreadsheetUrl } = sheetsConnection();
  const params = new URLSearchParams({ valueRenderOption: "UNFORMATTED_VALUE" });
  for (const sheet of sheetNames) {
    const width = schemas[sheet].split(" ").length;
    params.append("ranges", `${sheet}!A1:${String.fromCharCode(64 + width)}`);
  }
  const { data } = await client.request<{ valueRanges: { values?: Cell[][] }[] }>({ url: `${spreadsheetUrl}/values:batchGet?${params}`, timeout });
  return Object.fromEntries(sheetNames.map((sheet, index) => {
    const headers = schemas[sheet].split(" ");
    const rows = data.valueRanges[index]?.values ?? [];
    if (!headers.every((header, column) => rows[0]?.[column] === header)) throw new Error(`Unexpected CRM schema in ${sheet}`);
    return [sheet, { headers, rows }];
  })) as Tables;
}

export async function getCrmData() { return view(await readTables()); }

function generation(layout: Layout) {
  const all = layout.developerMetadata ?? [];
  const used = new Set(all.map((item) => item.metadataId));
  let next = 1_500_000_000;
  for (const item of all) if (item.metadataKey === journalKey) next = Math.max(next, item.metadataId + 1);
  while (used.has(next)) next++;
  return next;
}

function readLayout() {
  const { client, spreadsheetUrl } = sheetsConnection();
  return client.request<Layout>({ url: spreadsheetUrl, params: { fields: "sheets(properties(title,sheetId)),developerMetadata(metadataId,metadataKey,metadataValue)" }, timeout }).then(({ data }) => data);
}

function field(command: CrmCommand, key: string, label: string, max: number, required = true) {
  const input = command[key];
  const value = typeof input === "string" ? input.trim() : "";
  if (value.length > max || (input !== undefined && typeof input !== "string") || (required && !value)) {
    throw new CrmConflict(`${label} harus diisi sesuai format, maksimal ${max} karakter.`);
  }
  return value;
}

function actionDate(command: CrmCommand, today: string, earliest = "", allowFuture = false) {
  const date = field(command, "date", "Tanggal", 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date || (!allowFuture && date > today) || date < earliest) {
    throw new CrmConflict("Tanggal tidak valid atau berada di luar urutan yang diizinkan.");
  }
  return date;
}

function entered(value: Cell) { return { userEnteredValue: typeof value === "number" ? { numberValue: value } : { stringValue: value } }; }

function planChanges(tables: Tables, layout: Layout, command: CrmCommand) {
  const data = view(tables);
  const matches = data.leads.filter(({ id }) => command.leadId === id);
  if (matches.length !== 1) throw new CrmConflict("Lead tidak ditemukan atau ID-nya tercatat lebih dari sekali.");
  const lead = matches[0];
  const now = timestamp();
  const requests: object[] = [];
  const orders = activeOrder(data.orders, lead.id);
  const order = orders[0];

  function sheetId(sheet: Sheet) {
    const id = layout.sheets.find((item) => item.properties.title === sheet)?.properties.sheetId;
    if (id === undefined) throw new Error(`Missing ${sheet}`);
    return id;
  }
  function append(sheet: Sheet, row: Cell[]) {
    requests.push({ appendCells: { sheetId: sheetId(sheet), rows: [{ values: row.map(entered) }], fields: "userEnteredValue" } });
  }
  function patch(sheet: Sheet, id: string, fields: Record<string, Cell>) {
    const table = tables[sheet];
    const rowIndex = table.rows.findIndex((row, index) => index > 0 && textCell(row[0]) === id);
    if (rowIndex < 1 || table.rows.findLastIndex((row) => textCell(row[0]) === id) !== rowIndex) throw new CrmConflict("ID tidak ditemukan atau tercatat lebih dari sekali di spreadsheet.");
    for (const [name, value] of Object.entries(fields)) {
      const columnIndex = table.headers.indexOf(name);
      if (columnIndex < 0) throw new Error(`Unknown column ${name}`);
      requests.push({ updateCells: { start: { sheetId: sheetId(sheet), rowIndex, columnIndex }, rows: [{ values: [entered(value)] }], fields: "userEnteredValue" } });
    }
  }
  function move(to: Stage, reason: string) {
    if (to !== lead.stage) append("PIPELINE", [`EVT-${randomUUID()}`, lead.id, lead.stage, to, now, reason]);
  }
  function withOrder() {
    if (orders.length !== 1 || !order.signed) throw new CrmConflict("Lead harus punya tepat satu SPK aktif dengan tanggal tanda tangan.");
    return order;
  }
  function rejectUnconsented() {
    if (!canFollowUp(lead)) throw new CrmConflict("Simpan izin kontak, kanal, dan bukti sebelum membuat follow-up atau mencatat kontak outbound.");
  }

  switch (command.action) {
    case "profile": {
      patch("MASTER_LEADS", lead.id, { lead_name: field(command, "name", "Nama lead", 160), area: field(command, "area", "Area", 120, false), preferred_model: field(command, "model", "Produk", 80, false), updated_at: now });
      break;
    }
    case "consent": {
      const status = oneOf(consentStatuses, command.status);
      if (!status) throw new CrmConflict("Pilih status izin kontak yang valid.");
      const channel = status === "granted" ? oneOf(channels, command.channel) : lead.channel;
      if (channel === undefined) throw new CrmConflict("Pilih kanal dengan izin kontak.");
      const evidence = field(command, "evidence", "Bukti atau alasan perubahan izin", 500, status !== "unknown");
      const existing = tables.MASTER_LEADS.rows.find((row, index) => index > 0 && textCell(row[0]) === lead.id);
      if (status === "granted" && textCell(existing?.[8]) && channel !== lead.channel) {
        throw new CrmConflict("Kanal berbeda dari data kontak tersimpan. Cocokkan kanal dan nomor atau alamat di Master Database.");
      }
      if (status === lead.consent && channel === lead.channel && evidence === lead.evidence) throw new CrmConflict("Izin kontak sudah tercatat dengan nilai yang sama.");
      patch("MASTER_LEADS", lead.id, { consent_status: status, contact_channel: channel, consent_evidence: evidence, consent_at: now, updated_at: now });
      append("CONTACT_LOG", [`LOG-${randomUUID()}`, lead.id, now, channel, "system", `Consent: ${status}`, ""]);
      if (status !== "granted" || (lead.channel && channel !== lead.channel)) {
        for (const task of data.tasks.filter((item) => item.leadId === lead.id && item.status === "open")) {
          patch("FOLLOW_UP", task.id, { status: "canceled", completed_at: now, outcome: status === "granted" ? "Kanal izin berubah." : `Izin kontak berubah menjadi ${status}.` });
        }
      }
      break;
    }
    case "contact": {
      const direction = oneOf(["inbound", "outbound"] as const, command.direction);
      const channel = oneOf(channels, command.channel);
      if (!direction || !channel) throw new CrmConflict("Pilih kanal dan arah kontak.");
      if (direction === "outbound") {
        rejectUnconsented();
        if (channel !== lead.channel) throw new CrmConflict("Kanal outbound harus sesuai dengan izin kontak.");
      }
      append("CONTACT_LOG", [`LOG-${randomUUID()}`, lead.id, now, channel, direction, field(command, "outcome", "Hasil kontak", 160), field(command, "notes", "Catatan kontak", 500, false)]);
      break;
    }
    case "task": {
      rejectUnconsented();
      append("FOLLOW_UP", [`TASK-${randomUUID()}`, lead.id, actionDate(command, data.today, data.today, true), field(command, "title", "Tugas follow-up", 160), "open", "", ""]);
      break;
    }
    case "finish_task": {
      const task = data.tasks.find((item) => item.id === command.taskId && item.leadId === lead.id);
      const status = oneOf(["done", "canceled"] as const, command.status);
      if (!task || task.status !== "open" || !status) throw new CrmConflict("Tugas sudah ditutup atau tidak tersedia.");
      if (status === "done") rejectUnconsented();
      patch("FOLLOW_UP", task.id, { status, completed_at: now, outcome: field(command, "outcome", "Hasil tugas", 160) });
      break;
    }
    case "advance": {
      const stage = oneOf(nextStages(lead.stage, order), command.stage);
      if (!stage) throw new CrmConflict("Pilih tahap berikutnya yang tersedia.");
      move(stage, field(command, "reason", "Alasan perpindahan", 240, stage === "Lost" || stage === "Review"));
      break;
    }
    case "spk": {
      const payment = oneOf(["cash", "credit"] as const, command.payment);
      if (lead.stage !== "Negotiation" || orders.length || !payment) throw new CrmConflict("SPK bisa dicatat dari tahap Negotiation dengan metode bayar yang valid.");
      const signed = actionDate(command, data.today);
      append("SPK_TRACKER", [`SPK-${randomUUID()}`, lead.id, signed, "signed", payment === "credit" ? "pending" : "not_required", "", "", "", field(command, "notes", "Catatan SPK", 300, false)]);
      patch("MASTER_LEADS", lead.id, { payment_method: payment, updated_at: now });
      move("SPK", "SPK ditandatangani.");
      break;
    }
    case "leasing": {
      const item = withOrder();
      const status = oneOf(["approved", "rejected"] as const, command.status);
      if (lead.stage !== "Leasing Survey" || item.leasing !== "pending" || !status) throw new CrmConflict("Selesaikan tahap Leasing Survey sebelum mencatat keputusan kredit.");
      patch("SPK_TRACKER", item.id, { leasing_status: status, leasing_decision_date: actionDate(command, data.today, item.signed) });
      move(status === "approved" ? "Credit Approval" : "Review", field(command, "reason", "Alasan keputusan", 240, status === "rejected") || "Kredit disetujui.");
      break;
    }
    case "delivery": {
      const item = withOrder();
      const eligible = (item.leasing === "approved" && lead.stage === "Credit Approval") || (item.leasing === "not_required" && lead.stage === "SPK");
      if (!eligible || item.delivered) throw new CrmConflict("Delivery bisa dicatat untuk SPK tunai atau kredit yang sudah disetujui.");
      patch("SPK_TRACKER", item.id, { spk_status: "delivered", delivered_at: actionDate(command, data.today, item.decision || item.signed) });
      move("Delivery", "Unit diserahterimakan.");
      break;
    }
    case "cancel_spk": {
      const item = withOrder();
      if (item.delivered) throw new CrmConflict("SPK dengan delivery tercatat sudah selesai.");
      const reason = field(command, "reason", "Alasan batal", 240);
      const note = item.notes ? `${item.notes}\nBatal: ${reason}` : `Batal: ${reason}`;
      patch("SPK_TRACKER", item.id, { spk_status: "canceled", canceled_at: actionDate(command, data.today, item.decision || item.signed), notes: note });
      move("Review", reason);
      break;
    }
    case "score": {
      const intent = command.intent;
      const evidence = parseEvidence(command.evidence);
      if (!isIntent(intent) || !evidence) throw new CrmConflict("Penilaian intent atau faktornya belum valid.");
      const result = scoreLead(intent, evidence);
      const details = result.breakdown.map((factor) => `${factor.key}=${factor.level}`).join(", ");
      patch("MASTER_LEADS", lead.id, { buying_intent: intent, lead_score: result.score ?? "", score_reason: `${result.band ?? "Belum ada band"} | Cakupan ${result.coverage}% | ${details}`, updated_at: now });
      break;
    }
    default: throw new CrmConflict("Aksi CRM tidak tersedia.");
  }
  return requests;
}

export async function applyCrmCommand(command: CrmCommand) {
  const { client, spreadsheetUrl } = sheetsConnection();
  const markerValue = `${command.requestId}:${createHash("sha256").update(JSON.stringify(command)).digest("hex")}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const layout = await readLayout();
    const revision = generation(layout);
    const prior = layout.developerMetadata?.find((item) => item.metadataKey === journalKey && item.metadataValue?.startsWith(`${command.requestId}:`));
    if (prior) {
      if (prior.metadataValue !== markerValue) throw new CrmConflict("ID aksi sudah dipakai untuk perubahan lain.");
      return;
    }
    const requests = planChanges(await readTables(), layout, command);
    requests.unshift({ createDeveloperMetadata: { developerMetadata: { metadataId: revision, metadataKey: journalKey, metadataValue: markerValue, location: { spreadsheet: true }, visibility: "DOCUMENT" } } });
    try {
      await client.request({ method: "POST", url: `${spreadsheetUrl}:batchUpdate`, data: { requests }, timeout });
      return;
    } catch (error) {
      if (generation(await readLayout()) === revision) throw error;
    }
  }
  throw new CrmConflict("Ada perubahan lain yang sedang disimpan. Muat ulang dan coba lagi.");
}
