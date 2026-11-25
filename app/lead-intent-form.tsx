"use client";

import { useState, type FormEvent } from "react";
import { evidenceLevels, factors, parseEvidence, type EvidenceInputs, type Intent, type scoreLead } from "../lib/lead-score";
import type { Classification, ReviewReason, Signal } from "../lib/openrouter-intent";

type Assessment = { classification: Classification; signals: Signal[]; scoring: ReturnType<typeof scoreLead>; evidence: EvidenceInputs };

const intentLabels: Record<Intent, string> = { high: "Tinggi", medium: "Sedang", low: "Rendah", unknown: "Belum diketahui" };
const signalLabels: Record<Signal, string> = {
  ready_to_book: "Siap booking",
  requested_test_drive: "Minta jadwal test drive",
  requested_quote: "Minta penawaran",
  asked_financing: "Tanya pembiayaan",
  asked_price: "Tanya harga",
  research_only: "Masih riset",
  not_interested: "Belum berminat",
};
const reviewMessages: Record<ReviewReason, string> = {
  no_signal: "Sinyal minat belum terdeteksi.",
  missing_key: "OpenRouter belum dikonfigurasi.",
  unsupported_model: "Model OpenRouter untuk uji gratis belum tersedia.",
  rate_limit: "Kuota OpenRouter sedang dibatasi.",
  invalid_response: "Respons OpenRouter gagal divalidasi.",
  unavailable: "OpenRouter belum bisa dihubungi.",
  ambiguous: "Sinyal minat perlu diperiksa ulang.",
};

export default function LeadIntentForm({ onSave, saving = false }: { onSave?: (intent: Intent, evidence: EvidenceInputs) => void; saving?: boolean } = {}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Assessment | null>(null);

  async function assess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const evidence = parseEvidence(Object.fromEntries(factors.map(({ key }) => [key, form.get(key)]))) ?? {};
    setBusy(true);
    setResult(null);
    setMessage("Menghitung penilaian…");
    try {
      const response = await fetch("/api/lead-intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          note: form.get("note"),
          manualIntent: form.get("manualIntent"),
          evidence,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error ?? "Penilaian belum bisa diproses.");
        return;
      }
      setResult({ ...data, evidence });
      setMessage(data.classification.reason ? `${reviewMessages[data.classification.reason as ReviewReason]} Pilih intent manual bila sudah jelas.` : "Penilaian selesai.");
    } catch {
      setMessage("Penilaian belum bisa diproses. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="lead-intent-heading">
      <h2 id="lead-intent-heading">Uji intent dan scoring</h2>
      <form onSubmit={assess}>
        <p>
          <label htmlFor="intent-note">Catatan minat</label><br />
          <textarea id="intent-note" name="note" aria-describedby="intent-note-help" rows={3} maxLength={800}
            placeholder="Contoh: Saya mau jadwal test drive." style={{ width: "100%", boxSizing: "border-box" }} />
          <span id="intent-note-help">OpenRouter hanya menerima label sinyal. Untuk deployment uji, pakai catatan dummy.</span>
        </p>
        <p>
          <label htmlFor="manual-intent">Intent manual</label><br />
          <select id="manual-intent" name="manualIntent" defaultValue="unknown">
            <option value="unknown">Gunakan klasifikasi AI</option>
            {(["high", "medium", "low"] as const).map((level) => <option key={level} value={level}>{intentLabels[level]}</option>)}
          </select>
        </p>
        {factors.map(({ key, title, labels }) => (
          <p key={key}>
            <label htmlFor={`evidence-${key}`}>{title}</label><br />
            <select id={`evidence-${key}`} name={key} defaultValue="unknown" style={{ maxWidth: "100%" }}>
              {evidenceLevels.map((level, index) => <option key={level} value={level}>{labels[index]}</option>)}
            </select>
          </p>
        ))}
        <button type="submit" disabled={busy || saving}>Hitung penilaian</button>
      </form>
      <p role="status">{message}</p>
      {result && (
        <div>
          <p>Intent {intentLabels[result.classification.intent]} · {result.classification.source === "openrouter" ? "OpenRouter" : result.classification.source === "manual" ? "Manual" : "Perlu review"}</p>
          {result.signals.length > 0 && <p>Sinyal terdeteksi · {result.signals.map((signal) => signalLabels[signal]).join(", ")}</p>}
          <p>{result.scoring.score === null ? "Skor belum tersedia" : `Skor ${result.scoring.score}/100`} · Bobot yang diketahui {result.scoring.coverage}%{result.scoring.band && ` · ${result.scoring.band}`}</p>
          {result.scoring.band === null && <p>Prioritas muncul setelah bobot faktor yang diketahui mencapai 60%.</p>}
          <details>
            <summary>Rincian skor</summary>
            <ul>{result.scoring.breakdown.map((factor) => <li key={factor.key}>{factor.title} · {factor.level === "unknown" ? "Belum diketahui" : `${factor.points}/${factor.weight} poin`}</li>)}</ul>
          </details>
          {onSave && result.scoring.score !== null && (
            <button type="button" disabled={saving} onClick={() => onSave(result.classification.intent, result.evidence)}>Simpan skor ke lead</button>
          )}
        </div>
      )}
    </section>
  );
}
