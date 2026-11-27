import assert from "node:assert/strict";
import test from "node:test";
import { outreachContext, outreachSystemPrompt, validateOutreachDraft } from "../lib/whatsapp-draft.ts";

test("uses the saved scraper keyword to match the opening vehicle offer", () => {
  for (const [term, model] of [
    ["katering kantor", "Gran Max Blind Van"],
    ["toko bahan bangunan", "Gran Max Pick Up"],
    ["angkutan penumpang", "Gran Max Minibus"],
    ["rental mobil", "Xenia"],
    ["mobil untuk kunjungan sales", "Ayla"],
  ]) {
    const context = outreachContext({ name: "Usaha Contoh", term, category: "Toko" });
    assert.equal(context.kata_kunci_scraper, term);
    assert.equal(context.rekomendasi_awal?.model, model);
  }
});

test("uses the listing category for older or generic searches and leaves uncertain choices open", () => {
  assert.equal(outreachContext({ name: "Usaha Contoh", category: "Courier service" }).rekomendasi_awal?.model, "Gran Max Blind Van");
  assert.equal(outreachContext({ name: "Usaha Contoh", term: "usaha di Ciputat" }).rekomendasi_awal, null);
  assert.equal(outreachContext({ name: "Usaha Contoh", term: "laundry dan rental mobil" }).rekomendasi_awal, null);
});

test("prompt instructs payment schemes, save-contact closing, and variation", () => {
  assert.match(outreachSystemPrompt, /skema pembayaran cash, kredit, maupun tukar tambah/i);
  assert.match(outreachSystemPrompt, /simpan.*kontak saya/i);
  assert.match(outreachSystemPrompt, /update promo/i);
  assert.match(outreachSystemPrompt, /variasikan/i);
});

test("requires the chosen vehicle in the draft and rejects an unrelated offer", () => {
  const model = "Gran Max Pick Up";
  const draft = "Saya Juan dari Daihatsu. Kalau ada pengiriman material, Gran Max Pick Up bisa jadi opsi dengan skema pembayaran cash, kredit, atau tukar tambah. Kalau belum minat tidak apa-apa, boleh simpan dulu kontak saya supaya nanti bisa lihat-lihat update promo.";
  assert.equal(validateOutreachDraft({ model, draft }, model), draft);
  assert.equal(validateOutreachDraft({ model: "Xenia", draft }, model), null);
  assert.equal(validateOutreachDraft({ model, draft: `Saya tawarkan Xenia atau ${model}.` }, model), null);
  assert.equal(validateOutreachDraft({ model, draft: "Boleh saya kirim info kendaraan?" }, model), null);
  assert.equal(validateOutreachDraft({ model, draft: `${draft} https://example.test` }, model), null);
});

test("allows a question for an unclear use case without pushing a model", () => {
  const draft = "Halo, saya Juan dari Daihatsu. Kendaraan operasionalnya lebih sering dipakai untuk bawa barang atau penumpang?";
  assert.equal(validateOutreachDraft({ model: null, draft }), draft);
  assert.equal(validateOutreachDraft({ model: null, draft: "Mau info Xenia?" }), null);
});
