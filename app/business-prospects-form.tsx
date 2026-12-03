"use client";

import { IconChevronLeft, IconChevronRight, IconInnerShadowTop } from "@tabler/icons-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { BusinessProspects } from "../lib/business-prospects";
import type { SalesAreas } from "../lib/sales-areas";
import { areaLabel, districtCodes, jabodetabek, salesKeywords } from "../lib/sales-references";
import SavedBusinessProspectsList from "./saved-business-prospects";
import type { ChangeNotice } from "./loading";
import { SelectField, SelectGroup, SelectOption } from "./ui/select-field";

const endpoint = "/api/business-prospects";
const pageSize = 5;

export default function BusinessProspectsForm({ active, followedUpIds, onFollowUp, onChangeNotice, onShowProspect }: { active: boolean; followedUpIds: ReadonlySet<string>; onFollowUp: (id: string) => void; onChangeNotice: (notice: ChangeNotice) => void; onShowProspect: (id: string) => void }) {
  const [areas, setAreas] = useState<SalesAreas | null>(null);
  const [area, setArea] = useState("");
  const [term, setTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const pending = useRef(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [result, setResult] = useState<(BusinessProspects & { signature: string | null }) | null>(null);
  const [page, setPage] = useState(1);
  const savingRequest = useRef(false);
  const [saving, setSaving] = useState(false);
  const [savedUrl, setSavedUrl] = useState("");
  const [savedRevision, setSavedRevision] = useState(0);
  const keywordListId = useId();

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    async function load() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        if (controller.signal.aborted) return;
        const nextAreas: SalesAreas = data;
        const primary = nextAreas.primary.filter((name) => jabodetabek[name]);
        const secondary = nextAreas.secondary.filter((name) => districtCodes.has(name));
        setAreas({ primary, secondary });
        setArea((current) => [...primary, ...secondary].includes(current) ? current : "");
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(error instanceof Error && error.message !== "Failed to fetch" ? error.message : "Runner belum bisa dimuat.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [active, reload]);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || savingRequest.current || loading || loadError || !term.trim() || !area) return;
    pending.current = true;
    setSearching(true);
    setSearchError("");
    setResult(null);
    setPage(1);
    setSavedUrl("");
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ term: term.trim(), area }),
      });
      const data = await response.json();
      if (!response.ok) { setSearchError(data.error ?? "Pencarian gagal. Coba lagi."); return; }
      setResult(data);
    } catch {
      setSearchError("Pencarian belum selesai. Cek koneksi ke Sales OS lokal, lalu coba lagi.");
    } finally {
      pending.current = false;
      setSearching(false);
    }
  }

  async function save() {
    if (!result?.signature || savedUrl || savingRequest.current || pending.current) return;
    savingRequest.current = true;
    setSaving(true);
    try {
      const { signature, ...preview } = result;
      const response = await fetch(endpoint, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ result: preview, signature }),
      });
      const data = await response.json();
      if (!response.ok) { onChangeNotice({ text: data.error ?? "Hasil belum bisa disimpan.", failed: true }); return; }
      setSavedUrl(data.url);
      onChangeNotice({ text: `${data.saved} prospek disimpan · ${data.duplicate} sudah ada.` });
      setSavedRevision((value) => value + 1);
    } catch {
      onChangeNotice({ text: "Penyimpanan belum terkonfirmasi. Coba simpan ulang hasil yang sama.", failed: true });
    } finally {
      savingRequest.current = false;
      setSaving(false);
    }
  }

  const pages = Math.ceil((result?.candidates.length ?? 0) / pageSize);
  const pageStart = Math.max(1, Math.min(page - 2, pages - 4));
  const pageNumbers = Array.from({ length: Math.min(5, pages) }, (_, index) => pageStart + index);
  const rows = result?.candidates.slice((page - 1) * pageSize, page * pageSize) ?? [];

  return <>
    <div className="section-heading"><div><h1>Cari bisnis</h1><p className="muted">Hasil hanya memuat bisnis yang mencantumkan nomor HP di listing.</p></div></div>
    <div className="business-search">
      <section className="surface" aria-label="Pencarian bisnis">
        {loading && <p role="status">Memuat area penjualan…</p>}
        {loadError && <p className="notice" role="alert">{loadError} <button type="button" className="text-button" onClick={() => setReload((value) => value + 1)}>Coba lagi</button></p>}
        {!loading && !loadError && areas && (areas.primary.length || areas.secondary.length ? <form className="crm-form business-search-form" onSubmit={search}>
          <label>
            <span>Kata kunci</span>
            <input type="search" list={keywordListId} placeholder="Ketik atau pilih kata kunci" required maxLength={100} value={term} disabled={searching} onChange={(event) => setTerm(event.target.value)} />
            <datalist id={keywordListId}>
              {Object.entries(salesKeywords).flatMap(([group, words]) => words.map((word) => <option key={word} value={word}>{group}</option>))}
            </datalist>
          </label>
          <SelectField label="Area penjualan" placeholder="Pilih area" required value={area} disabled={searching} onValueChange={setArea}>
            {areas.primary.length > 0 && <SelectGroup label="Area utama">{areas.primary.map((name) => <SelectOption key={name} value={name} tone="granted">{name}</SelectOption>)}</SelectGroup>}
            {areas.secondary.length > 0 && <SelectGroup label="Area sekunder">{areas.secondary.map((code) => <SelectOption key={code} value={code} tone="medium">{areaLabel(code)}</SelectOption>)}</SelectGroup>}
          </SelectField>
          <button className="button" type="submit" disabled={searching || saving || !area || !term.trim()}>{searching ? "Sedang mencari…" : "Cari bisnis"}</button>
        </form> : <p>Tambahkan area penjualan di Pengaturan untuk mulai mencari.</p>)}
      </section>
      <section className="surface" aria-labelledby="business-results">
        <h2 id="business-results">Hasil pencarian</h2>
        {searchError && <p className="notice" role="alert">{searchError}</p>}
        {searching ? <p className="wa-generating runner-working" role="status">
        <IconInnerShadowTop size={20} aria-hidden="true" />
        <span className="runner-working-text">Runner lokal sedang mencari hingga 100 bisnis di {areaLabel(area)}. Proses ini bisa memakan waktu beberapa menit…</span>
      </p> : <p className="muted" role="status">{result ? `${result.places_read} listing dibaca · ${result.area_matches} kandidat dengan nomor HP di ${result.area}.` : searchError ? "" : "Hasil muncul setelah pencarian selesai."}</p>}
        {result && (result.candidates.length === 0 ? <p>Belum ada bisnis dengan nomor HP yang cocok. Coba kata kunci atau area lain.</p> : <>
          {result.area_matches > result.candidates.length && <p className="muted">Menampilkan {result.candidates.length} kandidat pertama.</p>}
          <div data-slot="table-container" className="business-results-table" role="region" aria-labelledby="business-results" tabIndex={0}>
            <table data-slot="table" aria-labelledby="business-results">
              <thead><tr>
                <th scope="col">Bisnis</th>
                <th scope="col">Area</th>
                <th scope="col">Nomor HP</th>
                <th scope="col">Tautan</th>
              </tr></thead>
              <tbody>{rows.map((candidate) => <tr key={candidate.maps_url}>
                <th scope="row">
                  {candidate.business}
                  {candidate.category && <small className="muted">{candidate.category}</small>}
                </th>
                <td>{candidate.area}</td>
                <td><a href={`tel:${candidate.phone}`}>{candidate.phone}</a></td>
                <td>
                  <a href={candidate.maps_url} target="_blank" rel="noopener noreferrer" aria-label={`Buka ${candidate.business} di Google Maps`}>Google Maps</a>
                  {candidate.website && <small><a href={candidate.website} target="_blank" rel="noopener noreferrer">{new URL(candidate.website).hostname}</a></small>}
                </td>
              </tr>)}</tbody>
            </table>
          </div>
          {pages > 1 && <nav className="prospects-pagination business-results-pagination" aria-label="Halaman hasil pencarian">
            <button type="button" aria-label="Halaman sebelumnya" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <IconChevronLeft size={18} aria-hidden="true" />
            </button>
            {pageNumbers.map((pageNumber) => (
              <button key={pageNumber} type="button" aria-current={pageNumber === page ? "page" : undefined} aria-label={`Halaman ${pageNumber}`} onClick={() => setPage(pageNumber)}>
                {pageNumber}
              </button>
            ))}
            <button type="button" aria-label="Halaman berikutnya" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              <IconChevronRight size={18} aria-hidden="true" />
            </button>
            <span className="sr-only" role="status">Halaman {page} dari {pages}</span>
          </nav>}
          <div className="detail-section">
            {result.signature ? <button className="button" type="button" disabled={saving || !!savedUrl} onClick={() => { void save(); }}>{saving ? "Menyimpan…" : `Simpan ${result.candidates.length} hasil ke database`}</button> : <p className="muted">Database prospek belum dikonfigurasi.</p>}
            {savedUrl && <p><a href={savedUrl} target="_blank" rel="noopener noreferrer">Buka database</a></p>}
          </div>
        </>)}
      </section>
    </div>
    <SavedBusinessProspectsList active={active} revision={savedRevision} areas={areas} followedUpIds={followedUpIds} onFollowUp={onFollowUp} onChangeNotice={onChangeNotice} onShowProspect={onShowProspect} />
  </>;
}
