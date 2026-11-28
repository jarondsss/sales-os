"use client";

import { IconCheck, IconChevronDown, IconCopy, IconExternalLink, IconFolder, IconInnerShadowTop, IconPencil } from "@tabler/icons-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { SavedBusinessProspects } from "../lib/business-prospect-db";
import { FollowUpButton } from "./saved-business-prospects";
import type { ChangeNotice } from "./loading";

const flyerFolder = "https://drive.google.com/drive/folders/1Zt2gUJ-fgyJlEXvgEZ8tC9LNHh8x1acq";
const whatsappWeb = "https://web.whatsapp.com";
const isMobile = (phone: string) => /^\+628[1-9]\d{7,10}$/.test(phone);

export default function WhatsAppOutreach({ followedUpIds, onFollowUp, onChangeNotice, openBusiness }: { followedUpIds: ReadonlySet<string>; onFollowUp: (id: string) => void; onChangeNotice: (notice: ChangeNotice) => void; openBusiness: () => void }) {
  const [savedProspects, setSavedProspects] = useState<SavedBusinessProspects["prospects"] | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [message, setMessage] = useState("");
  const [flyer, setFlyer] = useState("");
  const [query, setQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [draftStatus, setDraftStatus] = useState("");
  const [promoActive, setPromoActive] = useState(false);
  const [promoText, setPromoText] = useState("");
  const [copied, setCopied] = useState(false);
  const pickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/business-prospects?view=saved", { signal: controller.signal });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) { setError(data.error ?? "Prospek belum bisa dimuat."); return; }
        const saved: SavedBusinessProspects = data;
        const available = saved.prospects.filter((prospect) => !prospect.followedUp && isMobile(prospect.phone ?? ""));
        setSavedProspects(available);
        setSelectedId((current) => available.some((prospect) => prospect.id === current) ? current : available.length === 1 ? available[0].id : "");
      } catch {
        if (!controller.signal.aborted) setError("Prospek belum bisa dimuat.");
      }
    }
    void load();
    return () => controller.abort();
  }, [retry]);

  const prospects = savedProspects?.filter((prospect) => !followedUpIds.has(prospect.id));
  const selected = prospects?.find((prospect) => prospect.id === selectedId);
  const search = query.trim().toLowerCase();
  const visible = prospects?.filter((prospect) => [prospect.name, prospect.area, prospect.phone].some((value) => value?.toLowerCase().includes(search))
    || (search.startsWith("08") && `0${prospect.phone.slice(3)}`.includes(search))) ?? [];
  const activeOption = pickerOpen && visible[activeIndex] ? `wa-option-${activeIndex}` : undefined;
  const flyerUrl = URL.parse(flyer.trim());
  const usableFlyer = flyerUrl?.protocol === "https:" && !flyerUrl.username && !flyerUrl.password ? flyerUrl.href : "";
  const draft = message.trim() && [message.trim(), usableFlyer].filter(Boolean).join("\n\n");

  useEffect(() => {
    if (activeOption) document.getElementById(activeOption)?.scrollIntoView({ block: "nearest" });
  }, [activeOption]);

  function closePicker() {
    setPickerOpen(false);
    setQuery("");
    setActiveIndex(-1);
  }

  function pickRecipient(id: string) {
    closePicker();
    if (id === selectedId) return;
    setSelectedId(id);
    setMessage("");
    setDraftStatus("");
  }

  function handlePickerKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!visible.length) return;
      setPickerOpen(true);
      setActiveIndex(event.key === "ArrowDown"
        ? Math.min(activeIndex + 1, visible.length - 1)
        : activeIndex < 0 ? visible.length - 1 : Math.max(activeIndex - 1, 0));
    } else if (pickerOpen && event.key === "Enter" && visible[activeIndex]) {
      event.preventDefault();
      pickRecipient(visible[activeIndex].id);
    } else if (pickerOpen && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closePicker();
    }
  }

  async function generateDraft() {
    if (!selected || generating) return;
    setGenerating(true);
    setDraftStatus("AI sedang menyusun draf…");
    try {
      const response = await fetch("/api/whatsapp-draft", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected.id, ...(promoActive && promoText.trim() ? { promo: promoText.trim() } : {}) }),
      });
      const data = await response.json();
      if (!response.ok) { setDraftStatus(data.error ?? "Draf belum bisa dibuat."); return; }
      setMessage(data.draft);
      setDraftStatus("Draf AI siap dicek dan diedit.");
    } catch {
      setDraftStatus("Draf belum bisa dibuat. Coba lagi atau tulis pesan manual.");
    } finally {
      setGenerating(false);
    }
  }

  return <>
    <div className="section-heading wa-header">
      <div>
        <h1>WhatsApp</h1>
        <p className="muted">Di Chrome desktop, klik kanan link login atau chat lalu pilih <strong>Open link in split view</strong> untuk buka berdampingan.</p>
      </div>
      <div className="wa-header-actions">
        <a className="wa-action-link" data-slot="button" data-variant="outline" href={`${whatsappWeb}/`} referrerPolicy="no-referrer">
          <IconExternalLink size={16} aria-hidden="true" />
          <span>Login WhatsApp Web</span>
        </a>
        <a className="wa-action-link" data-slot="button" data-variant="outline" href={flyerFolder} target="_blank" rel="noopener noreferrer">
          <IconFolder size={16} aria-hidden="true" />
          <span>Buka folder flyer</span>
        </a>
      </div>
    </div>
    <section className="surface wa-composer" aria-label="Pesan WhatsApp">
      <div className="crm-field">
        {prospects?.length ? <label htmlFor="wa-recipient">Penerima</label> : <h2>Penerima</h2>}
        {error ? <p className="notice" role="alert">{error} <button type="button" className="text-button" onClick={() => { setError(""); setRetry((value) => value + 1); }}>Coba lagi</button></p>
          : !prospects ? <p className="muted" role="status">Memuat prospek tersimpan…</p>
          : prospects.length === 0 ? <div className="wa-empty">
            <p className="muted">Tidak ada prospek dengan nomor HP yang menunggu follow-up.</p>
            <button type="button" className="button" onClick={openBusiness}>Buka Cari bisnis</button>
          </div>
          : <>
            <div className="wa-picker">
              <input
                id="wa-recipient"
                ref={pickerRef}
                type="text"
                role="combobox"
                autoComplete="off"
                aria-autocomplete="list"
                aria-expanded={pickerOpen}
                aria-controls={pickerOpen ? "wa-recipients" : undefined}
                aria-activedescendant={activeOption}
                aria-describedby={selected ? "wa-recipient-phone" : undefined}
                placeholder="Cari nama, area, atau nomor HP"
                value={pickerOpen ? query : selected?.name ?? ""}
                disabled={generating}
                onFocus={() => setPickerOpen(true)}
                onClick={() => setPickerOpen(true)}
                onBlur={closePicker}
                onChange={(event) => { setPickerOpen(true); setQuery(event.target.value); setActiveIndex(-1); }}
                onKeyDown={handlePickerKey}
              />
              <IconChevronDown size={16} aria-hidden="true" />
              {pickerOpen && <div className="wa-picker-popup">
                <ul id="wa-recipients" role="listbox" aria-label="Prospek tersimpan">
                  {visible.map((prospect, index) => (
                    <li
                      key={prospect.id}
                      id={`wa-option-${index}`}
                      role="option"
                      aria-selected={prospect.id === selectedId}
                      data-active={index === activeIndex}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => pickRecipient(prospect.id)}
                    >
                      <div>
                        <strong className="select-item-tone" data-tone="granted"><span className="status-dot" aria-hidden="true" />{prospect.name}</strong>
                        <small className="muted">{[prospect.area, prospect.phone].filter(Boolean).join(" · ")}</small>
                      </div>
                      {prospect.id === selectedId && <IconCheck size={15} aria-hidden="true" />}
                    </li>
                  ))}
                </ul>
                {visible.length === 0 && <p className="muted" role="status">Tidak ada prospek yang cocok.</p>}
              </div>}
            </div>
            {selected && <div className="wa-selected-meta">
              <small className="muted" id="wa-recipient-phone">{[selected.area, selected.phone].filter(Boolean).join(" · ")}</small>
              <button type="button" className="text-button" disabled={generating} onClick={() => { pickRecipient(""); pickerRef.current?.focus(); }}>Kosongkan penerima</button>
            </div>}
          </>}
      </div>
      {prospects?.length !== 0 && <>
        <div className="crm-field">
          <div className="wa-editor-head">
            <label htmlFor="wa-message">Pesan</label>
            <button
              type="button"
              data-slot="button"
              data-variant="outline"
              aria-describedby={!selected && prospects?.length ? "wa-pick-first" : undefined}
              disabled={!selected || generating}
              onClick={() => { void generateDraft(); }}
            >
              <IconPencil size={16} aria-hidden="true" />
              <span>{message.trim() ? "Buat ulang draf dengan AI" : "Buat draf dengan AI"}</span>
            </button>
          </div>
          <div className="wa-promo-toggle">
            <label className="wa-promo-label">
              <input type="checkbox" checked={promoActive} disabled={generating} onChange={(event) => setPromoActive(event.target.checked)} />
              <span>Promo bulanan</span>
            </label>
            {promoActive && <textarea className="wa-promo-input" rows={2} maxLength={300} placeholder="Contoh: DP mulai 15jt untuk Gran Max bulan Desember" value={promoText} readOnly={generating} onChange={(event) => setPromoText(event.target.value)} />}
          </div>
          <textarea id="wa-message" rows={7} maxLength={2000} placeholder="Tulis pesan outreach…" value={message} readOnly={generating} onChange={(event) => setMessage(event.target.value)} />
          {!selected && !!prospects?.length && <p className="muted wa-hint" id="wa-pick-first">Pilih penerima untuk membuat draf AI.</p>}
          {draftStatus && <p className={`wa-hint${generating ? " wa-generating" : ""}`} role="status">
            {generating && <IconInnerShadowTop size={24} aria-hidden="true" />}
            {draftStatus}
          </p>}
        </div>
        <label className="crm-field">
          Link flyer (opsional)
          <input type="url" maxLength={1000} placeholder="https://drive.google.com/..." value={flyer} onChange={(event) => setFlyer(event.target.value)} aria-invalid={!!flyer.trim() && !usableFlyer} />
        </label>
        {flyer.trim() && !usableFlyer && <p className="select-error" role="status">Pakai link flyer yang diawali https://.</p>}
        <div className="wa-card-foot">
          <button className="button wa-send-cta" type="button" disabled={!draft || generating} onClick={() => { if (!draft) return; void navigator.clipboard.writeText(draft).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }); }}>
            {copied ? <IconCheck size={16} aria-hidden="true" /> : <IconCopy size={16} aria-hidden="true" />}
            <span>{copied ? "Tersalin" : "Salin pesan"}</span>
          </button>
          {selected && <FollowUpButton key={selected.id} prospect={selected} disabled={generating} onNotice={onChangeNotice} onDone={() => {
            onFollowUp(selected.id);
            setSelectedId((current) => current === selected.id ? "" : current);
          }} />}
        </div>
      </>}
    </section>
  </>;
}
