"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { SalesAreas } from "../lib/sales-areas";
import { IconX } from "@tabler/icons-react";
import { areaLabel, districtCode, districtCodes, jabodetabek } from "../lib/sales-references";
import { SelectField, SelectGroup, SelectOption } from "./ui/select-field";
import type { ChangeNotice } from "./loading";

const endpoint = "/api/settings/sales-areas";

function Picked({ names, disabled, onRemove }: { names: string[]; disabled: boolean; onRemove: (name: string) => void }) {
  return names.length > 0 && <div className="area-chips">{names.map((name) => <span key={name} className="filter-chip">
    <span className="filter-chip-key">{areaLabel(name)}</span>
    <button type="button" className="filter-chip-remove" aria-label={`Hapus ${areaLabel(name)}`} disabled={disabled} onClick={() => onRemove(name)}><IconX size={14} aria-hidden="true" /></button>
  </span>)}</div>;
}

export default function SalesAreaForm({ onSaved, onChangeNotice }: { onSaved?: () => void; onChangeNotice: (notice: ChangeNotice) => void }) {
  const [draft, setDraft] = useState<SalesAreas | null>(null);
  const [message, setMessage] = useState("Memuat area penjualan…");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error();
        setDraft(data);
        setMessage("");
      } catch {
        if (!controller.signal.aborted) setMessage("Area penjualan belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.");
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  const toggle = (field: keyof SalesAreas, name: string) => draft && setDraft({
    ...draft, [field]: draft[field].includes(name) ? draft[field].filter((area) => area !== name) : [...draft[field], name],
  });

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || saving) return;
    setSaving(true);
    try {
      const visible = new Set(draft.primary.flatMap((city) => (jabodetabek[city] ?? []).map((name) => districtCode(city, name))));
      const primary = draft.primary.filter((city) => jabodetabek[city]);
      const secondary = draft.secondary.filter((area) => visible.has(area));
      const response = await fetch(endpoint, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ primary, secondary }),
      });
      const data = await response.json();
      if (!response.ok) {
        onChangeNotice({ text: data.error ?? "Area penjualan belum bisa disimpan.", failed: true });
        return;
      }
      setDraft(data);
      onChangeNotice({ text: "Area penjualan tersimpan." });
      onSaved?.();
    } catch {
      onChangeNotice({ text: "Area penjualan belum bisa disimpan. Coba lagi.", failed: true });
    } finally {
      setSaving(false);
    }
  }

  const cities = draft?.primary.filter((city) => jabodetabek[city]) ?? [];
  const others = draft ? [...draft.primary, ...draft.secondary].filter((area) => !jabodetabek[area] && !districtCodes.has(area)) : [];

  return <section aria-labelledby="sales-areas-heading">
    <h2 id="sales-areas-heading">Area penjualan</h2>
    {draft && <>
      <p className="muted">Pilih kota/kabupaten Jabodetabek sebagai area utama, lalu kecamatannya sebagai area sekunder.</p>
      <form className="crm-form" onSubmit={save}>
        <SelectField label="Area utama" placeholder="Tambah kota/kabupaten" value="" disabled={saving} onValueChange={(name) => toggle("primary", name)}>
          {Object.keys(jabodetabek).filter((city) => !draft.primary.includes(city)).map((city) => <SelectOption key={city} value={city}>{city}</SelectOption>)}
        </SelectField>
        <Picked names={cities} disabled={saving} onRemove={(name) => toggle("primary", name)} />
        <SelectField label="Area sekunder" placeholder={cities.length ? "Tambah kecamatan" : "Pilih area utama dulu"} value="" disabled={saving || !cities.length} onValueChange={(name) => toggle("secondary", name)}>
          {cities.map((city) => <SelectGroup key={city} label={city}>
            {jabodetabek[city].map((name) => ({ name, code: districtCode(city, name) })).filter(({ code }) => !draft.secondary.includes(code)).map(({ name, code }) => <SelectOption key={code} value={code}>{name}</SelectOption>)}
          </SelectGroup>)}
        </SelectField>
        <Picked names={draft.secondary.filter((code) => cities.some((city) => code.startsWith(`${city}:`)))} disabled={saving} onRemove={(name) => toggle("secondary", name)} />
        {others.length > 0 && <p className="muted">Area lama di luar daftar akan dihapus saat disimpan: {others.join(", ")}.</p>}
        <button type="submit" className="button" disabled={saving}>{saving ? "Menyimpan…" : "Simpan area"}</button>
      </form>
    </>}
    <p role="status">{message}</p>
  </section>;
}
