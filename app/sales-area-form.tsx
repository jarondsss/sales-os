"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { SalesAreas } from "../lib/sales-areas";

const endpoint = "/api/settings/sales-areas";
const textFields = (areas: SalesAreas) => ({ primary: areas.primary.join("\n"), secondary: areas.secondary.join("\n") });

export default function SalesAreaForm({ onSaved }: { onSaved?: () => void }) {
  const [draft, setDraft] = useState<ReturnType<typeof textFields> | null>(null);
  const [message, setMessage] = useState("Memuat area penjualan…");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error();
        setDraft(textFields(data));
        setMessage("");
      } catch {
        if (!controller.signal.aborted) setMessage("Area penjualan belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.");
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || saving) return;
    setSaving(true);
    setMessage("Menyimpan area…");
    try {
      const split = (value: string) => value.split(/[,\r\n]+/).filter((area) => area.trim());
      const response = await fetch(endpoint, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ primary: split(draft.primary), secondary: split(draft.secondary) }),
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error ?? "Area penjualan belum bisa disimpan.");
        return;
      }
      setDraft(textFields(data));
      setMessage("Area penjualan tersimpan.");
      onSaved?.();
    } catch {
      setMessage("Area penjualan belum bisa disimpan. Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  return <section aria-labelledby="sales-areas-heading">
    <h2 id="sales-areas-heading">Area penjualan</h2>
    {draft && <>
      <p className="muted">Satu area per baris. Daftar ini jadi filter wilayah saat scraping diaktifkan.</p>
      <form className="crm-form" onSubmit={save}>
        <div className="crm-field"><label htmlFor="sales-area-primary">Area utama</label><textarea id="sales-area-primary" name="primary" rows={4} maxLength={8000} value={draft.primary} readOnly={saving} onChange={(event) => setDraft({ ...draft, primary: event.target.value })} /></div>
        <div className="crm-field"><label htmlFor="sales-area-secondary">Area sekunder</label><textarea id="sales-area-secondary" name="secondary" rows={4} maxLength={8000} value={draft.secondary} readOnly={saving} onChange={(event) => setDraft({ ...draft, secondary: event.target.value })} /></div>
        <button type="submit" className="button" disabled={saving}>Simpan area</button>
      </form>
    </>}
    <p role="status">{message}</p>
  </section>;
}
