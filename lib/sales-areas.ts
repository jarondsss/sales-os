import { sheetsConnection } from "./google-sheets.ts";

export type SalesAreas = { primary: string[]; secondary: string[] };
const fields = ["primary", "secondary"] as const;
const settingKey = { primary: "primary_areas", secondary: "secondary_areas" } as const;

function areaKey(area: string) { return area.toLocaleLowerCase("id-ID"); }

function uniqueAreas(values: string[]) {
  const areas = new Map<string, string>();
  for (const value of values) {
    const area = value.normalize("NFC").trim().replace(/\s+/g, " ");
    if (area && !areas.has(areaKey(area))) areas.set(areaKey(area), area);
  }
  return [...areas.values()];
}

export function parseSalesAreas(input: unknown): SalesAreas | { error: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "Kirim daftar area utama dan sekunder." };
  }
  const values = input as Record<string, unknown>;
  const result: SalesAreas = { primary: [], secondary: [] };
  for (const field of fields) {
    const list = values[field];
    if (!Array.isArray(list) || list.some((area) => typeof area !== "string" || area.trim().length > 120 || /[,\r\n]/.test(area))) {
      return { error: "Pisahkan tiap area dan batasi nama masing-masing area sampai 120 karakter." };
    }
    result[field] = uniqueAreas(list);
  }

  const mainKeys = new Set(result.primary.map(areaKey));
  const overlap = result.secondary.find((area) => mainKeys.has(areaKey(area)));
  if (overlap) return { error: `${overlap} sudah ada di area utama. Hapus dari salah satu daftar.` };
  return result;
}

async function readAreaSettings() {
  const { client, spreadsheetUrl } = sheetsConnection();
  const { data } = await client.request<{ values?: unknown[][] }>({
    url: `${spreadsheetUrl}/values/${encodeURIComponent("SETTINGS!A1:B")}`,
    params: { valueRenderOption: "UNFORMATTED_VALUE" },
    timeout: 10_000,
  });
  const [headers, ...rows] = data.values ?? [];
  if (headers?.[0] !== "setting_key" || headers?.[1] !== "setting_value") throw new Error("Unexpected SETTINGS columns");

  function findRow(field: (typeof fields)[number]) {
    const index = rows.findIndex((row) => row[0] === settingKey[field]);
    if (index < 0 || index !== rows.findLastIndex((row) => row[0] === settingKey[field])) {
      throw new Error(`Expected one ${settingKey[field]} setting`);
    }
    return { position: index + 2, value: String(rows[index][1] ?? "") };
  }

  return { client, spreadsheetUrl, settings: { primary: findRow("primary"), secondary: findRow("secondary") } };
}

export async function getSalesAreas(): Promise<SalesAreas> {
  const { settings } = await readAreaSettings();
  return {
    primary: uniqueAreas(settings.primary.value.split(/[,\r\n]/)),
    secondary: uniqueAreas(settings.secondary.value.split(/[,\r\n]/)),
  };
}

export async function updateSalesAreas(areas: SalesAreas) {
  const { client, spreadsheetUrl, settings } = await readAreaSettings();
  const changes = fields.map((field) => {
    const value = areas[field].join(", ");
    const current = settings[field];
    return { range: `SETTINGS!B${current.position}`, values: [[value]] };
  });
  if (fields.every((field, index) => settings[field].value === changes[index].values[0][0])) return;

  const { data } = await client.request<{ totalUpdatedCells?: number }>({
    method: "POST", url: `${spreadsheetUrl}/values:batchUpdate`,
    data: { valueInputOption: "RAW", data: changes }, timeout: 10_000,
  });
  if (data.totalUpdatedCells !== changes.length) throw new Error("Google Sheets didn't confirm the area update");
}
