"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { monthlyMetrics, stages, type CrmData, type Lead } from "../lib/crm-model";
import BusinessProspectsForm from "./business-prospects-form";
import CrmLead, { consentLabel } from "./crm-lead";
import LeadImportForm from "./lead-import-form";
import LeadIntentForm from "./lead-intent-form";
import SalesAreaForm from "./sales-area-form";
import SpkTargetForm from "./spk-target-form";

const sections = [
  ["overview", "Ringkasan"], ["leads", "Prospek"], ["pipeline", "Pipeline"],
  ["tasks", "Follow-up"], ["business", "Cari bisnis"], ["imports", "Impor"], ["settings", "Pengaturan"],
] as const;
type Section = (typeof sections)[number][0];
type OpenLead = (id: string) => void;
const bandLabels = { high: "Tinggi", medium: "Sedang", low: "Rendah", unknown: "Belum diketahui" };

function Overview({ data, openSection }: { data: CrmData; openSection: (section: Section) => void }) {
  const defaultMonth = data.today.slice(0, 7);
  const [chosenMonth, chooseMonth] = useState("");
  const month = chosenMonth || defaultMonth;
  const metrics = monthlyMetrics(data, month);
  const target = month === defaultMonth ? data.target : null;
  const monthLabel = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));
  const due = data.tasks.filter((task) => task.status === "open" && task.date && task.date <= data.today).length;
  const stageCounter = new Map<string, number>();
  for (const lead of data.leads) stageCounter.set(lead.stage, (stageCounter.get(lead.stage) ?? 0) + 1);
  const activeStages = stages.filter((stage) => stageCounter.has(stage));
  const maxStage = Math.max(1, ...stageCounter.values());

  return <>
    <div className="section-heading report-header">
      <div><h1>Ringkasan penjualan</h1><p className="muted">{monthLabel} · WIB</p></div>
      <label>Bulan laporan<input type="month" value={month} onChange={(event) => chooseMonth(event.target.value)} max={defaultMonth} /></label>
    </div>
    <section className="summary-grid" aria-label="KPI penjualan">
      <div className="primary-metric">
        <p>SPK ditandatangani</p><strong>{metrics.signed}{target !== null && <span> / {target}</span>}</strong>
        {target !== null && <progress aria-label="Pencapaian target SPK" max={target} value={Math.min(metrics.signed, target)} />}
        <small>{metrics.canceled} dibatalkan bulan ini</small>
      </div>
      <dl className="supporting-metrics">
        <div><dt>Kredit disetujui</dt><dd>{metrics.approved}</dd><small>{metrics.rate === null ? "Belum ada keputusan leasing" : `Approval rate ${metrics.rate}%`}</small></div>
        <div><dt>Unit diserahkan</dt><dd>{metrics.delivered}</dd><small>{metrics.pending} SPK bulan ini menunggu leasing</small></div>
        <div><dt>Follow-up jatuh tempo</dt><dd>{due}</dd><button className="text-button" onClick={() => openSection("tasks")}>Lihat follow-up</button></div>
      </dl>
    </section>
    <div className="report-grid">
      <section className="surface">
        <div className="section-heading"><h2>Distribusi pipeline</h2><strong>{data.leads.length} lead</strong></div>
        {activeStages.length === 0 ? <p className="muted">Belum ada lead. Impor batch untuk mulai.</p> : <ul className="stage-bars">{activeStages.map((stage) => <li key={stage}>
          <span>{stage}</span><span className="bar-track" aria-hidden="true"><span style={{ width: `${100 * (stageCounter.get(stage) ?? 0) / maxStage}%` }} /></span><strong>{stageCounter.get(stage)}</strong>
        </li>)}</ul>}
      </section>
      <section className="surface">
        <h2>Hasil per sumber</h2>
        {metrics.bySource.length === 0 ? <p className="muted">Belum ada SPK, approval, atau delivery pada bulan ini.</p> : <ul className="activity-list">
          {metrics.bySource.map((source) => <li key={source.id}><strong>{source.label}</strong><span>{source.signed} SPK · {source.approved} approval · {source.delivered} delivery</span></li>)}
        </ul>}
      </section>
    </div>
  </>;
}

function LeadRow({ lead, openLead, selected }: { lead: Lead; openLead: OpenLead; selected?: boolean }) {
  return <button type="button" className="lead-row" aria-pressed={selected} onClick={() => openLead(lead.id)}>
    <span><strong>{lead.name || lead.id}</strong><small>{[lead.area, lead.model, consentLabel[lead.consent]].filter(Boolean).join(" · ")}</small></span>
    <span><span className="stage-label">{lead.stage}</span>{lead.score !== null && <small>{lead.score}/100</small>}</span>
  </button>;
}

function Prospects({ data, selected, openLead, detail }: { data: CrmData; selected: string; openLead: OpenLead; detail: ReactNode }) {
  const [filters, setFilters] = useState({ query: "", area: "", model: "", consent: "", intent: "", minimum: "" });
  const normalized = (value: string) => value.trim().toLowerCase();
  const setFilter = (name: keyof typeof filters, value: string) => setFilters((current) => ({ ...current, [name]: value }));
  const filtered = data.leads.filter((lead) =>
    normalized(`${lead.name} ${lead.id}`).includes(normalized(filters.query)) &&
    normalized(lead.area).includes(normalized(filters.area)) && normalized(lead.model).includes(normalized(filters.model)) &&
    (!filters.consent || lead.consent === filters.consent) && (!filters.intent || lead.intent === filters.intent) &&
    (!filters.minimum || (lead.score !== null && lead.score >= Number(filters.minimum))),
  );
  return <>
    <div className="section-heading"><h1>Prospek</h1><span className="muted">{filtered.length} dari {data.leads.length} lead</span></div>
    <div className="lead-layout">
      <section className="surface" aria-label="Daftar prospek">
        <label>Cari nama atau Lead ID<input type="search" value={filters.query} onChange={(event) => setFilter("query", event.target.value)} /></label>
        <details className="filters"><summary>Filter prospek</summary><div className="filter-grid">
          <label>Area<input value={filters.area} onChange={(event) => setFilter("area", event.target.value)} /></label>
          <label>Produk<input value={filters.model} onChange={(event) => setFilter("model", event.target.value)} /></label>
          <label>Izin kontak<select value={filters.consent} onChange={(event) => setFilter("consent", event.target.value)}><option value="">Semua</option>{Object.entries(consentLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>Intent<select value={filters.intent} onChange={(event) => setFilter("intent", event.target.value)}><option value="">Semua</option>{Object.entries(bandLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>Skor minimum<input type="number" min="0" max="100" value={filters.minimum} onChange={(event) => setFilter("minimum", event.target.value)} /></label>
        </div></details>
        {filtered.length === 0 ? <p className="muted">{data.leads.length ? "Tidak ada lead yang cocok dengan filter." : "Belum ada prospek. Impor batch untuk mulai."}</p> : <ul className="lead-list">
          {filtered.slice().reverse().map((lead) => <li key={lead.id}><LeadRow lead={lead} openLead={openLead} selected={lead.id === selected} /></li>)}
        </ul>}
      </section>
      <div className="surface lead-pane">{detail ?? <p className="muted">Pilih lead untuk melihat tahap dan aktivitasnya.</p>}</div>
    </div>
  </>;
}

function Pipeline({ data, openLead }: { data: CrmData; openLead: OpenLead }) {
  const grouped = new Map<string, Lead[]>();
  for (const lead of data.leads) {
    const existing = grouped.get(lead.stage) ?? [];
    existing.push(lead);
    grouped.set(lead.stage, existing);
  }
  return <><h1>Pipeline</h1>{grouped.size === 0 ? <p className="surface muted">Belum ada lead di pipeline.</p> : <div className="pipeline-board">
    {stages.filter((stage) => grouped.has(stage)).map((stage) => <section className="surface" key={stage}>
      <div className="section-heading"><h2>{stage}</h2><span>{grouped.get(stage)?.length}</span></div>
      <ul className="lead-list">{grouped.get(stage)?.map((lead) => <li key={lead.id}><LeadRow lead={lead} openLead={openLead} /></li>)}</ul>
    </section>)}
  </div>}</>;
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
        {leads.has(task.leadId) && <button className="text-button" onClick={() => openLead(task.leadId)}>{leads.get(task.leadId)?.name || task.leadId}</button>}
      </li>)}</ul>}
    </section>)}
  </div></>;
}

export default function CrmWorkspace({ email, signOutControl }: { email: string; signOutControl: ReactNode }) {
  const [section, setSection] = useState<Section>("overview");
  const [data, setData] = useState<CrmData | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const detailPanel = useRef<HTMLDivElement>(null);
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
  useEffect(() => { void refresh(); return () => loading.current?.abort(); }, [refresh]);
  useEffect(() => { if (section === "leads" && selected) detailPanel.current?.focus(); }, [section, selected]);

  function openLead(id: string) { setMessage(""); setSelected(id); setSection("leads"); }
  const lead = data?.leads.find((item) => item.id === selected);

  async function mutate(action: string, fields: Record<string, unknown>) {
    if (!lead || pending.current) return false;
    const command = { leadId: lead.id, action, ...fields };
    const fingerprint = JSON.stringify(command);
    const requestId = retry.current?.data === fingerprint ? retry.current.id : crypto.randomUUID();
    retry.current = { data: fingerprint, id: requestId };
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/crm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...command, requestId }) });
      const payload = await response.json();
      if (!response.ok) {
        if (response.status < 500) retry.current = null;
        setMessage(payload.error ?? "Perubahan belum tersimpan.");
        return false;
      }
      retry.current = null;
      setMessage(await refresh() ? "Perubahan tersimpan." : "Perubahan tersimpan. Muat ulang untuk melihat data terbaru.");
      return true;
    } catch {
      setMessage("Perubahan belum terkonfirmasi. Coba simpan ulang dengan isian yang sama.");
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <div className="workspace">
    <aside className="sidebar">
      <div className="brand">Sales OS</div>
      <nav aria-label="Navigasi Sales OS">{sections.map(([id, label]) => <button type="button" key={id} aria-current={section === id ? "page" : undefined} onClick={() => setSection(id)}>{label}</button>)}</nav>
      <div className="account"><span>{email}</span>{signOutControl}</div>
    </aside>
    <main className="workspace-content">
      {error && <div className="notice" role="alert">{error} <button type="button" className="text-button" onClick={() => { void refresh(); }}>Muat ulang</button></div>}
      {!data && !error && <p role="status">Memuat CRM…</p>}
      {data && section === "overview" && <Overview data={data} openSection={setSection} />}
      {data && section === "leads" && <Prospects data={data} selected={selected} openLead={openLead} detail={lead ? <div ref={detailPanel} tabIndex={-1}><CrmLead key={lead.id} {...{ lead, data, busy, mutate, message }} /></div> : null} />}
      {data && section === "pipeline" && <Pipeline data={data} openLead={openLead} />}
      {data && section === "tasks" && <DailyAction data={data} openLead={openLead} />}
      <div hidden={section !== "business"}><BusinessProspectsForm active={section === "business"} /></div>
      {section === "imports" && <><h1>Data Center</h1><div className="report-grid"><section className="surface"><LeadImportForm onImported={() => { void refresh(); }} /></section>
        <section className="surface"><h2>Impor terakhir</h2>{!data?.imports.length ? <p className="muted">Belum ada batch inbound yang tercatat.</p> : data.imports.map((batch) => <details key={batch.id}>
          <summary>{batch.date} · {batch.accepted} diterima · {batch.duplicate} duplikat · {batch.invalid} invalid</summary>
          <p className="lead-id">{batch.id}</p>{batch.issues.length > 0 && <ul className="activity-list">{batch.issues.map((row) => <li key={row.row}>Baris {row.row} · {row.issue || row.status}</li>)}</ul>}
        </details>)}</section></div><div className="surface simulation"><details><summary>Uji intent tanpa lead</summary><LeadIntentForm /></details></div></>}
      {section === "settings" && <><h1>Pengaturan</h1><div className="report-grid"><section className="surface"><SpkTargetForm onSaved={() => { void refresh(); }} /></section>
        <div className="surface"><SalesAreaForm onSaved={() => { void refresh(); }} /></div></div></>}
    </main>
  </div>;
}
