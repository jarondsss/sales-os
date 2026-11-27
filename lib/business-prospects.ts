import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { getSalesAreas } from "./sales-areas.ts";
import { areaLabel } from "./sales-references.ts";

function areaKey(text: string) {
  return text.normalize("NFC").toLocaleLowerCase("id-ID").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function allowedKeys(area: string) {
  const key = areaKey(area);
  // Jakarta addresses often drop "Kota"; Kota vs Kabupaten (Bogor, Bekasi, Tangerang) must stay distinct.
  return key.startsWith("kota jakarta ") ? [key.slice(5)]
    : key === "kota tangerang selatan" ? ["tangerang selatan", "tangsel"]
    : key.startsWith("kabupaten ") ? [key, `kab ${key.slice(10)}`]
    : [key];
}

type Place = {
  place_id?: string;
  title?: string;
  category?: string;
  address?: string;
  phone?: string;
  web_site?: string;
  status?: string;
};

export function reviewPlaces(jsonLines: string, area: string) {
  const seen = new Map<string, { business: string; category: string; area: string; phone: string; website: string | null; maps_url: string }>();
  const [city, district] = area.includes(":") ? [area.slice(0, area.indexOf(":")), areaLabel(area)] : ["", area];
  const allowedAreas = allowedKeys(district);
  const allowedCities = city ? allowedKeys(city) : null;
  let placesRead = 0;

  for (const line of jsonLines.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const place = JSON.parse(line) as Place;
    placesRead++;
    if (!place?.title?.trim() || !place.address || /^(?:permanently closed|tutup permanen)$/i.test(place.status?.trim() ?? "")) continue;
    const address = ` ${areaKey(place.address)} `;
    if (!allowedAreas.some((name) => address.includes(` ${name} `))) continue;
    if (allowedCities && !allowedCities.some((name) => address.includes(` ${name} `))) continue;
    const listedPhone = typeof place.phone === "string" ? place.phone.replace(/[\s().-]/g, "") : "";
    const mobile = /^(?:0|\+?62)(8[1-9]\d{7,10})$/.exec(listedPhone);
    if (!mobile) continue;

    const key = place.place_id || `${areaKey(place.title)}|${address}`;
    if (seen.has(key)) continue;
    const business = place.title.trim();
    const mapsQuery = new URLSearchParams({ api: "1", query: `${business}, ${place.address}` });
    if (place.place_id) mapsQuery.set("query_place_id", place.place_id);
    const url = URL.parse(place.web_site ?? "");
    const website = url && (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password ? url.origin : null;
    seen.set(key, { business, category: place.category?.trim() ?? "", area: district, phone: `+62${mobile[1]}`, website, maps_url: `https://www.google.com/maps/search/?${mapsQuery}` });
  }

  return { places_read: placesRead, area_matches: seen.size, candidates: [...seen.values()].slice(0, 100) };
}

export type BusinessProspects = Awaited<ReturnType<typeof searchBusinesses>>;

export class BusinessSearchError extends Error {}

const runnerDir = join(process.cwd(), "outputs", "maps-scraper");
const binary = join(runnerDir, process.platform === "win32" ? "google-maps-scraper.exe" : "google-maps-scraper");

export function runnerInstalled() { return existsSync(binary); }

export async function searchBusinesses(termInput: unknown, areaInput: unknown) {
  const term = typeof termInput === "string" ? termInput.trim() : "";
  const requestedArea = typeof areaInput === "string" && areaInput.length <= 120 ? areaKey(areaInput) : "";
  if (!term || term.length > 100 || /[\u0000-\u001f\u007f]/.test(term) || !requestedArea) {
    throw new BusinessSearchError("Isi kata kunci hingga 100 karakter dan pilih area penjualan.");
  }

  const { primary, secondary } = await getSalesAreas();
  const area = [...primary, ...secondary].find((name) => areaKey(name) === requestedArea);
  if (!area) throw new BusinessSearchError("Pilih area yang terdaftar di Pengaturan.");
  if (!runnerInstalled()) throw new Error("Executable gosom belum terpasang di outputs/maps-scraper. Lihat progress.md.");

  // The scraper process needs system paths, but has no reason to receive CRM credentials.
  const systemKeys = new Set(["PATH", "SYSTEMROOT", "WINDIR", "USERPROFILE", "HOME", "LOCALAPPDATA", "APPDATA", "TEMP", "TMP", "TMPDIR"]);
  const env: NodeJS.ProcessEnv = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => systemKeys.has(key.toUpperCase()))),
    NODE_ENV: "production",
    PLAYWRIGHT_BROWSERS_PATH: join(runnerDir, "browsers"),
  };

  const workDir = await mkdtemp(join(runnerDir, "pilot-"));
  const input = join(workDir, "query.txt");
  const results = join(workDir, "places.jsonl");
  try {
    const queryArea = area.includes(":") ? `${areaLabel(area)}, ${area.slice(0, area.indexOf(":"))}` : area;
    await writeFile(input, `${term} di ${queryArea}, Indonesia\n`, "utf8");
    const { stderr } = await promisify(execFile)(binary, [
      "-input", input, "-results", results, "-json", "-lang", "id", "-depth", "10", "-c", "4", "-exit-on-inactivity", "45s",
    ], { cwd: workDir, env, timeout: 300_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true });
    const preview = reviewPlaces(await readFile(results, "utf8"), area);
    if (!preview.places_read && stderr.trim()) process.stderr.write(stderr);
    return { area: areaLabel(area), search: term, ...preview };
  } finally {
    await rm(input, { force: true });
    await rm(results, { force: true });
    // Skip recursive deletion. The runner owns any additional files it creates.
    await rmdir(workDir).catch((error) => { if (error.code !== "ENOTEMPTY") throw error; });
  }
}
