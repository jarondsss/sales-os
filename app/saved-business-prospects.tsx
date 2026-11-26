"use client";

import {
  IconBrandWhatsapp,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconExternalLink,
  IconMapPin,
  IconUserPlus,
} from "@tabler/icons-react";
import { Fragment, useEffect, useState } from "react";
import type { SavedBusinessProspects } from "../lib/business-prospect-db";

const pageSize = 10;
const isMobile = (phone: string) => /^\+628[1-9]\d{7,10}$/.test(phone);

type Prospect = SavedBusinessProspects["prospects"][number];

export async function addProspectLead(prospect: Prospect) {
  try {
    const response = await fetch("/api/imports/inbound", {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ source_file_id: `PROSPECT-${prospect.id}`, rows: [{
        source_record_id: prospect.id, lead_name: prospect.name,
        ...(prospect.area && { area: prospect.area }), ...(/^\+62\d{8,13}$/.test(prospect.phone ?? "") && { phone: prospect.phone }),
      }] }),
    });
    const data = await response.json();
    if (!response.ok) return { ok: false, message: data.error ?? "Lead belum bisa disimpan." };
    const row = data.rows[0];
    return row.status === "accepted"
      ? { ok: true, message: "Masuk ke daftar lead." }
      : row.status === "duplicate"
        ? { ok: true, message: "Sudah jadi lead." }
        : { ok: false, message: row.issue };
  } catch {
    return { ok: false, message: "Lead belum bisa disimpan. Coba lagi." };
  }
}

function LeadActionButton({ prospect, onNotice }: { prospect: Prospect; onNotice: (text: string) => void }) {
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const label = done ? "Sudah di daftar lead" : busy ? "Menyimpan ke lead…" : "Jadikan lead";

  return (
    <button
      type="button"
      data-slot="button"
      data-variant="outline"
      data-state={done ? "done" : undefined}
      className="icon-button"
      disabled={busy}
      title={label}
      aria-label={`${label}: ${prospect.name}`}
      onClick={async () => {
        setBusy(true);
        const result = await addProspectLead(prospect);
        setDone(result.ok);
        setBusy(false);
        onNotice(`${prospect.name}: ${result.message}`);
      }}
    >
      {done ? <IconCheck size={17} aria-hidden="true" /> : <IconUserPlus size={17} aria-hidden="true" />}
    </button>
  );
}

export default function SavedBusinessProspectsList({ active, revision, onDraft }: { active: boolean; revision: number; onDraft: (id: string) => void }) {
  const [data, setData] = useState<SavedBusinessProspects | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");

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
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const rows = data?.prospects.slice((page - 1) * pageSize, page * pageSize) ?? [];
  // ponytail: 1-page neighbor window covers hundreds of rows; upgrade to jump input if sheets exceed 1k prospects.
  const visiblePages = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);

  return <section className="surface simulation" aria-labelledby="saved-business-heading">
    <div className="section-heading">
      <div>
        <h2 id="saved-business-heading">Prospek bisnis tersimpan</h2>
        {!loading && !error && data && total > 0 && <p className="muted">{total} prospek tersimpan</p>}
      </div>
      {data && <a className="wa-action-link" data-slot="button" data-variant="outline" href={data.url} target="_blank" rel="noopener noreferrer">
        <IconExternalLink size={16} aria-hidden="true" />
        <span>Buka Google Sheets</span>
      </a>}
    </div>
    {loading && <p role="status">Memuat prospek tersimpan…</p>}
    {error && <p className="notice" role="alert">{error} <button type="button" className="text-button" onClick={() => setReload((value) => value + 1)}>Coba lagi</button></p>}
    {notice && <p className="prospect-status" role="status">{notice}</p>}
    {!loading && !error && data && (total === 0 ? <p className="muted">Belum ada prospek bisnis yang disimpan.</p> : <>
      <div data-slot="table-container" className="business-results-table saved-prospects-table" role="region" aria-labelledby="saved-business-heading" tabIndex={0}>
        <table data-slot="table" aria-labelledby="saved-business-heading">
          <thead><tr>
            <th scope="col">Bisnis</th>
            <th scope="col">Area</th>
            <th scope="col">Nomor HP</th>
            <th scope="col">Disimpan</th>
            <th scope="col" className="prospect-actions-col">Aksi</th>
          </tr></thead>
          <tbody>{rows.map((prospect) => <tr key={prospect.id}>
            <th scope="row">
              <span className="prospect-name">{prospect.name}</span>
              {(prospect.category || prospect.term) && <small className="muted">{[prospect.category, prospect.term].filter(Boolean).join(" · ")}</small>}
            </th>
            <td>{prospect.area || "—"}</td>
            <td className="prospect-phone">
              {prospect.phone ? (/^\+62\d+$/.test(prospect.phone) ? <a href={`tel:${prospect.phone}`}>{prospect.phone}</a> : prospect.phone) : "—"}
            </td>
            <td className="prospect-date">
              {/^\d{4}-\d{2}-\d{2}T/.test(prospect.savedAt ?? "") ? <time dateTime={prospect.savedAt}>{prospect.savedAt.slice(0, 10)}</time> : "—"}
            </td>
            <td className="prospect-actions">
              <div className="prospect-action-group">
                {isMobile(prospect.phone ?? "") && (
                  <button
                    type="button"
                    data-slot="button"
                    data-variant="outline"
                    className="icon-button"
                    title="Siapkan pesan WhatsApp"
                    aria-label={`Siapkan pesan WhatsApp untuk ${prospect.name}`}
                    onClick={() => onDraft(prospect.id)}
                  >
                    <IconBrandWhatsapp size={17} aria-hidden="true" />
                  </button>
                )}
                <LeadActionButton prospect={prospect} onNotice={setNotice} />
                {prospect.mapsUrl && (
                  <a
                    href={prospect.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-slot="button"
                    data-variant="outline"
                    className="icon-button"
                    title="Buka di Google Maps"
                    aria-label={`Buka ${prospect.name} di Google Maps`}
                  >
                    <IconMapPin size={17} aria-hidden="true" />
                  </a>
                )}
              </div>
            </td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="saved-prospects-footer">
        <p className="muted">Menampilkan {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} dari {total}</p>
        <nav data-slot="pagination" aria-label="Halaman prospek tersimpan">
          <button type="button" aria-label="Halaman sebelumnya" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <IconChevronLeft size={18} aria-hidden="true" />
          </button>
          {visiblePages.map((pageNumber, index) => (
            <Fragment key={pageNumber}>
              {index > 0 && pageNumber - visiblePages[index - 1] > 1 && <span className="pagination-ellipsis" aria-hidden="true">…</span>}
              <button type="button" aria-current={pageNumber === page ? "page" : undefined} aria-label={`Halaman ${pageNumber}`} onClick={() => setPage(pageNumber)}>
                {pageNumber}
              </button>
            </Fragment>
          ))}
          <button type="button" aria-label="Halaman berikutnya" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            <IconChevronRight size={18} aria-hidden="true" />
          </button>
          <span className="sr-only" role="status">Halaman {page} dari {pages}</span>
        </nav>
      </div>
    </>)}
  </section>;
}
