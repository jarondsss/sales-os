"use client";

import { useEffect, useState } from "react";
import type { SavedBusinessProspects } from "../lib/business-prospect-db";
import { SelectField, SelectOption } from "./ui/select-field";

const flyerFolder = "https://drive.google.com/drive/folders/1Zt2gUJ-fgyJlEXvgEZ8tC9LNHh8x1acq";
const whatsappWeb = "https://web.whatsapp.com";
const isMobile = (phone: string) => /^\+628[1-9]\d{7,10}$/.test(phone);

export default function WhatsAppOutreach({ initialId, openBusiness }: { initialId: string; openBusiness: () => void }) {
  const [prospects, setProspects] = useState<SavedBusinessProspects["prospects"] | null>(null);
  const [selectedId, setSelectedId] = useState(initialId);
  const [message, setMessage] = useState("");
  const [flyer, setFlyer] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [draftStatus, setDraftStatus] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/business-prospects?view=saved", { signal: controller.signal });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) { setError(data.error ?? "Prospek belum bisa dimuat."); return; }
        const saved: SavedBusinessProspects = data;
        const available = saved.prospects.filter((prospect) => isMobile(prospect.phone ?? ""));
        setProspects(available);
        setSelectedId((current) => available.some((prospect) => prospect.id === current) ? current : available.length === 1 ? available[0].id : "");
      } catch {
        if (!controller.signal.aborted) setError("Prospek belum bisa dimuat.");
      }
    }
    void load();
    return () => controller.abort();
  }, [retry]);

  const selected = prospects?.find((prospect) => prospect.id === selectedId);
  const search = query.trim().toLowerCase();
  const visible = prospects?.filter((prospect) => prospect.id === selectedId || [prospect.name, prospect.area, prospect.phone].some((value) => value?.toLowerCase().includes(search))) ?? [];
  const flyerUrl = URL.parse(flyer.trim());
  const usableFlyer = flyerUrl?.protocol === "https:" && !flyerUrl.username && !flyerUrl.password ? flyerUrl.href : "";
  const draft = message.trim() && [message.trim(), usableFlyer].filter(Boolean).join("\n\n");
  const chat = selected && draft && (!flyer.trim() || usableFlyer) ? `${whatsappWeb}/send?${new URLSearchParams({ phone: selected.phone.slice(1), text: draft })}` : "";

  async function generateDraft() {
    if (!selected || generating) return;
    setGenerating(true);
    setDraftStatus("AI lagi menyiapkan draft…");
    try {
      const response = await fetch("/api/whatsapp-draft", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: selected.id }),
      });
      const data = await response.json();
      if (!response.ok) { setDraftStatus(data.error ?? "Draft belum bisa dibuat."); return; }
      setMessage(data.draft);
      setDraftStatus("Draft AI siap dicek dan diedit.");
    } catch {
      setDraftStatus("Draft belum bisa dibuat. Coba lagi atau tulis pesan manual.");
    } finally {
      setGenerating(false);
    }
  }

  return <>
    <div className="section-heading">
      <div><h1>WhatsApp</h1><p className="muted">Di Chrome desktop, klik kanan link login atau chat lalu pilih <strong>Open link in split view</strong> untuk buka berdampingan.</p></div>
      <a href={`${whatsappWeb}/`} referrerPolicy="no-referrer">Login WhatsApp Web</a>
      <a href={flyerFolder} target="_blank" rel="noopener noreferrer">Buka folder flyer</a>
    </div>
    <div className="report-grid">
      <section className="surface" aria-labelledby="wa-recipient">
        <h2 id="wa-recipient">Pilih prospek</h2>
        {error ? <p className="notice" role="alert">{error} <button type="button" className="text-button" onClick={() => { setError(""); setRetry((value) => value + 1); }}>Coba lagi</button></p>
          : !prospects ? <p role="status">Memuat prospek tersimpan…</p>
          : prospects.length === 0 ? <p>Belum ada prospek tersimpan dengan nomor HP.</p>
          : <>
            <label className="crm-field">Cari nama, area, atau nomor<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
            <SelectField label="Penerima" placeholder={visible.length ? "Pilih penerima" : "Tidak ada yang cocok"} value={selected ? selectedId : ""} disabled={generating || !visible.length} onValueChange={(value) => { setSelectedId(value === "none" ? "" : value); setMessage(""); setDraftStatus(""); }}>
              {selected && <SelectOption value="none">Kosongkan penerima</SelectOption>}
              {visible.map((prospect) => <SelectOption key={prospect.id} value={prospect.id}>{[prospect.name, prospect.area].filter(Boolean).join(" · ")}</SelectOption>)}
            </SelectField>
            {selected && <p className="muted">Nomor di listing {selected.phone}</p>}
          </>}
      </section>
      <section className="surface" aria-labelledby="wa-draft">
        <h2 id="wa-draft">Draft pesan</h2>
        <div className="crm-field">
          {prospects?.length === 0 ? <div>
            <p>Simpan hasil pencarian dulu supaya AI punya prospek untuk menyusun pesan.</p>
            <button type="button" className="button" onClick={openBusiness}>Buka Cari bisnis</button>
          </div> : <div>
            <button type="button" className="text-button" aria-describedby={!selected && prospects?.length ? "wa-pick-first" : undefined} disabled={!selected || generating} onClick={() => { void generateDraft(); }}>{message.trim() ? "Buat ulang draft dengan AI" : "Buat draft dengan AI"}</button>
            {!selected && !!prospects?.length && <p className="muted" id="wa-pick-first">Pilih penerima untuk mengaktifkan draft AI.</p>}
          </div>}
          {draftStatus && <p role="status">{draftStatus}</p>}
          <div className="crm-field"><label htmlFor="wa-message">Pesan</label><textarea id="wa-message" rows={6} maxLength={2000} value={message} readOnly={generating} onChange={(event) => setMessage(event.target.value)} /></div>
          <label className="crm-field">Link flyer (opsional)<input type="url" maxLength={1000} value={flyer} onChange={(event) => setFlyer(event.target.value)} aria-invalid={!!flyer.trim() && !usableFlyer} /></label>
          {flyer.trim() && !usableFlyer && <p role="status">Pakai link flyer yang diawali `https://`.</p>}
        </div>
        <p className="muted">WhatsApp Web terbuka di tab ini. Pakai tombol kembali untuk balik ke Sales OS.</p>
        {chat && !generating ? <a className="button button-link" href={chat} referrerPolicy="no-referrer">Buka WhatsApp Web</a> : <button className="button" type="button" disabled>Buka WhatsApp Web</button>}
      </section>
    </div>
  </>;
}
