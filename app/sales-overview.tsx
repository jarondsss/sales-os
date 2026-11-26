"use client";

import { useState } from "react";
import { IconArrowRight, IconCalendarEvent, IconCircleCheck, IconFileDescription, IconTruckDelivery } from "@tabler/icons-react";
import { monthlyMetrics, stages, type CrmData } from "../lib/crm-model";
import { Badge, Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, Table } from "./ui/dashboard";

const monthName = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "UTC" });

export default function SalesOverview({ data, openFollowUp, openPipeline }: { data: CrmData; openFollowUp: () => void; openPipeline: () => void }) {
  const defaultMonth = data.today.slice(0, 7);
  const [chosenMonth, chooseMonth] = useState("");
  const [range, setRange] = useState(6);
  const month = chosenMonth || defaultMonth;
  const metrics = monthlyMetrics(data, month);
  const target = month === defaultMonth ? data.target : null;
  const due = data.tasks.filter((task) => task.status === "open" && task.date && task.date <= data.today).length;
  const [year, monthNumber] = month.split("-").map(Number);
  const trend = Array.from({ length: range }, (_, index) => {
    const date = new Date(Date.UTC(year, monthNumber - range + index, 1));
    return { date, ...monthlyMetrics(data, date.toISOString().slice(0, 7)) };
  });
  const maximum = Math.max(1, ...trend.flatMap(({ signed, delivered }) => [signed, delivered]));
  const stageCounter = new Map<string, number>();
  for (const lead of data.leads) stageCounter.set(lead.stage, (stageCounter.get(lead.stage) ?? 0) + 1);
  const activeStages = stages.filter((stage) => stageCounter.has(stage));
  const maxStage = Math.max(1, ...stageCounter.values());
  const cards = [
    { label: "SPK ditandatangani", value: metrics.signed, icon: IconFileDescription, description: `${metrics.canceled} dibatalkan bulan ini` },
    { label: "Kredit disetujui", value: metrics.approved, icon: IconCircleCheck, description: metrics.rate === null ? "Belum ada keputusan leasing" : `${metrics.rate}% tingkat persetujuan` },
    { label: "Unit diserahkan", value: metrics.delivered, icon: IconTruckDelivery, description: `${metrics.pending} SPK menunggu leasing` },
    { label: "Follow-up jatuh tempo", value: due, icon: IconCalendarEvent, description: "" },
  ];

  return <>
    <div className="section-heading report-header">
      <div><h1>Ringkasan penjualan</h1><p className="muted">{monthName.format(new Date(`${month}-01T00:00:00Z`))} · WIB</p></div>
      <label>Bulan laporan<input type="month" value={month} onChange={(event) => chooseMonth(event.target.value)} max={defaultMonth} /></label>
    </div>

    <div className="summary-grid" aria-label="KPI penjualan">
      {cards.map(({ label, value, icon: Icon, description }, index) => <Card className="metric-card" aria-label={label} key={label}>
        <CardHeader>
          <div className="metric-top"><CardDescription>{label}</CardDescription><Badge className="metric-icon"><Icon size={17} aria-hidden="true" /></Badge></div>
          <strong className="metric-value">{value}{index === 0 && target !== null && <small> / {target}</small>}</strong>
        </CardHeader>
        <CardFooter>
          {index === 0 && target !== null && <progress aria-label="Pencapaian target SPK" max={target} value={Math.min(value, target)} />}
          {description ? <small className="muted">{description}</small> : <button type="button" className="text-button metric-link" onClick={openFollowUp}>Lihat follow-up <IconArrowRight size={15} aria-hidden="true" /></button>}
        </CardFooter>
      </Card>)}
    </div>

    <Card className="trend-card" aria-labelledby="sales-trend">
      <CardHeader className="section-heading">
        <div><CardTitle id="sales-trend">Tren penjualan</CardTitle><CardDescription>SPK masuk dan unit diserahkan per bulan</CardDescription></div>
        <div className="chart-range" role="group" aria-label="Rentang tren penjualan">
          {[3, 6].map((months) => <Button key={months} type="button" variant="outline" aria-pressed={range === months} onClick={() => setRange(months)}>{months} bulan</Button>)}
        </div>
      </CardHeader>
      <CardContent>
        <div className="chart-legend" aria-hidden="true"><span>SPK masuk</span><span>Unit diserahkan</span></div>
        <ul className="sales-chart" aria-label="Data tren penjualan">
          {trend.map(({ date, signed, delivered }) => <li key={date.toISOString()} aria-label={`${monthName.format(date)}: ${signed} SPK, ${delivered} unit diserahkan`}>
            <div className="chart-bars" aria-hidden="true">
              <span title={`${signed} SPK`} style={{ height: `${signed / maximum * 100}%` }} />
              <span title={`${delivered} unit diserahkan`} style={{ height: `${delivered / maximum * 100}%` }} />
            </div><small aria-hidden="true">{monthShort.format(date)}</small>
          </li>)}
        </ul>
        {trend.every(({ signed, delivered }) => !signed && !delivered) && <p className="muted chart-empty">Belum ada aktivitas penjualan pada periode ini.</p>}
      </CardContent>
    </Card>

    <div className="report-grid overview-tables">
      <Card aria-labelledby="source-results">
        <CardHeader><CardTitle id="source-results">Hasil per sumber</CardTitle></CardHeader>
        <CardContent>
          <Table aria-labelledby="source-results">
            <thead><tr><th scope="col">Sumber</th><th scope="col">SPK</th><th scope="col">Disetujui</th><th scope="col">Delivery</th></tr></thead>
            <tbody>{metrics.bySource.length ? metrics.bySource.map((source) => <tr key={source.id}><th scope="row">{source.label}</th><td>{source.signed}</td><td>{source.approved}</td><td>{source.delivered}</td></tr>) : <tr><td colSpan={4} className="muted">Belum ada aktivitas pada bulan ini.</td></tr>}</tbody>
          </Table>
        </CardContent>
      </Card>
      <Card aria-labelledby="stage-summary">
        <CardHeader className="section-heading"><CardTitle id="stage-summary">Distribusi pipeline</CardTitle><Badge>{data.leads.length} lead</Badge></CardHeader>
        <CardContent>{!activeStages.length ? <p className="muted">Belum ada lead. Impor batch untuk mulai.</p> : <ul className="stage-bars">
          {activeStages.map((stage) => <li key={stage}><span>{stage}</span><span className="bar-track" aria-hidden="true"><span style={{ width: `${100 * (stageCounter.get(stage) ?? 0) / maxStage}%` }} /></span><strong>{stageCounter.get(stage)}</strong></li>)}
        </ul>}</CardContent>
        <CardFooter><Button type="button" variant="outline" onClick={openPipeline}>Buka pipeline <IconArrowRight size={15} aria-hidden="true" /></Button></CardFooter>
      </Card>
    </div>
  </>;
}
