"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { ChangeNotice } from "./loading";

const targetUrl = "/api/settings/spk-target";

export default function SpkTargetForm({ onSaved, onChangeNotice }: { onSaved?: () => void; onChangeNotice: (notice: ChangeNotice) => void }) {
  const [target, setTarget] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("Memuat target SPK…");

  useEffect(() => {
    const controller = new AbortController();
    async function loadTarget() {
      try {
        const response = await fetch(targetUrl, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        setTarget(data.monthlySpkTarget);
        setMessage("");
      } catch {
        if (!controller.signal.aborted) setMessage("Gagal memuat target. Muat ulang halaman untuk mencoba lagi.");
      }
    }
    void loadTarget();
    return () => controller.abort();
  }, []);

  async function saveTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(new FormData(event.currentTarget).get("monthlySpkTarget"));
    setSaving(true);

    try {
      const response = await fetch(targetUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monthlySpkTarget: value }),
      });
      const data = await response.json();
      onChangeNotice({
        text: response.ok ? `Target tersimpan. ${data.monthlySpkTarget} SPK per bulan.` : data.error ?? "Target belum bisa disimpan.",
        failed: !response.ok,
      });
      if (response.ok) onSaved?.();
    } catch {
      onChangeNotice({ text: "Target belum bisa disimpan. Coba lagi.", failed: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="spk-target-heading">
      <h2 id="spk-target-heading">Target SPK</h2>
      {target !== null && (
        <form onSubmit={saveTarget}>
          <label htmlFor="monthly-spk-target">SPK per bulan</label>{" "}
          <input id="monthly-spk-target" name="monthlySpkTarget" type="number" min="1" step="1" required defaultValue={target} readOnly={saving} style={{ width: "7rem" }} />{" "}
          <button type="submit" disabled={saving}>{saving ? "Menyimpan…" : "Simpan target"}</button>
        </form>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
