import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { BusinessProspects } from "./business-prospects";
import { sheetsConnection } from "./google-sheets.ts";

const tab = "PROSPEK_BISNIS";
const headers = ["business_id", "saved_at", "business_name", "category", "area", "phone", "google_maps_url", "website", "search_term"];
const followUpHeader = "whatsapp_followed_up";
const timeout = 12_000;

function verifyHeaders(current: string[] | undefined) {
  if (!current || current.length !== headers.length || !headers.every((header, index) => current[index] === header)) throw new Error("Prospect sheet columns changed");
}

async function readProspectRows(databaseId: string) {
  const { client, spreadsheetUrl } = sheetsConnection(databaseId);
  const { data } = await client.request<{ values?: string[][] }>({
    url: `${spreadsheetUrl}/values/${encodeURIComponent(`${tab}!A1:J`)}`,
    params: { valueRenderOption: "FORMATTED_VALUE" }, timeout,
  });
  const [header, ...rows] = data.values ?? [];
  verifyHeaders(header?.slice(0, headers.length));
  return { client, spreadsheetUrl, header, rows };
}

export async function readBusinessProspects(databaseId: string) {
  const { header, rows } = await readProspectRows(databaseId);
  return {
    url: `https://docs.google.com/spreadsheets/d/${databaseId}/edit`,
    prospects: rows.filter(([id, , name]) => id && name).reverse().map(([id, savedAt, name, category, area, phone, maps, , term, followedUp]) => {
      const mapsUrl = URL.parse(maps ?? "");
      return { id, savedAt, name, category, area, phone, term, followedUp: header[9] === followUpHeader && followedUp === "yes", mapsUrl: mapsUrl?.origin === "https://www.google.com" && mapsUrl.pathname === "/maps/search/" ? mapsUrl.href : null };
    }),
  };
}

export async function markProspectFollowedUp(databaseId: string, id: string) {
  const { client, spreadsheetUrl, header, rows } = await readProspectRows(databaseId);
  const index = rows.findIndex(([rowId, , name]) => rowId === id && name);
  if (index < 0) return false;
  if (header[9] !== followUpHeader && (header[9] || rows.some((row) => row[9]))) {
    throw new Error("Prospect follow-up column is already in use");
  }
  if (rows[index][9] !== "yes") {
    await client.request({
      method: "POST", url: `${spreadsheetUrl}/values:batchUpdate`, timeout,
      data: { valueInputOption: "RAW", data: [
        { range: `${tab}!J1`, values: [[followUpHeader]] },
        { range: `${tab}!J${index + 2}`, values: [["yes"]] },
      ] },
    });
  }
  return true;
}

export type SavedBusinessProspects = Awaited<ReturnType<typeof readBusinessProspects>>;

export function prospectDatabaseId() {
  const id = process.env.GOOGLE_PROSPECTS_SHEETS_ID?.trim();
  return id && /^[\w-]+$/.test(id) && id !== process.env.GOOGLE_SHEETS_ID?.trim() ? id : null;
}

export function signBusinessProspects(result: BusinessProspects) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET missing");
  return createHmac("sha256", secret).update("business-prospects\n").update(JSON.stringify(result)).digest("hex");
}

export function verifiedBusinessProspects(body: unknown): BusinessProspects | null {
  if (!body || typeof body !== "object" || !("result" in body) || !("signature" in body)) return null;
  const { result, signature } = body as { result: BusinessProspects; signature: unknown };
  if (!result || !Array.isArray(result.candidates) || result.candidates.length < 1 || result.candidates.length > 100) return null;
  if (typeof signature !== "string" || !/^[0-9a-f]{64}$/.test(signature)) return null;
  const expected = signBusinessProspects(result);
  return timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex")) ? result : null;
}

function businessId(candidate: BusinessProspects["candidates"][number]) {
  const maps = new URL(candidate.maps_url);
  const identity = maps.searchParams.get("query_place_id") || maps.searchParams.get("query")?.normalize("NFC").toLocaleLowerCase("id-ID").replace(/\s+/g, " ").trim();
  return `MAP-${createHash("sha256").update(identity ?? candidate.maps_url).digest("hex").slice(0, 24)}`;
}

type Layout = {
  sheets?: { properties: { sheetId: number; title: string } }[];
  developerMetadata?: { metadataId: number }[];
};

export async function saveBusinessProspects(result: BusinessProspects, databaseId: string) {
  const { client, spreadsheetUrl } = sheetsConnection(databaseId);
  const url = `https://docs.google.com/spreadsheets/d/${databaseId}/edit`;
  async function layout() {
    return (await client.request<Layout>({ url: spreadsheetUrl, params: { fields: "sheets(properties(sheetId,title)),developerMetadata(metadataId)" }, timeout })).data;
  }

  const sequence = (metadata: Layout["developerMetadata"] = []) => metadata.reduce((next, item) => Math.max(next, item.metadataId + 1), 1);
  for (let attempt = 0; attempt < 3; attempt++) {
    const info = await layout();
    const sheet = info.sheets?.find((item) => item.properties.title === tab);
    if (!sheet) throw new Error("Prospect sheet tab missing");
    const generation = sequence(info.developerMetadata);
    const ranges = new URLSearchParams({ valueRenderOption: "UNFORMATTED_VALUE" });
    ranges.append("ranges", `${tab}!A1:I1`);
    ranges.append("ranges", `${tab}!A2:A`);
    const { data } = await client.request<{ valueRanges: { values?: string[][] }[] }>({ url: `${spreadsheetUrl}/values:batchGet?${ranges}`, timeout });
    verifyHeaders(data.valueRanges[0]?.values?.[0]);

    const existing = new Set((data.valueRanges[1]?.values ?? []).map((row) => row[0]));
    const savedAt = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().replace("Z", "+07:00");
    const rows: string[][] = [];
    for (const candidate of result.candidates) {
      const id = businessId(candidate);
      if (existing.has(id)) continue;
      existing.add(id);
      rows.push([id, savedAt, candidate.business, candidate.category, candidate.area, candidate.phone, candidate.maps_url, candidate.website ?? "", result.search]);
    }
    const report = { saved: rows.length, duplicate: result.candidates.length - rows.length, url };
    if (!rows.length) return report;

    try {
      // The metadata ID and rows are created atomically so concurrent saves cannot both append the same prospect.
      await client.request({ method: "POST", url: `${spreadsheetUrl}:batchUpdate`, timeout, data: { requests: [
        { createDeveloperMetadata: { developerMetadata: { metadataId: generation, metadataKey: "prospect_write", metadataValue: savedAt, location: { spreadsheet: true }, visibility: "DOCUMENT" } } },
        { appendCells: { sheetId: sheet.properties.sheetId, fields: "userEnteredValue", rows: rows.map((row) => ({ values: row.map((value) => ({ userEnteredValue: { stringValue: value } })) })) } },
      ] } });
      return report;
    } catch (error) {
      if (sequence((await layout()).developerMetadata) === generation) throw error;
    }
  }
  throw new Error("Concurrent prospect saves");
}
