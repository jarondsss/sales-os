"use client";

import { useEffect, useState, type FormEvent } from "react";

const targetUrl = "/api/settings/spk-target";

export default function SpkTargetForm({ onSaved }: { onSaved?: () => void } = {}) {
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
    setMessage("Menyimpan target SPK…");

    try {
      const response = await fetch(targetUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monthlySpkTarget: value }),
      });
      const data = await response.json();
      setMessage(response.ok ? `Target tersimpan. ${data.monthlySpkTarget} SPK per bulan.` : data.error);
      if (response.ok) onSaved?.();
    } catch {
      setMessage("Target belum bisa disimpan. Coba lagi.");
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
          <button type="submit" disabled={saving}>Simpan target</button>
        </form>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
