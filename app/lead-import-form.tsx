"use client";

import { useState, type FormEvent } from "react";
import type { ImportRowResult } from "../lib/lead-import";
import type { ChangeNotice } from "./loading";

type Report = { batch_id: string; replayed: boolean; accepted: number; duplicate: number; invalid: number; rows: ImportRowResult[] };

const statusLabels = { accepted: "Diterima", duplicate: "Duplikat", invalid: "Invalid" };
const example = JSON.stringify({
  source_file_id: "contoh-inbound-01",
  rows: [{ source_record_id: "contoh-001", lead_name: "Prospek Dummy", area: "Ciputat" }],
}, null, 2);

export default function LeadImportForm({ onImported, onChangeNotice }: { onImported?: () => void; onChangeNotice: (notice: ChangeNotice) => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [report, setReport] = useState<Report | null>(null);

  async function submitImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get("batch");
    setReport(null);
    if (!(file instanceof File) || !file.size || file.size > 128 * 1024) {
      setMessage("Pilih file JSON berukuran maksimal 128 KB.");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/imports/inbound", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: await file.text(),
      });
      const data = await response.json();
      if (!response.ok) {
        onChangeNotice({ text: data.error ?? "Batch belum bisa diproses.", failed: true });
        return;
      }
      setReport(data);
      onChangeNotice({ text: data.replayed ? "Batch sudah pernah diproses. Hasil sebelumnya ditampilkan." : "Batch selesai diproses." });
      onImported?.();
    } catch {
      onChangeNotice({ text: "Batch belum bisa diproses. Coba lagi dengan file yang sama.", failed: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="lead-import-heading">
      <h2 id="lead-import-heading">Impor lead inbound</h2>
      <form onSubmit={submitImport}>
        <label htmlFor="inbound-batch">File batch JSON</label>{" "}
        <input id="inbound-batch" name="batch" type="file" accept=".json,application/json" required disabled={busy} style={{ maxWidth: "100%" }} />
        <p><button type="submit" disabled={busy}>{busy ? "Memproses batch…" : "Impor batch"}</button></p>
      </form>
      <details>
        <summary>Format file JSON</summary>
        <p>Isi ID file dan 1–100 baris. ID record dan area opsional. Pakai ID file yang sama saat mengulang batch.</p>
        <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{example}</pre>
      </details>
      <p role="status">{message}</p>
      {report && (
        <div>
          <p>{report.accepted} diterima · {report.duplicate} duplikat · {report.invalid} invalid</p>
          <ul>
            {report.rows.map((row) => (
              <li key={row.row_number} style={{ overflowWrap: "anywhere" }}>
                Baris {row.row_number} · {statusLabels[row.status]}
                {row.issue && <> · {row.issue}</>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
