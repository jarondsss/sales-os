"use client";

import {
  IconBrandWhatsapp,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconCircleDot,
  IconDotsVertical,
  IconExternalLink,
  IconFilterPlus,
  IconMapPin,
  IconUserPlus,
} from "@tabler/icons-react";
import { Fragment, useEffect, useState } from "react";
import type { SavedBusinessProspects } from "../lib/business-prospect-db";
import type { SalesAreas } from "../lib/sales-areas";
import { areaLabel, extraSalesKeywords, jabodetabek, salesKeywords } from "../lib/sales-references";
import type { ChangeNotice } from "./loading";
import { InlineSelect, SelectGroup, SelectOption } from "./ui/select-field";

const pageSize = 10;
const isMobile = (phone: string) => /^\+628[1-9]\d{7,10}$/.test(phone);
const emptyFilters = { area: "", industry: "" };
type FilterKey = keyof typeof emptyFilters;
const filterLabels: Record<FilterKey, string> = { area: "Area", industry: "Industri" };
const defaultChips: FilterKey[] = ["area", "industry"];

type Prospect = SavedBusinessProspects["prospects"][number];

function matchesArea(prospectArea: string, selected: string) {
  if (!selected) return true;
  const label = areaLabel(prospectArea ?? "");
  return label === areaLabel(selected) || (jabodetabek[selected]?.includes(label) ?? false);
}

function matchesIndustry(prospect: Prospect, selected: string) {
  if (!selected) return true;
  const words = salesKeywords[selected] ?? [selected];
  const term = (prospect.term ?? "").trim().toLowerCase();
  const category = (prospect.category ?? "").toLowerCase();
  return words.some((word) => {
    const w = word.toLowerCase();
    return term === w || category.includes(w);
  });
}

async function addProspectLead(prospect: Prospect) {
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
    if ((row.status === "accepted" || row.status === "duplicate") && typeof row.lead_id === "string" && row.lead_id) {
      return { ok: true, leadId: row.lead_id, message: data.replayed || row.status === "duplicate" ? "Sudah ada di Prospek." : "Masuk ke Prospek." };
    }
    return { ok: false, message: row.issue || "Lead belum bisa disimpan." };
  } catch {
    return { ok: false, message: "Lead belum bisa disimpan. Coba lagi." };
  }
}

function LeadActionButton({ prospect, onNotice, onShowProspect }: { prospect: Prospect; onNotice: (notice: ChangeNotice) => void; onShowProspect: (id: string) => void }) {
  const [busy, setBusy] = useState(false);
  const label = busy ? "Menyimpan ke lead…" : "Jadikan lead";

  return (
    <button
      type="button"
      data-slot="button"
      data-variant="outline"
      className="icon-button"
      disabled={busy}
      title={label}
      aria-label={`${label}: ${prospect.name}`}
      onClick={async () => {
        setBusy(true);
        const result = await addProspectLead(prospect);
        setBusy(false);
        onNotice({ text: `${prospect.name}: ${result.message}`, failed: !result.ok });
        if (result.leadId) onShowProspect(result.leadId);
      }}
    >
      <IconUserPlus size={17} aria-hidden="true" />
    </button>
  );
}

export function FollowUpButton({ prospect, followedUp = prospect.followedUp, compact = false, disabled = false, onDone, onNotice }: {
  prospect: Prospect;
  followedUp?: boolean;
  compact?: boolean;
  disabled?: boolean;
  onDone: () => void;
  onNotice: (notice: ChangeNotice) => void;
}) {
  const [busy, setBusy] = useState(false);
  const label = followedUp ? "Sudah follow-up" : busy ? "Menyimpan status…" : "Tandai sudah follow-up";

  async function mark() {
    setBusy(true);
    try {
      const response = await fetch("/api/business-prospects", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: prospect.id }),
      });
      if (!response.ok) {
        const data = await response.json();
        onNotice({ text: data.error ?? "Status follow-up belum bisa disimpan. Coba lagi.", failed: true });
        return;
      }
      onDone();
      onNotice({ text: `${prospect.name} ditandai sudah follow-up.` });
    } catch {
      onNotice({ text: "Status follow-up belum bisa disimpan. Coba lagi.", failed: true });
    } finally {
      setBusy(false);
    }
  }

  return <button
    type="button"
    data-slot="button"
    data-variant="outline"
    data-state={followedUp ? "done" : undefined}
    className={compact ? "icon-button" : "wa-send-cta"}
    disabled={disabled || busy || followedUp}
    title={compact ? label : undefined}
    aria-label={compact ? `${label}: ${prospect.name}` : undefined}
    onClick={mark}
  >
    {followedUp ? <IconCheck size={17} aria-hidden="true" /> : <IconBrandWhatsapp size={17} aria-hidden="true" />}
    {!compact && <span>{label}</span>}
  </button>;
}

export default function SavedBusinessProspectsList({ active, revision, areas, followedUpIds, onFollowUp, onChangeNotice, onShowProspect }: { active: boolean; revision: number; areas?: SalesAreas | null; followedUpIds: ReadonlySet<string>; onFollowUp: (id: string) => void; onChangeNotice: (notice: ChangeNotice) => void; onShowProspect: (id: string) => void }) {
  const [data, setData] = useState<SavedBusinessProspects | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(emptyFilters);
  const [chips, setChips] = useState<FilterKey[]>(defaultChips);

  function setFilter(key: FilterKey, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }

  function removeChip(key: FilterKey) {
    setFilter(key, "");
    setChips((current) => current.filter((item) => item !== key));
  }

  function toggleChip(key: FilterKey) {
    if (chips.includes(key)) setFilter(key, "");
    setChips((current) => current.includes(key) ? current.filter((item) => item !== key) : [...current, key]);
  }

  function clearFilters() {
    setFilters(emptyFilters);
    setChips(defaultChips);
    setPage(1);
  }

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

  const allProspects = data?.prospects ?? [];
  const total = allProspects.length;
  const filtered = allProspects.filter((prospect) => matchesArea(prospect.area, filters.area) && matchesIndustry(prospect, filters.industry));
  const filteredTotal = filtered.length;
  const pages = Math.max(1, Math.ceil(filteredTotal / pageSize));
  const rows = filtered.slice((page - 1) * pageSize, page * pageSize);
  // ponytail: 1-page neighbor window covers hundreds of rows; upgrade to jump input if sheets exceed 1k prospects.
  const visiblePages = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  const primaryAreas = (areas?.primary ?? []).filter((name) => jabodetabek[name]);
  const secondaryAreas = Array.from(new Set((areas?.secondary ?? []).map(areaLabel).filter(Boolean)));
  const knownAreas = new Set([...primaryAreas, ...secondaryAreas]);
  const extraAreas = Array.from(new Set(allProspects.map((prospect) => areaLabel(prospect.area ?? "")).filter((name) => name && !knownAreas.has(name))));
  const extraTerms = extraSalesKeywords(allProspects.map((prospect) => prospect.term));

  return <section className="surface simulation" aria-labelledby="saved-business-heading">
    <div className="section-heading">
      <div>
        <h2 id="saved-business-heading">Prospek bisnis tersimpan</h2>
        {!loading && !error && data && total > 0 && <p className="muted">{filteredTotal === total ? `${total} prospek tersimpan` : `${filteredTotal} dari ${total} prospek tersimpan`}</p>}
      </div>
      {data && <a className="wa-action-link" data-slot="button" data-variant="outline" href={data.url} target="_blank" rel="noopener noreferrer">
        <IconExternalLink size={16} aria-hidden="true" />
        <span>Buka Google Sheets</span>
      </a>}
    </div>
    {loading && <p role="status">Memuat prospek tersimpan…</p>}
    {error && <p className="notice" role="alert">{error} <button type="button" className="text-button" onClick={() => setReload((value) => value + 1)}>Coba lagi</button></p>}
    {!loading && !error && data && (total === 0 ? <p className="muted">Belum ada prospek bisnis yang disimpan.</p> : <>
      <div className="lead-toolbar saved-prospects-toolbar">
        <div className="lead-filter-bar">
          {chips.map((key) => <div key={key} className="filter-chip">
            <span className="filter-chip-key"><IconCircleDot size={14} aria-hidden="true" />{filterLabels[key]}</span>
            <span className="filter-chip-op">is any of</span>
            <div className="filter-chip-val">
              {key === "area" ? <InlineSelect label="Area" value={filters.area || "all"} onValueChange={(value) => setFilter("area", value === "all" ? "" : value)}>
                <SelectOption value="all" tone="">Semua</SelectOption>
                {primaryAreas.length > 0 && <SelectGroup label="Area utama">{primaryAreas.map((name) => <SelectOption key={name} value={name} tone="granted">{name}</SelectOption>)}</SelectGroup>}
                {secondaryAreas.length > 0 && <SelectGroup label="Area sekunder">{secondaryAreas.map((name) => <SelectOption key={name} value={name} tone="medium">{name}</SelectOption>)}</SelectGroup>}
                {extraAreas.length > 0 && <SelectGroup label="Area tersimpan">{extraAreas.map((name) => <SelectOption key={name} value={name}>{name}</SelectOption>)}</SelectGroup>}
              </InlineSelect> : <InlineSelect label="Industri" value={filters.industry || "all"} onValueChange={(value) => setFilter("industry", value === "all" ? "" : value)}>
                <SelectOption value="all" tone="">Semua</SelectOption>
                <SelectGroup label="Kategori">
                  {Object.keys(salesKeywords).map((group) => <SelectOption key={group} value={group}>{group}</SelectOption>)}
                </SelectGroup>
                {Object.entries(salesKeywords).map(([group, words]) => <SelectGroup key={group} label={group}>
                  {words.map((word) => <SelectOption key={word} value={word}>{word}</SelectOption>)}
                </SelectGroup>)}
                {extraTerms.length > 0 && <SelectGroup label="Kata kunci tersimpan">
                  {extraTerms.map((word) => <SelectOption key={word} value={word}>{word}</SelectOption>)}
                </SelectGroup>}
              </InlineSelect>}
            </div>
            <button type="button" className="filter-chip-remove" title={`Hapus filter ${filterLabels[key]}`} aria-label={`Hapus filter ${filterLabels[key]}`} onClick={() => removeChip(key)}>
              <IconDotsVertical size={14} aria-hidden="true" />
            </button>
          </div>)}
          <details className="filter-add">
            <summary className="filter-add-btn" aria-label="Tambah filter" title="Tambah filter">
              <IconFilterPlus size={15} aria-hidden="true" />
            </summary>
            <div className="filter-add-menu" role="group" aria-label="Pilih filter">
              {(Object.keys(filterLabels) as FilterKey[]).map((key) => {
                const activeChip = chips.includes(key);
                return <button
                  key={key}
                  type="button"
                  aria-pressed={activeChip}
                  onClick={(event) => {
                    toggleChip(key);
                    event.currentTarget.closest("details")?.removeAttribute("open");
                  }}
                >
                  <span>{filterLabels[key]}</span>
                  {activeChip && <IconCheck size={14} aria-hidden="true" />}
                </button>;
              })}
            </div>
          </details>
        </div>
        <button type="button" className="filter-clear-btn" onClick={clearFilters}>Clear</button>
      </div>
      {filteredTotal === 0 ? <p className="muted">Tidak ada prospek bisnis yang cocok dengan filter.</p> : <>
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
                  <FollowUpButton compact prospect={prospect} followedUp={prospect.followedUp || followedUpIds.has(prospect.id)} onNotice={onChangeNotice} onDone={() => onFollowUp(prospect.id)} />
                )}
                <LeadActionButton prospect={prospect} onNotice={onChangeNotice} onShowProspect={onShowProspect} />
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
        <p className="muted">Menampilkan {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filteredTotal)} dari {filteredTotal}</p>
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
      </>}
    </>)}
  </section>;
}
