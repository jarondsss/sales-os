import { sheetsConnection } from "./google-sheets";

const settingKey = "monthly_spk_target";

async function readSetting() {
  const { client, spreadsheetUrl } = sheetsConnection();
  const valuesUrl = `${spreadsheetUrl}/values/`;
  const { data } = await client.request<{ values?: unknown[][] }>({
    url: valuesUrl + encodeURIComponent("SETTINGS!A2:B"),
    params: { valueRenderOption: "UNFORMATTED_VALUE" },
    timeout: 10_000,
  });

  const rows = data.values ?? [];
  const index = rows.findIndex((row) => row[0] === settingKey);
  if (index < 0 || rows.findLastIndex((row) => row[0] === settingKey) !== index) {
    throw new Error("Expected one monthly SPK target in SETTINGS");
  }

  return { client, valuesUrl, row: index + 2, value: rows[index][1] };
}

export function isSpkTarget(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export async function getSpkTarget() {
  const { value } = await readSetting();
  if (!isSpkTarget(value)) {
    throw new Error("The monthly SPK target in SETTINGS is invalid");
  }
  return value;
}

export async function updateSpkTarget(target: number) {
  const { client, valuesUrl, row, value } = await readSetting();
  if (value === target) return;

  const { data } = await client.request<{ updatedCells?: number }>({
    method: "PUT",
    url: valuesUrl + encodeURIComponent(`SETTINGS!B${row}`),
    params: { valueInputOption: "RAW" },
    data: { values: [[target]] },
    timeout: 10_000,
  });

  if (data.updatedCells !== 1) {
    throw new Error("Google Sheets didn't confirm the target update");
  }
}
