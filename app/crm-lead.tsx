"use client";

import { useId, type FormEvent, type ReactNode } from "react";
import { canFollowUp, channels, nextStages, type CrmData, type Lead } from "../lib/crm-model";
import LeadIntentForm from "./lead-intent-form";

export const consentLabel = { unknown: "Belum diketahui", granted: "Diizinkan", declined: "Ditolak", opt_out: "Opt-out" };
const channelLabel = { whatsapp: "WhatsApp", phone: "Telepon", email: "Email", in_person: "Tatap muka" };
const taskLabel: Record<string, string> = { open: "Terbuka", done: "Selesai", canceled: "Dibatalkan" };
const leasingLabel: Record<string, string> = { pending: "Menunggu leasing", approved: "Kredit disetujui", rejected: "Kredit ditolak", not_required: "Tunai" };

export type Mutation = (action: string, fields: Record<string, unknown>) => Promise<boolean>;

function ActionForm({ action, label, busy, mutate, children, fields, reset = false }: {
  action: string; label: string; busy: boolean; mutate: Mutation; children?: ReactNode; fields?: Record<string, string>; reset?: boolean;
}) {
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const saved = await mutate(action, { ...fields, ...Object.fromEntries(new FormData(form)) });
    if (saved && reset) form.reset();
  }

  return <form className="crm-form" onSubmit={submit}>
    {children}
    <button className="button" type="submit" disabled={busy}>{label}</button>
  </form>;
}

function ChannelField({ value }: { value: string }) {
  const id = useId();
  return <div className="crm-field"><label htmlFor={id}>Kanal</label><select id={id} name="channel" defaultValue={value}>
    <option value="">Pilih kanal</option>
    {channels.map((channel) => <option key={channel} value={channel}>{channelLabel[channel]}</option>)}
  </select></div>;
}

function DateField({ label, today, min, future = false }: { label: string; today: string; min?: string; future?: boolean }) {
  return <label>{label}<input name="date" type="date" defaultValue={today} min={min} max={future ? undefined : today} required /></label>;
}

export default function CrmLead({ lead, data, busy, mutate, message }: { lead: Lead; data: CrmData; busy: boolean; mutate: Mutation; message: string }) {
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
      <div><h2 id="lead-detail-title">{lead.name || lead.id}</h2><p className="muted lead-id">{lead.id}</p></div>
      <span className="stage-label">{lead.stage}</span>
    </div>
    <p className="lead-summary">{[lead.model, lead.area, data.sources[lead.source] ?? lead.source].filter(Boolean).join(" · ") || "Profil lead belum lengkap"}</p>
    <p className={message ? "crm-message" : "sr-only"} role="status">{busy ? "Menyimpan perubahan…" : message}</p>

    <section className="detail-section" aria-labelledby="pipeline-detail-title">
      <h3 id="pipeline-detail-title">Tahap dan SPK</h3>
      {moves.length > 0 && <ActionForm key={lead.stage} action="advance" label="Pindahkan tahap" {...writable} reset>
        <label>Tahap berikutnya<select name="stage" required>
          {moves.map((stage) => <option key={stage}>{stage}</option>)}
        </select></label>
        <label>Alasan perpindahan<input name="reason" maxLength={240} /></label>
      </ActionForm>}
      {activeOrders.length > 1 && <p className="notice">Ada lebih dari satu SPK aktif. Cocokkan datanya di Sheets.</p>}
      {lead.stage === "Negotiation" && activeOrders.length === 0 && <ActionForm action="spk" label="Catat SPK" {...writable}>
        <DateField label="Tanggal tanda tangan" today={data.today} />
        <label>Metode pembayaran<select name="payment" defaultValue="" required><option value="">Pilih metode</option><option value="credit">Kredit</option><option value="cash">Tunai</option></select></label>
        <label>Catatan SPK<input name="notes" maxLength={300} /></label>
      </ActionForm>}
      {order && lead.stage === "Leasing Survey" && order.leasing === "pending" && <ActionForm action="leasing" label="Simpan keputusan leasing" {...writable}>
        <DateField label="Tanggal keputusan" today={data.today} min={order.signed} />
        <label>Keputusan leasing<select name="status" required><option value="approved">Disetujui</option><option value="rejected">Ditolak</option></select></label>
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
      {order && !order.delivered && <details><summary>Batalkan SPK</summary><ActionForm action="cancel_spk" label="Batalkan SPK" {...writable}>
        <DateField label="Tanggal pembatalan" today={data.today} min={order.decision || order.signed} />
        <label>Alasan batal<input name="reason" required maxLength={240} /></label>
      </ActionForm></details>}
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
        <label>Status izin<select name="status" defaultValue={lead.consent}>
          {Object.entries(consentLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <ChannelField value={lead.channel} />
        <label>Bukti atau alasan izin<input name="evidence" maxLength={500} defaultValue={lead.evidence} /></label>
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
          <label>Status penutupan<select name="status" defaultValue={followUp ? "done" : "canceled"}>{followUp && <option value="done">Selesai</option>}<option value="canceled">Dibatalkan</option></select></label>
          <label>Hasil tugas<input name="outcome" maxLength={160} required /></label>
        </ActionForm>}
      </li>)}</ul>
    </section>

    <details className="detail-section"><summary>Riwayat kontak ({contacts.length})</summary>
      <ActionForm action="contact" label="Catat kontak" {...writable} reset>
        <label>Arah kontak<select name="direction" defaultValue="inbound"><option value="inbound">Inbound</option>{followUp && <option value="outbound">Outbound</option>}</select></label>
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
