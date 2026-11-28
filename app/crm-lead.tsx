"use client";

import { Fragment, useState, type FormEvent, type ReactNode } from "react";
import { canFollowUp, channels, nextStages, type CrmData, type Lead } from "../lib/crm-model";
import LeadIntentForm from "./lead-intent-form";
import { SelectField, SelectOption } from "./ui/select-field";
import { ConfirmCancel, ConfirmDialog } from "./ui/alert-dialog";
import { Button } from "./ui/dashboard";

export const consentLabel = { unknown: "Belum diketahui", granted: "Diizinkan", declined: "Ditolak", opt_out: "Opt-out" };
const channelLabel = { whatsapp: "WhatsApp", phone: "Telepon", email: "Email", in_person: "Tatap muka" };
const taskLabel: Record<string, string> = { open: "Terbuka", done: "Selesai", canceled: "Dibatalkan" };
const leasingLabel: Record<string, string> = { pending: "Menunggu leasing", approved: "Kredit disetujui", rejected: "Kredit ditolak", not_required: "Tunai" };
const evidenceOptions = ["Chat WhatsApp", "Catatan telepon", "Balasan email", "Catatan tatap muka"];

export type Mutation = (action: string, fields: Record<string, unknown>) => Promise<boolean>;

function ActionForm({ action, label, busy, mutate, children, fields, reset = false }: {
  action: string; label: string; busy: boolean; mutate: Mutation; children?: ReactNode; fields?: Record<string, string>; reset?: boolean;
}) {
  const [resetCount, setResetCount] = useState(0);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (values.channel === "none") values.channel = "";
    const saved = await mutate(action, { ...fields, ...values });
    if (saved && reset) setResetCount((count) => count + 1);
  }

  return <form className="crm-form" onSubmit={submit}>
    <Fragment key={resetCount}>{children}</Fragment>
    <button className="button" type="submit" disabled={busy}>{label}</button>
  </form>;
}

function ChannelField({ value }: { value: string }) {
  return <SelectField label="Kanal" name="channel" defaultValue={channels.some((channel) => channel === value) ? value : "none"}>
    <SelectOption value="none" tone="">Pilih kanal</SelectOption>
    {channels.map((channel) => <SelectOption key={channel} value={channel} tone="granted">{channelLabel[channel]}</SelectOption>)}
  </SelectField>;
}

function EvidenceField({ value }: { value: string }) {
  const [selection, setSelection] = useState(value ? (evidenceOptions.includes(value) ? value : "custom") : "none");
  const [customText, setCustomText] = useState(selection === "custom" ? value : "");

  return <>
    <SelectField label="Bukti izin" value={selection} onValueChange={setSelection}>
      <SelectOption value="none">Belum diisi</SelectOption>
      {evidenceOptions.map((option) => <SelectOption key={option} value={option}>{option}</SelectOption>)}
      <SelectOption value="custom">Isi sendiri</SelectOption>
    </SelectField>
    {selection === "custom" ? <label>
      Catatan bukti izin
      <input name="evidence" maxLength={500} value={customText} onChange={(event) => setCustomText(event.target.value)} />
    </label> : <input type="hidden" name="evidence" value={selection === "none" ? "" : selection} />}
  </>;
}

function DateField({ label, today, min, future = false }: { label: string; today: string; min?: string; future?: boolean }) {
  return <label>{label}<input name="date" type="date" defaultValue={today} min={min} max={future ? undefined : today} required /></label>;
}

function CancelSpk({ leadName, today, min, mutate, busy }: { leadName: string; today: string; min: string; mutate: Mutation; busy: boolean }) {
  const [open, setOpen] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (await mutate("cancel_spk", values)) setOpen(false);
  }

  return <ConfirmDialog open={open} onOpenChange={(value) => { if (!busy) setOpen(value); }} trigger="Batalkan SPK" title="Batalkan SPK?" description={`SPK aktif untuk ${leadName} akan dicatat sebagai dibatalkan.`} busy={busy}>
    <form className="alert-dialog-form" onSubmit={submit}>
      <DateField label="Tanggal pembatalan" today={today} min={min} />
      <label>Alasan batal<input name="reason" required maxLength={240} /></label>
      <div className="alert-dialog-actions">
        <ConfirmCancel disabled={busy} />
        <Button type="submit" className="danger-action" disabled={busy}>{busy ? "Menyimpan…" : "Ya, batalkan SPK"}</Button>
      </div>
    </form>
  </ConfirmDialog>;
}

export default function CrmLead({ lead, data, busy, mutate }: { lead: Lead; data: CrmData; busy: boolean; mutate: Mutation }) {
  const orders = data.orders.filter((order) => order.leadId === lead.id);
  const activeOrders = orders.filter((order) => order.status !== "canceled" && !order.canceled);
  const order = activeOrders.length === 1 ? activeOrders[0] : undefined;
  const moves = activeOrders.length <= 1 ? nextStages(lead.stage, order) : [];
  const tasks = data.tasks.filter((task) => task.leadId === lead.id).reverse();
  const contacts = data.contacts.filter((contact) => contact.leadId === lead.id).reverse();
  const events = data.events.filter((event) => event.leadId === lead.id).reverse();
  const followUp = canFollowUp(lead);
  const writable = { busy, mutate };
  const readyForDelivery = order && !order.delivered && ((lead.stage === "Credit Approval" && order.leasing === "approved") || (lead.stage === "SPK" && order.leasing === "not_required"));

  return <article className="lead-detail" aria-labelledby="lead-detail-title">
    <div className="section-heading">
      <h2 id="lead-detail-title">{lead.name || "Lead tanpa nama"}</h2>
      <span className="stage-label">{lead.stage}</span>
    </div>
    <p className="lead-summary">{[lead.model, lead.area].filter(Boolean).join(" · ") || "Profil lead belum lengkap"}</p>

    <section className="detail-section" aria-labelledby="pipeline-detail-title">
      <h3 id="pipeline-detail-title">Tahap dan SPK</h3>
      {moves.length > 0 && <ActionForm key={lead.stage} action="advance" label="Pindahkan tahap" {...writable} reset>
        <SelectField label="Tahap berikutnya" name="stage" defaultValue={moves[0]} required>
          {moves.map((stage) => <SelectOption key={stage} value={stage} tone={stage === "Lost" ? "declined" : stage === "Review" ? "medium" : "granted"}>{stage}</SelectOption>)}
        </SelectField>
        <label>Alasan perpindahan<input name="reason" maxLength={240} /></label>
      </ActionForm>}
      {activeOrders.length > 1 && <p className="notice">Ada lebih dari satu SPK aktif. Cocokkan datanya di Sheets.</p>}
      {lead.stage === "Negotiation" && activeOrders.length === 0 && <ActionForm action="spk" label="Catat SPK" {...writable}>
        <DateField label="Tanggal tanda tangan" today={data.today} />
        <SelectField label="Metode pembayaran" name="payment" placeholder="Pilih metode" required><SelectOption value="credit" tone="credit">Kredit</SelectOption><SelectOption value="cash" tone="cash">Tunai</SelectOption></SelectField>
        <label>Catatan SPK<input name="notes" maxLength={300} /></label>
      </ActionForm>}
      {order && lead.stage === "Leasing Survey" && order.leasing === "pending" && <ActionForm action="leasing" label="Simpan keputusan leasing" {...writable}>
        <DateField label="Tanggal keputusan" today={data.today} min={order.signed} />
        <SelectField label="Keputusan leasing" name="status" defaultValue="approved" required><SelectOption value="approved" tone="approved">Disetujui</SelectOption><SelectOption value="rejected" tone="rejected">Ditolak</SelectOption></SelectField>
        <label>Alasan keputusan<input name="reason" maxLength={240} /></label>
      </ActionForm>}
      {readyForDelivery && <ActionForm action="delivery" label="Catat delivery" {...writable}>
        <DateField label="Tanggal serah terima" today={data.today} min={order.decision || order.signed} />
      </ActionForm>}
      {orders.length > 0 && <ul className="activity-list">
        {orders.slice().reverse().map((item) => <li key={item.id}>
          <strong>SPK {item.signed || "tanpa tanggal"}</strong>
          <span>{item.canceled ? `Dibatalkan ${item.canceled}` : item.delivered ? `Delivery ${item.delivered}` : leasingLabel[item.leasing] ?? item.status}</span>
          {item.notes && <small>{item.notes}</small>}
        </li>)}
      </ul>}
      {order && !order.delivered && <CancelSpk leadName={lead.name || "lead tanpa nama"} today={data.today} min={order.decision || order.signed} {...writable} />}
      <details><summary>Riwayat tahap ({events.length})</summary>
        {events.length === 0 ? <p className="muted">Belum ada perpindahan tahap.</p> : <ul className="activity-list">
          {events.map((event) => <li key={event.id}><strong>{event.from} → {event.to}</strong><span>{event.time.slice(0, 16).replace("T", " ")}</span>{event.reason && <small>{event.reason}</small>}</li>)}
        </ul>}
      </details>
    </section>

    <details className="detail-section" open={lead.consent === "unknown" ? true : undefined}>
      <summary>Izin kontak · {consentLabel[lead.consent]}</summary>
      {lead.evidence && <p className="muted">{lead.evidence} · {lead.consentAt.slice(0, 10)}</p>}
      <ActionForm key={lead.consentAt} action="consent" label="Simpan izin kontak" {...writable}>
        <SelectField label="Status izin" name="status" defaultValue={lead.consent}>
          {Object.entries(consentLabel).map(([value, label]) => <SelectOption key={value} value={value} tone={value}>{label}</SelectOption>)}
        </SelectField>
        <ChannelField value={lead.channel} />
        <EvidenceField value={lead.evidence} />
      </ActionForm>
    </details>

    <section className="detail-section" aria-labelledby="follow-up-detail-title">
      <h3 id="follow-up-detail-title">Follow-up</h3>
      {followUp ? <ActionForm action="task" label="Tambah follow-up" {...writable} reset>
        <label>Tugas follow-up<input name="title" required maxLength={160} /></label>
        <DateField label="Jatuh tempo" today={data.today} min={data.today} future />
      </ActionForm> : <p className="notice">Follow-up tersedia setelah izin, bukti, dan kanal tersimpan.</p>}
      {tasks.length === 0 && <p className="muted">Belum ada tugas.</p>}
      <ul className="activity-list">{tasks.map((task) => <li key={task.id}>
        <strong>{task.title}</strong><span>{task.date} · {taskLabel[task.status] ?? task.status}</span>
        {task.outcome && <small>{task.outcome}</small>}
        {task.status === "open" && <ActionForm action="finish_task" label="Tutup tugas" fields={{ taskId: task.id }} {...writable}>
          <SelectField key={String(followUp)} label="Status penutupan" name="status" defaultValue={followUp ? "done" : "canceled"}>{followUp && <SelectOption value="done" tone="done">Selesai</SelectOption>}<SelectOption value="canceled" tone="canceled">Dibatalkan</SelectOption></SelectField>
          <label>Hasil tugas<input name="outcome" maxLength={160} required /></label>
        </ActionForm>}
      </li>)}</ul>
    </section>

    <details className="detail-section"><summary>Riwayat kontak ({contacts.length})</summary>
      <ActionForm action="contact" label="Catat kontak" {...writable} reset>
        <SelectField key={String(followUp)} label="Arah kontak" name="direction" defaultValue="inbound"><SelectOption value="inbound" tone="inbound">Inbound</SelectOption>{followUp && <SelectOption value="outbound" tone="outbound">Outbound</SelectOption>}</SelectField>
        <ChannelField value={lead.channel} />
        <label>Hasil kontak<input name="outcome" required maxLength={160} /></label>
        <label>Catatan kontak<input name="notes" maxLength={500} /></label>
      </ActionForm>
      {contacts.length === 0 && <p className="muted">Belum ada kontak yang dicatat.</p>}
      <ul className="activity-list">{contacts.map((contact) => <li key={contact.id}>
        <strong>{contact.outcome}</strong><span>{[contact.time.slice(0, 16).replace("T", " "), contact.channel, contact.direction].filter(Boolean).join(" · ")}</span>
        {contact.notes && <small>{contact.notes}</small>}
      </li>)}</ul>
    </details>

    <details className="detail-section"><summary>Profil lead</summary>
      <ActionForm key={`${lead.name}|${lead.area}|${lead.model}`} action="profile" label="Simpan profil" {...writable}>
        <label>Nama lead<input name="name" defaultValue={lead.name} maxLength={160} required /></label>
        <label>Area lead<input name="area" defaultValue={lead.area} maxLength={120} /></label>
        <label>Produk diminati<input name="model" defaultValue={lead.model} maxLength={80} /></label>
      </ActionForm>
    </details>
    <details className="detail-section"><summary>Intent dan skor{lead.score !== null ? ` · ${lead.score}/100` : ""}</summary>
      {lead.scoreReason && <p className="muted">{lead.intent} · {lead.scoreReason}</p>}
      <LeadIntentForm saving={busy} onSave={(intent, evidence) => { void mutate("score", { intent, evidence }); }} />
    </details>
  </article>;
}
