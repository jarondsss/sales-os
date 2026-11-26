"use client";

import { useEffect, useState } from "react";
import type { SavedBusinessProspects } from "../lib/business-prospect-db";

const pageSize = 10;

export default function SavedBusinessProspectsList({ active, revision, onDraft }: { active: boolean; revision: number; onDraft: (id: string) => void }) {
  const [data, setData] = useState<SavedBusinessProspects | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    async function load() {
      try {
        const response = await fetch("/api/business-prospects?view=saved", { signal: controller.signal });
        const result = await response.json();
        if (!response.ok) { setError(result.error ?? "Daftar prospek belum bisa dimuat."); return; }
        setData(result);
        setPage(1);
      } catch {
        if (!controller.signal.aborted) setError("Daftar prospek belum bisa dimuat.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [active, revision, reload]);

  const total = data?.prospects.length ?? 0;
  const pages = Math.ceil(total / pageSize);
  const rows = data?.prospects.slice((page - 1) * pageSize, page * pageSize) ?? [];

  return <section className="surface simulation" aria-labelledby="saved-business-heading">
    <div className="section-heading">
      <h2 id="saved-business-heading">Prospek bisnis tersimpan</h2>
      {data && <a href={data.url} target="_blank" rel="noopener noreferrer">Buka Google Sheets</a>}
    </div>
    {loading && <p role="status">Memuat prospek tersimpan…</p>}
    {error && <p className="notice" role="alert">{error} <button type="button" className="text-button" onClick={() => setReload((value) => value + 1)}>Coba lagi</button></p>}
    {!loading && !error && data && (total === 0 ? <p className="muted">Belum ada prospek bisnis yang disimpan.</p> : <>
      <p className="muted">{total} prospek tersimpan</p>
      <ul className="activity-list">{rows.map((prospect) => <li key={prospect.id}>
        <strong>{prospect.name}</strong>
        <small>{[prospect.category, prospect.area, prospect.term].filter(Boolean).join(" · ")}</small>
        {prospect.phone && <small>{/^\+62\d+$/.test(prospect.phone) ? <a href={`tel:${prospect.phone}`}>{prospect.phone}</a> : prospect.phone}</small>}
        {/^\+628[1-9]\d{7,10}$/.test(prospect.phone ?? "") && <button className="text-button" type="button" onClick={() => onDraft(prospect.id)}>Siapkan pesan WhatsApp</button>}
        {prospect.mapsUrl && <small><a href={prospect.mapsUrl} target="_blank" rel="noopener noreferrer" aria-label={`Buka ${prospect.name} di Google Maps`}>Buka di Google Maps</a></small>}
        {/^\d{4}-\d{2}-\d{2}T/.test(prospect.savedAt ?? "") && <small>Disimpan <time dateTime={prospect.savedAt}>{prospect.savedAt.slice(0, 10)}</time></small>}
      </li>)}</ul>
      {pages > 1 && <div className="prospects-pagination">
        <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</button>
        <span role="status">{page} dari {pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)}>Berikutnya</button>
      </div>}
    </>)}
  </section>;
}
