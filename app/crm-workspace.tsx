"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { IconBrandWhatsapp, IconCalendarEvent, IconChevronLeft, IconDashboard, IconFileUpload, IconInnerShadowTop, IconListDetails, IconSearch, IconSettings, IconUsers } from "@tabler/icons-react";
import { motion, useAnimate, useReducedMotion } from "motion/react";
import { stages, type CrmData, type Lead } from "../lib/crm-model";
import BusinessProspectsForm from "./business-prospects-form";
import { LoadingOverlay } from "./loading";
import CrmLead, { consentLabel } from "./crm-lead";
import LeadImportForm from "./lead-import-form";
import LeadIntentForm from "./lead-intent-form";
import SalesAreaForm from "./sales-area-form";
import SpkTargetForm from "./spk-target-form";
import WhatsAppOutreach from "./whatsapp-outreach";
import SalesOverview from "./sales-overview";
import { Badge, Button } from "./ui/dashboard";
import { SelectField, SelectOption } from "./ui/select-field";

const sections = [
  ["overview", "Ringkasan", IconDashboard], ["leads", "Prospek", IconUsers], ["pipeline", "Pipeline", IconListDetails],
  ["tasks", "Follow-up", IconCalendarEvent], ["business", "Cari bisnis", IconSearch], ["whatsapp", "WhatsApp", IconBrandWhatsapp],
  ["imports", "Impor", IconFileUpload], ["settings", "Pengaturan", IconSettings],
] as const;
type Section = (typeof sections)[number][0];
type OpenLead = (id: string) => void;
const bandLabels = { high: "Tinggi", medium: "Sedang", low: "Rendah", unknown: "Belum diketahui" };

function LeadRow({ lead, openLead, selected }: { lead: Lead; openLead: OpenLead; selected?: boolean }) {
  return <button type="button" className="lead-row" aria-pressed={selected} onClick={() => openLead(lead.id)}>
    <span><strong>{lead.name || lead.id}</strong><small>{[lead.area, lead.model, consentLabel[lead.consent]].filter(Boolean).join(" · ")}</small></span>
    <span><Badge className="stage-label">{lead.stage}</Badge>{lead.score !== null && <small>{lead.score}/100</small>}</span>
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
          <SelectField label="Izin kontak" value={filters.consent || "all"} onValueChange={(value) => setFilter("consent", value === "all" ? "" : value)}><SelectOption value="all">Semua</SelectOption>{Object.entries(consentLabel).map(([value, label]) => <SelectOption key={value} value={value}>{label}</SelectOption>)}</SelectField>
          <SelectField label="Intent" value={filters.intent || "all"} onValueChange={(value) => setFilter("intent", value === "all" ? "" : value)}><SelectOption value="all">Semua</SelectOption>{Object.entries(bandLabels).map(([value, label]) => <SelectOption key={value} value={value}>{label}</SelectOption>)}</SelectField>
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
  const [content, animate] = useAnimate<HTMLElement>();
  const reduceMotion = useReducedMotion();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuLineTransition = {
    duration: reduceMotion ? 0 : .28,
    delay: !reduceMotion && mobileMenuOpen ? .12 : 0,
    ease: "easeInOut" as const,
  };
  const [whatsAppProspect, setWhatsAppProspect] = useState("");
  const [data, setData] = useState<CrmData | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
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
  useEffect(() => { void refresh(); return () => loading.current?.abort(); }, [refresh]);
  useEffect(() => { if (section === "leads" && selected) detailPanel.current?.focus(); }, [section, selected]);
  useEffect(() => {
    if (reduceMotion || !content.current) return;
    const animation = animate(content.current, { opacity: [.86, 1], y: [4, 0] }, { duration: .17, ease: "easeOut" });
    return () => animation.cancel();
  }, [section, reduceMotion, animate, content]);

  function openLead(id: string) { setMessage(""); setSelected(id); setSection("leads"); }
  function closeMobileMenu() {
    if (!mobileMenuOpen) return;
    setMobileMenuOpen(false);
    mobileMenuButton.current?.focus();
  }

  function selectSection(id: Section) {
    setSection(id);
    closeMobileMenu();
  }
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
      {data && section === "leads" && <Prospects data={data} selected={selected} openLead={openLead} detail={lead ? <div ref={detailPanel} tabIndex={-1}><CrmLead key={lead.id} {...{ lead, data, busy, mutate, message }} /></div> : null} />}
      {data && section === "pipeline" && <Pipeline data={data} openLead={openLead} />}
      {data && section === "tasks" && <DailyAction data={data} openLead={openLead} />}
      <div hidden={section !== "business"}><BusinessProspectsForm active={section === "business"} onDraft={(id) => { setWhatsAppProspect(id); setSection("whatsapp"); }} /></div>
      {section === "whatsapp" && <WhatsAppOutreach initialId={whatsAppProspect} openBusiness={() => setSection("business")} />}
      {section === "imports" && <><h1>Data Center</h1><div className="report-grid"><section className="surface"><LeadImportForm onImported={() => { void refresh(); }} /></section>
        <section className="surface"><h2>Impor terakhir</h2>{!data?.imports.length ? <p className="muted">Belum ada batch inbound yang tercatat.</p> : data.imports.map((batch) => <details key={batch.id}>
          <summary>{batch.date} · {batch.accepted} diterima · {batch.duplicate} duplikat · {batch.invalid} invalid</summary>
          <p className="lead-id">{batch.id}</p>{batch.issues.length > 0 && <ul className="activity-list">{batch.issues.map((row) => <li key={row.row}>Baris {row.row} · {row.issue || row.status}</li>)}</ul>}
        </details>)}</section></div><div className="surface simulation"><details><summary>Uji intent tanpa lead</summary><LeadIntentForm /></details></div></>}
      {section === "settings" && <><h1>Pengaturan</h1><div className="report-grid"><section className="surface"><SpkTargetForm onSaved={() => { void refresh(); }} /></section>
        <div className="surface"><SalesAreaForm onSaved={() => { void refresh(); }} /></div></div></>}
    </main>
    </div>
  </div>{!data && !error && <LoadingOverlay />}</>;
}
