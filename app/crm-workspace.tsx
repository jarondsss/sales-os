"use client";

import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { IconArrowDown, IconArrowUp, IconBrandWhatsapp, IconCalendarEvent, IconCheck, IconChevronLeft, IconChevronRight, IconCircleDot, IconDashboard, IconDotsVertical, IconFileUpload, IconFilter, IconFilterPlus, IconInnerShadowTop, IconListDetails, IconPencil, IconSearch, IconSelector, IconSettings, IconUsers, IconX } from "@tabler/icons-react";
import { motion, useAnimate, useReducedMotion } from "motion/react";
import { stages, type CrmData, type Lead } from "../lib/crm-model";
import BusinessProspectsForm from "./business-prospects-form";
import { LoadingOverlay, type ChangeNotice } from "./loading";
import CrmLead, { consentLabel } from "./crm-lead";
import LeadImportForm from "./lead-import-form";
import LeadIntentForm from "./lead-intent-form";
import SalesAreaForm from "./sales-area-form";
import SpkTargetForm from "./spk-target-form";
import WhatsAppOutreach from "./whatsapp-outreach";
import SalesOverview from "./sales-overview";
import { Badge, Button } from "./ui/dashboard";
import { InlineSelect, SelectOption } from "./ui/select-field";

const sections = [
  ["overview", "Ringkasan", IconDashboard], ["leads", "Prospek", IconUsers], ["pipeline", "Pipeline", IconListDetails],
  ["tasks", "Follow-up", IconCalendarEvent], ["business", "Cari bisnis", IconSearch], ["whatsapp", "WhatsApp", IconBrandWhatsapp],
  ["imports", "Impor", IconFileUpload], ["settings", "Pengaturan", IconSettings],
] as const;
type Section = (typeof sections)[number][0];
type OpenLead = (id: string) => void;
const bandLabels = { high: "Tinggi", medium: "Sedang", low: "Rendah", unknown: "Belum diketahui" };

const emptyFilters = { consent: "", stage: "", intent: "", query: "", area: "", model: "", minimum: "" };
type Filters = typeof emptyFilters;
type FilterKey = keyof Filters;
type SortKey = "name" | "area" | "model" | "consent" | "stage" | "score" | "createdAt";
const filterMeta: Record<FilterKey, { label: string; op: string; placeholder?: string; options?: readonly (readonly [string, string])[] }> = {
  consent: { label: "Izin kontak", op: "is any of", options: Object.entries(consentLabel) },
  stage: { label: "Tahap", op: "is any of", options: stages.map((stage) => [stage, stage] as const) },
  intent: { label: "Intent", op: "is any of", options: Object.entries(bandLabels) },
  query: { label: "Lead", op: "contains", placeholder: "Nama atau kontak…" },
  area: { label: "Area", op: "contains", placeholder: "Area…" },
  model: { label: "Produk", op: "contains", placeholder: "Produk…" },
  minimum: { label: "Skor", op: "≥", placeholder: "0–100" },
};

function filterAndSortLeads(leads: Lead[], filters: Filters, sort: { key: SortKey; asc: boolean }) {
  const normalized = (value: string) => value.trim().toLowerCase();
  return leads.filter((lead) =>
    normalized(`${lead.name} ${lead.id} ${lead.contact}`).includes(normalized(filters.query)) &&
    normalized(lead.area).includes(normalized(filters.area)) && normalized(lead.model).includes(normalized(filters.model)) &&
    (!filters.consent || lead.consent === filters.consent) && (!filters.stage || lead.stage === filters.stage) &&
    (!filters.intent || lead.intent === filters.intent) &&
    (!filters.minimum || (lead.score !== null && lead.score >= Number(filters.minimum))),
  ).sort((a, b) => {
    const dir = sort.asc ? 1 : -1;
    if (sort.key === "score") return ((a.score ?? -1) - (b.score ?? -1)) * dir;
    return String(a[sort.key] || "").localeCompare(String(b[sort.key] || ""), "id") * dir;
  });
}

function FilterToolbar({ chips, filters, onSetFilter, onToggleChip, onRemoveChip, onClear }: {
  chips: FilterKey[]; filters: Filters; onSetFilter: (key: FilterKey, value: string) => void;
  onToggleChip: (key: FilterKey) => void; onRemoveChip: (key: FilterKey) => void; onClear?: () => void;
}) {
  return <div className="lead-toolbar">
    <div className="lead-filter-bar">
      {chips.map((key) => {
        const meta = filterMeta[key];
        return <div key={key} className="filter-chip">
          <span className="filter-chip-key"><IconCircleDot size={14} aria-hidden="true" />{meta.label}</span>
          <span className="filter-chip-op">{meta.op}</span>
          <div className="filter-chip-val">
            {meta.options ? <InlineSelect label={meta.label} value={filters[key] || "all"} onValueChange={(value) => onSetFilter(key, value === "all" ? "" : value)}>
              <SelectOption value="all" tone="">Semua</SelectOption>
              {meta.options.map(([value, label]) => <SelectOption key={value} value={value} tone={key === "stage" ? (value === "Lost" ? "declined" : value === "Review" ? "medium" : "granted") : value}>{label}</SelectOption>)}
            </InlineSelect> : <input
              type={key === "minimum" ? "number" : "search"}
              min={key === "minimum" ? "0" : undefined}
              max={key === "minimum" ? "100" : undefined}
              aria-label={meta.label}
              placeholder={meta.placeholder}
              value={filters[key]}
              onChange={(event) => onSetFilter(key, event.target.value)}
            />}
          </div>
          <button type="button" className="filter-chip-remove" title={`Hapus filter ${meta.label}`} aria-label={`Hapus filter ${meta.label}`} onClick={() => onRemoveChip(key)}>
            <IconDotsVertical size={14} aria-hidden="true" />
          </button>
        </div>;
      })}
      <details className="filter-add">
        <summary className="filter-add-btn" aria-label="Tambah filter" title="Tambah filter">
          <IconFilterPlus size={15} aria-hidden="true" />
        </summary>
        <div className="filter-add-menu" role="group" aria-label="Pilih filter">
          {(Object.keys(filterMeta) as FilterKey[]).map((key) => {
            const active = chips.includes(key);
            return <button key={key} type="button" aria-pressed={active} onClick={(event) => {
              onToggleChip(key);
              event.currentTarget.closest("details")?.removeAttribute("open");
            }}>
              <span>{filterMeta[key].label}</span>
              {active && <IconCheck size={14} aria-hidden="true" />}
            </button>;
          })}
        </div>
      </details>
    </div>
    {onClear && <button type="button" className="filter-clear-btn" onClick={onClear}>Clear</button>}
  </div>;
}

function TableFooter({ label, total, pageSize, currentPage, pages, onPageSizeChange, onPageChange }: {
  label: string; total: number; pageSize: number; currentPage: number; pages: number;
  onPageSizeChange: (size: number) => void; onPageChange: (page: number) => void;
}) {
  const visiblePages = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - currentPage) <= 1);
  return <div className="lead-table-footer">
    <div className="rows-per-page">
      <span>Rows per page</span>
      <InlineSelect label="Rows per page" value={String(pageSize)} onValueChange={(value) => onPageSizeChange(Number(value))}>
        {[5, 10, 20, 50].map((size) => <SelectOption key={size} value={String(size)}>{size}</SelectOption>)}
      </InlineSelect>
    </div>
    <div className="lead-pagination-bar">
      <p className="muted">{(currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, total)} of {total}</p>
      <nav data-slot="pagination" aria-label={label}>
        <button type="button" aria-label="Halaman sebelumnya" disabled={currentPage <= 1} onClick={() => onPageChange(currentPage - 1)}>
          <IconChevronLeft size={16} aria-hidden="true" />
        </button>
        {visiblePages.map((pageNumber, index) => (
          <Fragment key={pageNumber}>
            {index > 0 && pageNumber - visiblePages[index - 1] > 1 && <span className="pagination-ellipsis" aria-hidden="true">…</span>}
            <button type="button" aria-current={pageNumber === currentPage ? "page" : undefined} aria-label={`Halaman ${pageNumber}`} onClick={() => onPageChange(pageNumber)}>
              {pageNumber}
            </button>
          </Fragment>
        ))}
        <button type="button" aria-label="Halaman berikutnya" disabled={currentPage >= pages} onClick={() => onPageChange(currentPage + 1)}>
          <IconChevronRight size={16} aria-hidden="true" />
        </button>
        <span className="sr-only" role="status">Halaman {currentPage} dari {pages}</span>
      </nav>
    </div>
  </div>;
}

function Prospects({ data, selected, highlighted, openLead, detail }: { data: CrmData; selected: string; highlighted: string; openLead: OpenLead; detail: ReactNode }) {
  const [filters, setFilters] = useState(emptyFilters);
  const [chips, setChips] = useState<FilterKey[]>(["consent"]);
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: "createdAt", asc: false });
  const [pageSize, setPageSize] = useState(5);
  const [page, setPage] = useState<number | "highlighted">(highlighted ? "highlighted" : 1);
  const setFilter = (name: FilterKey, value: string) => { setFilters((current) => ({ ...current, [name]: value })); setPage(1); };
  const toggleChip = (key: FilterKey) => {
    setChips((current) => current.includes(key) ? (current.length > 1 ? current.filter((item) => item !== key) : current) : [...current, key]);
    if (chips.includes(key)) setFilter(key, "");
  };
  const removeChip = (key: FilterKey) => {
    setFilter(key, "");
    setChips((current) => current.length > 1 ? current.filter((item) => item !== key) : current);
  };
  const clearFilters = () => { setFilters(emptyFilters); setChips(["consent"]); setPage(1); };
  const toggleSort = (key: SortKey) => setSort((current) => ({ key, asc: current.key === key ? !current.asc : true }));
  const sortIcon = (key: SortKey) => sort.key !== key ? <IconSelector size={14} aria-hidden="true" /> : sort.asc ? <IconArrowUp size={14} aria-hidden="true" /> : <IconArrowDown size={14} aria-hidden="true" />;

  // ponytail: client-side filter + page slice handles <5k leads; move to server query when MASTER_LEADS exceeds 5k rows.
  const filtered = filterAndSortLeads(data.leads, filters, sort);
  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const highlightedIndex = page === "highlighted" ? filtered.findIndex((lead) => lead.id === highlighted) : -1;
  const currentPage = page === "highlighted" ? Math.floor(Math.max(0, highlightedIndex) / pageSize) + 1 : Math.min(page, pages);
  const rows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  return <>
    <div className="section-heading"><h1>Prospek</h1></div>
    <div className="lead-layout">
      <section className="surface lead-table-card" aria-label="Daftar prospek">
        <FilterToolbar chips={chips} filters={filters} onSetFilter={setFilter} onToggleChip={toggleChip} onRemoveChip={removeChip} onClear={clearFilters} />
        {total === 0 ? <p className="muted lead-table-empty">{data.leads.length ? "Tidak ada lead yang cocok dengan filter." : "Belum ada prospek. Impor batch atau tambahkan dari Cari bisnis untuk mulai."}</p> : <>
          <div data-slot="table-container" className="business-results-table saved-prospects-table lead-master-table" role="region" aria-label="Tabel Master Leads" tabIndex={0}>
            <table data-slot="table" aria-label="Tabel Master Leads">
              <thead><tr>
                <th scope="col"><button type="button" className="table-sort-btn" onClick={() => toggleSort("name")}>Lead {sortIcon("name")}</button></th>
                <th scope="col"><button type="button" className="table-sort-btn" onClick={() => toggleSort("area")}>Area {sortIcon("area")}</button></th>
                <th scope="col">Kontak</th>
                <th scope="col"><button type="button" className="table-sort-btn" onClick={() => toggleSort("model")}>Produk {sortIcon("model")}</button></th>
                <th scope="col"><button type="button" className="table-sort-btn" onClick={() => toggleSort("consent")}>Izin kontak {sortIcon("consent")}</button></th>
                <th scope="col"><button type="button" className="table-sort-btn" onClick={() => toggleSort("stage")}>Tahap {sortIcon("stage")}</button></th>
                <th scope="col"><button type="button" className="table-sort-btn" onClick={() => toggleSort("score")}>Intent & skor {sortIcon("score")}</button></th>
                <th scope="col"><button type="button" className="table-sort-btn" onClick={() => toggleSort("createdAt")}>Terdaftar {sortIcon("createdAt")}</button></th>
                <th scope="col" className="prospect-actions-col">Aksi</th>
              </tr></thead>
              <tbody>{rows.map((lead) => <tr key={lead.id} data-selected={lead.id === selected || lead.id === highlighted || undefined}>
                <th scope="row">
                  <span className="prospect-name">{lead.name || "Lead tanpa nama"}</span>
                </th>
                <td>{lead.area || "—"}</td>
                <td className="prospect-phone">
                  {lead.contact ? (/^\+62\d+$/.test(lead.contact) ? <a href={`tel:${lead.contact}`}>{lead.contact}</a> : lead.contact) : "—"}
                  {lead.channel && <small className="muted">{lead.channel}</small>}
                </td>
                <td>
                  {lead.model || "—"}
                  {lead.payment && <small className="muted">{lead.payment}</small>}
                </td>
                <td><span className="status-pill" data-tone={lead.consent}><span className="status-dot" aria-hidden="true" />{consentLabel[lead.consent]}</span></td>
                <td><Badge className="stage-label">{lead.stage}</Badge></td>
                <td className="prospect-phone"><span className="intent-cell" data-tone={lead.intent}><span className="status-dot" aria-hidden="true" />{lead.score !== null ? `${bandLabels[lead.intent]} · ${lead.score}/100` : bandLabels[lead.intent]}</span></td>
                <td className="prospect-date">{lead.createdAt ? <time dateTime={lead.createdAt}>{lead.createdAt}</time> : "—"}</td>
                <td className="prospect-actions">
                  <Button
                    type="button"
                    variant="outline"
                    className="icon-button"
                    title={`Edit ${lead.name || "lead tanpa nama"}`}
                    aria-label={`Edit ${lead.name || "lead tanpa nama"}`}
                    aria-haspopup="dialog"
                    aria-expanded={lead.id === selected}
                    onClick={() => openLead(lead.id)}
                  >
                    <IconPencil size={17} aria-hidden="true" />
                  </Button>
                </td>
              </tr>)}</tbody>
            </table>
          </div>
          <TableFooter label="Halaman master leads" total={total} pageSize={pageSize} currentPage={currentPage} pages={pages} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} onPageChange={setPage} />
        </>}
      </section>
      {detail}
    </div>
  </>;
}

function Pipeline({ data, openLead }: { data: CrmData; openLead: OpenLead }) {
  const [filters, setFilters] = useState(emptyFilters);
  const [chips, setChips] = useState<FilterKey[]>(["stage", "intent"]);
  const [showFilters, setShowFilters] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: "createdAt", asc: false });
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  const setFilter = (name: FilterKey, value: string) => { setFilters((current) => ({ ...current, [name]: value })); setPage(1); };
  const toggleChip = (key: FilterKey) => {
    setChips((current) => current.includes(key) ? current.filter((item) => item !== key) : [...current, key]);
    if (chips.includes(key)) setFilter(key, "");
  };
  const removeChip = (key: FilterKey) => {
    setFilter(key, "");
    setChips((current) => current.filter((item) => item !== key));
  };
  const resetPipeline = () => {
    setFilters(emptyFilters);
    setChips([]);
    setShowFilters(false);
    setSort({ key: "createdAt", asc: false });
    setPage(1);
  };
  const toggleSort = (key: SortKey) => setSort((current) => ({ key, asc: current.key === key ? !current.asc : true }));
  const sortIcon = (key: SortKey) => sort.key !== key ? <IconSelector size={14} aria-hidden="true" /> : sort.asc ? <IconArrowUp size={14} aria-hidden="true" /> : <IconArrowDown size={14} aria-hidden="true" />;

  const latestOrderByLead = new Map(data.orders.map((order) => [order.leadId, order]));
  const filtered = filterAndSortLeads(data.leads, filters, sort);
  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, pages);
  const rows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const activeCount = Object.values(filters).filter(Boolean).length || chips.length;

  return <section className="surface lead-table-card" aria-label="Pipeline deals">
    <div className="pipeline-card-header">
      <div>
        <h1>Pipeline</h1>
        <p className="muted">{total} of {data.leads.length} deals</p>
      </div>
      <div className="pipeline-header-actions">
        <button type="button" className="pipeline-filter-toggle" aria-expanded={showFilters} onClick={() => {
          if (!showFilters && chips.length === 0) setChips(["stage", "intent"]);
          setShowFilters((open) => !open);
        }}>
          <IconFilter size={15} aria-hidden="true" />
          <span>Advanced filter</span>
          {activeCount > 0 && <span className="filter-count-badge">{activeCount}</span>}
        </button>
        <button type="button" className="filter-clear-btn" onClick={resetPipeline}>Reset</button>
      </div>
    </div>
    {showFilters && <FilterToolbar chips={chips} filters={filters} onSetFilter={setFilter} onToggleChip={toggleChip} onRemoveChip={removeChip} />}
    {total === 0 ? <p className="muted lead-table-empty">{data.leads.length ? "Tidak ada deal di pipeline yang cocok dengan filter." : "Belum ada lead di pipeline."}</p> : <>
      <div data-slot="table-container" className="business-results-table saved-prospects-table lead-master-table pipeline-table" role="region" aria-label="Tabel Pipeline" tabIndex={0}>
        <table data-slot="table" aria-label="Tabel Pipeline">
          <thead><tr>
            <th scope="col"><button type="button" className="table-sort-btn" onClick={() => toggleSort("name")}>Deal {sortIcon("name")}</button></th>
            <th scope="col"><button type="button" className="table-sort-btn" onClick={() => toggleSort("area")}>Area {sortIcon("area")}</button></th>
            <th scope="col"><button type="button" className="table-sort-btn" onClick={() => toggleSort("stage")}>Stage {sortIcon("stage")}</button></th>
            <th scope="col"><button type="button" className="table-sort-btn" onClick={() => toggleSort("model")}>Value {sortIcon("model")}</button></th>
            <th scope="col" className="pipeline-num"><button type="button" className="table-sort-btn" onClick={() => toggleSort("score")}>Prob. {sortIcon("score")}</button></th>
            <th scope="col" className="pipeline-num"><button type="button" className="table-sort-btn" onClick={() => toggleSort("createdAt")}>Close Date {sortIcon("createdAt")}</button></th>
          </tr></thead>
          <tbody>{rows.map((lead) => {
            const order = latestOrderByLead.get(lead.id);
            const closeDate = order?.delivered || order?.decision || order?.signed || lead.createdAt;
            const valueText = [lead.model, order ? (order.delivered ? "Delivery" : order.leasing === "approved" ? "Approved" : "SPK") : lead.payment].filter(Boolean).join(" · ") || "—";
            return <tr key={lead.id} className="pipeline-row" onClick={() => openLead(lead.id)}>
              <th scope="row">
                <button type="button" className="pipeline-deal-btn" onClick={(event) => { event.stopPropagation(); openLead(lead.id); }}>
                  {lead.name || "Lead tanpa nama"}
                </button>
              </th>
              <td>{lead.area || "—"}</td>
              <td><Badge className="stage-label">{lead.stage}</Badge></td>
              <td className="pipeline-value">{valueText}</td>
              <td className="pipeline-num">{lead.score !== null ? `${lead.score}%` : "—"}</td>
              <td className="pipeline-num prospect-date">{closeDate ? <time dateTime={closeDate}>{closeDate}</time> : "—"}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <TableFooter label="Halaman pipeline" total={total} pageSize={pageSize} currentPage={currentPage} pages={pages} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} onPageChange={setPage} />
    </>}
  </section>;
}

function DailyAction({ data, openLead }: { data: CrmData; openLead: OpenLead }) {
  const leads = new Map(data.leads.map((lead) => [lead.id, lead]));
  const open = data.tasks.filter((task) => task.status === "open").sort((a, b) => a.date.localeCompare(b.date));
  const closed = data.tasks.filter((task) => task.status !== "open").slice().reverse();
  const groups = [["Jatuh tempo", open.filter((task) => task.date && task.date <= data.today)], ["Terjadwal", open.filter((task) => !task.date || task.date > data.today)], ["Riwayat", closed]] as const;
  return <><div className="section-heading"><h1>Follow-up</h1><span className="muted">{data.today}</span></div><div className="action-grid">
    {groups.map(([title, tasks]) => <section className="surface" key={title}><h2>{title}</h2>
      {tasks.length === 0 ? <p className="muted">Belum ada tugas.</p> : <ul className="activity-list">{tasks.map((task) => <li key={task.id}>
        <strong>{task.title}</strong><span>{[task.date, task.status === "canceled" ? "Dibatalkan" : task.status === "done" ? "Selesai" : "Terbuka"].join(" · ")}</span>
        {task.outcome && <small>{task.outcome}</small>}
        {leads.has(task.leadId) && <button className="text-button" onClick={() => openLead(task.leadId)}>{leads.get(task.leadId)?.name || "Lead tanpa nama"}</button>}
      </li>)}</ul>}
    </section>)}
  </div></>;
}

export default function CrmWorkspace({ email, signOutControl }: { email: string; signOutControl: ReactNode }) {
  const [section, setSection] = useState<Section>("overview");
  const [content, animate] = useAnimate<HTMLElement>();
  const reduceMotion = useReducedMotion();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuLineTransition = {
    duration: reduceMotion ? 0 : .28,
    delay: !reduceMotion && mobileMenuOpen ? .12 : 0,
    ease: "easeInOut" as const,
  };
  const [followedUpIds, setFollowedUpIds] = useState<ReadonlySet<string>>(() => new Set());
  const [changeNotice, setChangeNotice] = useState<ChangeNotice | null>(null);
  useEffect(() => {
    if (!changeNotice) return;
    const timer = window.setTimeout(() => setChangeNotice(null), changeNotice.failed ? 5000 : 2200);
    return () => window.clearTimeout(timer);
  }, [changeNotice]);

  function onFollowUp(id: string) {
    setFollowedUpIds((current) => new Set(current).add(id));
  }
  const [data, setData] = useState<CrmData | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState("");
  const [highlighted, setHighlighted] = useState("");
  const [busy, setBusy] = useState(false);
  const detailPanel = useRef<HTMLDivElement>(null);
  const mobileMenuButton = useRef<HTMLButtonElement>(null);
  const loading = useRef<AbortController | null>(null);
  const pending = useRef(false);
  const retry = useRef<{ data: string; id: string } | null>(null);

  const refresh = useCallback(async () => {
    loading.current?.abort();
    const controller = new AbortController();
    loading.current = controller;
    try {
      const response = await fetch("/api/crm", { signal: controller.signal });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error);
      setData(payload);
      setError("");
      return true;
    } catch {
      if (!controller.signal.aborted) setError("CRM belum bisa dimuat. Coba lagi.");
      return false;
    }
  }, []);
  const lead = data?.leads.find((item) => item.id === selected);
  const visibleLeadId = lead?.id;
  useEffect(() => { void refresh(); return () => loading.current?.abort(); }, [refresh]);
  useEffect(() => { if (section === "leads") void refresh(); }, [section, refresh]);
  useEffect(() => { if (section === "leads" && visibleLeadId) detailPanel.current?.focus(); }, [section, visibleLeadId]);
  useEffect(() => {
    if (reduceMotion || !content.current) return;
    const animation = animate(content.current, { opacity: [.86, 1], y: [4, 0] }, { duration: .17, ease: "easeOut" });
    return () => animation.cancel();
  }, [section, reduceMotion, animate, content]);

  function openLead(id: string) { setSelected(id); setSection("leads"); }
  function showProspect(id: string) {
    setSelected("");
    setHighlighted(id);
    setSection("leads");
  }
  function closeLead() { if (!busy) setSelected(""); }
  function closeMobileMenu() {
    if (!mobileMenuOpen) return;
    setMobileMenuOpen(false);
    mobileMenuButton.current?.focus();
  }

  function selectSection(id: Section) {
    setHighlighted("");
    setSection(id);
    closeMobileMenu();
  }
  async function mutate(action: string, fields: Record<string, unknown>) {
    if (!lead || pending.current) return false;
    const command = { leadId: lead.id, action, ...fields };
    const fingerprint = JSON.stringify(command);
    const requestId = retry.current?.data === fingerprint ? retry.current.id : crypto.randomUUID();
    retry.current = { data: fingerprint, id: requestId };
    pending.current = true;
    setBusy(true);
    setChangeNotice(null);
    try {
      const response = await fetch("/api/crm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...command, requestId }) });
      const payload = await response.json();
      if (!response.ok) {
        if (response.status < 500) retry.current = null;
        setChangeNotice({ text: payload.error ?? "Perubahan belum tersimpan.", failed: true });
        return false;
      }
      retry.current = null;
      setChangeNotice({ text: await refresh() ? "Perubahan tersimpan." : "Perubahan tersimpan. Muat ulang untuk melihat data terbaru." });
      return true;
    } catch {
      setChangeNotice({ text: "Perubahan belum terkonfirmasi. Coba simpan ulang dengan isian yang sama.", failed: true });
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <><div className="workspace" inert={!data && !error} aria-busy={!data && !error} data-sidebar={sidebarOpen ? "expanded" : "collapsed"} data-mobile-menu={mobileMenuOpen ? "open" : "closed"} onKeyDown={(event) => {
    if (event.key === "Escape" && !event.defaultPrevented) closeMobileMenu();
  }}>
    <header className="workspace-header">
      <div className="workspace-header-title">
        <Button type="button" variant="outline" className="sidebar-toggle" aria-controls="workspace-sidebar" aria-expanded={sidebarOpen} aria-label={sidebarOpen ? "Ringkas navigasi" : "Perluas navigasi"} title={sidebarOpen ? "Ringkas navigasi" : "Perluas navigasi"} onClick={() => setSidebarOpen((open) => !open)}>
          <motion.span className="sidebar-toggle-icon" initial={false} animate={{ rotate: sidebarOpen ? 0 : 180 }} transition={{ duration: reduceMotion ? 0 : .16, ease: "easeOut" }}><IconChevronLeft size={14} aria-hidden="true" /></motion.span>
        </Button>
        <Button ref={mobileMenuButton} type="button" variant="outline" className="mobile-menu-toggle" aria-controls="workspace-sidebar" aria-expanded={mobileMenuOpen} aria-label={mobileMenuOpen ? "Tutup navigasi" : "Buka navigasi"} onClick={() => setMobileMenuOpen((open) => !open)}>
          <motion.span
            className="mobile-menu-icon"
            aria-hidden="true"
            initial={false}
            animate={{ rotate: mobileMenuOpen ? 180 : 0 }}
            transition={{ duration: reduceMotion ? 0 : .48, ease: [.42, 0, .24, 1] }}
          >
            <motion.span initial={false} animate={{ y: mobileMenuOpen ? 5 : 0, rotate: mobileMenuOpen ? 45 : 0 }} transition={menuLineTransition} />
            <motion.span initial={false} animate={{ scaleX: mobileMenuOpen ? 0 : 1, opacity: mobileMenuOpen ? 0 : 1 }} transition={menuLineTransition} />
            <motion.span initial={false} animate={{ y: mobileMenuOpen ? -5 : 0, rotate: mobileMenuOpen ? -45 : 0 }} transition={menuLineTransition} />
          </motion.span>
        </Button>
        <span>{sections.find(([id]) => id === section)?.[1]}</span>
      </div>
      {section !== "business" && <Button type="button" onClick={() => selectSection("business")}><IconSearch size={16} aria-hidden="true" /> Peluang bisnis</Button>}
    </header>
    <aside className="sidebar" id="workspace-sidebar">
      <div className="brand"><IconInnerShadowTop size={23} aria-hidden="true" /><span>Sales OS</span></div>
      <nav aria-label="Navigasi Sales OS">{sections.map(([id, label, Icon]) => <button type="button" key={id} aria-label={label} title={sidebarOpen ? undefined : label} aria-current={section === id ? "page" : undefined} onClick={() => selectSection(id)}>
        {section === id && <motion.span aria-hidden="true" className="nav-indicator" layoutId={reduceMotion ? undefined : "sales-os-current-section"} transition={{ duration: .17, ease: "easeOut" }} />}
        <Icon size={18} aria-hidden="true" /><span className="nav-label">{label}</span>
      </button>)}</nav>
      <div className="account"><span className="account-avatar" aria-hidden="true">{email[0].toUpperCase()}</span><span className="account-email">{email}</span>{signOutControl}</div>
    </aside>
    <div className="workspace-main">
    <main className="workspace-content" ref={content}>
      {error && <div className="notice" role="alert">{error} <button type="button" className="text-button" onClick={() => { void refresh(); }}>Muat ulang</button></div>}
      {!data && !error && <p role="status">Memuat CRM…</p>}
      {data && section === "overview" && <SalesOverview data={data} openFollowUp={() => setSection("tasks")} openPipeline={() => setSection("pipeline")} />}
      {data && section === "leads" && <Prospects data={data} selected={selected} highlighted={highlighted} openLead={openLead} detail={lead ? <>
        <div className="lead-modal-overlay" aria-hidden="true" onClick={closeLead} />
        <div ref={detailPanel} role="dialog" aria-modal="true" aria-labelledby="lead-detail-title" className="surface lead-modal" tabIndex={-1} onKeyDown={(event) => {
          if (event.key === "Escape" && !event.defaultPrevented) { event.stopPropagation(); closeLead(); }
        }}>
          <Button type="button" variant="outline" className="icon-button lead-modal-close" aria-label="Tutup detail prospek" title="Tutup" disabled={busy} onClick={closeLead}>
            <IconX size={17} aria-hidden="true" />
          </Button>
          <CrmLead key={lead.id} {...{ lead, data, busy, mutate }} />
        </div>
      </> : null} />}
      {data && section === "pipeline" && <Pipeline data={data} openLead={openLead} />}
      {data && section === "tasks" && <DailyAction data={data} openLead={openLead} />}
      <div hidden={section !== "business"}><BusinessProspectsForm active={section === "business"} followedUpIds={followedUpIds} onFollowUp={onFollowUp} onChangeNotice={setChangeNotice} onShowProspect={showProspect} /></div>
      {section === "whatsapp" && <WhatsAppOutreach followedUpIds={followedUpIds} onFollowUp={onFollowUp} onChangeNotice={setChangeNotice} openBusiness={() => setSection("business")} />}
      {section === "imports" && <><h1>Data Center</h1><div className="report-grid"><section className="surface"><LeadImportForm onImported={() => { void refresh(); }} onChangeNotice={setChangeNotice} /></section>
        <section className="surface"><h2>Impor terakhir</h2>{!data?.imports.length ? <p className="muted">Belum ada batch inbound yang tercatat.</p> : data.imports.map((batch) => <details key={batch.id}>
          <summary>{batch.date} · {batch.accepted} diterima · {batch.duplicate} duplikat · {batch.invalid} invalid</summary>
          <p className="lead-id">{batch.id}</p>{batch.issues.length > 0 && <ul className="activity-list">{batch.issues.map((row) => <li key={row.row}>Baris {row.row} · {row.issue || row.status}</li>)}</ul>}
        </details>)}</section></div><div className="surface simulation"><details><summary>Uji intent tanpa lead</summary><LeadIntentForm /></details></div></>}
      {section === "settings" && <><h1>Pengaturan</h1><div className="report-grid"><section className="surface"><SpkTargetForm onSaved={() => { void refresh(); }} onChangeNotice={setChangeNotice} /></section>
        <div className="surface"><SalesAreaForm onSaved={() => { void refresh(); }} onChangeNotice={setChangeNotice} /></div></div></>}
    </main>
    </div>
  </div>
    {!data && !error && <LoadingOverlay />}
    {busy && <LoadingOverlay label="Menyimpan perubahan…" />}
    <div role="status" className={changeNotice ? "page-loading change-notice" : "sr-only"}>
      {changeNotice && <div className="surface change-notice-panel">
        {changeNotice.failed ? <IconX size={28} aria-hidden="true" /> : <IconCheck size={28} aria-hidden="true" />}
        <p>{changeNotice.text}</p>
      </div>}
    </div>
  </>;
}
