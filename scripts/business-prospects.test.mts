import assert from "node:assert/strict";
import test from "node:test";
import { reviewPlaces } from "../lib/business-prospects.ts";
import { extraSalesKeywords } from "../lib/sales-references.ts";

test("review requires a listed Indonesian mobile number and keeps only eligible businesses", () => {
  const place = {
    place_id: "example-id",
    title: "Contoh Frozen Food",
    category: "Grosir",
    address: "Ciputat, Kota Tangerang Selatan",
    web_site: "https://example.org/kontak?ref=maps",
    phone: "0812-0000-0000",
  };
  const places = [
    { ...place, phone: "" },
    place,
    place,
    { ...place, place_id: "landline", phone: "+62 (21) 0000-0000" },
    { ...place, place_id: "missing", phone: undefined },
    { ...place, place_id: "multiple", phone: "0812-0000-0000 / 0813-0000-0000" },
    { ...place, place_id: undefined, title: "Contoh & Internasional", phone: "+62 813 0000 0000" },
    { ...place, place_id: "elsewhere", address: "Cilandak, Jakarta" },
    { ...place, place_id: "closed", status: "Tutup permanen" },
    { ...place, place_id: "different-area", address: "Kampung Ciputatbaru" },
  ].map((row) => JSON.stringify(row)).join("\n");

  assert.deepEqual(reviewPlaces(places, "Ciputat"), {
    places_read: 10,
    area_matches: 2,
    candidates: [
      { business: "Contoh Frozen Food", category: "Grosir", area: "Ciputat", phone: "+6281200000000", website: "https://example.org", maps_url: "https://www.google.com/maps/search/?api=1&query=Contoh+Frozen+Food%2C+Ciputat%2C+Kota+Tangerang+Selatan&query_place_id=example-id" },
      { business: "Contoh & Internasional", category: "Grosir", area: "Ciputat", phone: "+6281300000000", website: "https://example.org", maps_url: "https://www.google.com/maps/search/?api=1&query=Contoh+%26+Internasional%2C+Ciputat%2C+Kota+Tangerang+Selatan" },
    ],
  });
  assert.deepEqual(reviewPlaces(JSON.stringify({ ...place, phone: "" }), "Ciputat").candidates, []);
  assert.throws(() => reviewPlaces("{broken", "Ciputat"), SyntaxError);
  assert.equal(reviewPlaces(JSON.stringify({ ...place, address: "Pamulang, Tangsel" }), "Kota Tangerang Selatan").area_matches, 1);
  assert.equal(reviewPlaces(JSON.stringify({ ...place, address: "Tebet, Jakarta Selatan" }), "Kota Jakarta Selatan").area_matches, 1);
  assert.equal(reviewPlaces(JSON.stringify({ ...place, address: "Cibinong, Kab. Bogor" }), "Kabupaten Bogor").area_matches, 1);
  assert.equal(reviewPlaces(JSON.stringify({ ...place, address: "Cibinong, Kabupaten Bogor" }), "Kota Bogor").area_matches, 0);
  assert.deepEqual(reviewPlaces(JSON.stringify({ ...place, address: "Setu, Kota Tangerang Selatan" }), "Kota Tangerang Selatan:Setu").candidates.map((item) => item.area), ["Setu"]);
  assert.equal(reviewPlaces(JSON.stringify({ ...place, address: "Setu, Kab. Bekasi" }), "Kota Tangerang Selatan:Setu").area_matches, 0);
  const batch = Array.from({ length: 105 }, (_, i) => JSON.stringify({ ...place, place_id: `id-${i}`, phone: `0812-0000-${String(i).padStart(4, "0")}` })).join("\n");
  assert.equal(reviewPlaces(batch, "Ciputat").candidates.length, 100);
});

test("extraSalesKeywords collects unique custom terms without built-ins", () => {
  assert.deepEqual(
    extraSalesKeywords(["", "  ", "all", "Antar barang", "Katering", " bengkel ", "Bengkel", "cuci mobil"]),
    ["bengkel", "cuci mobil"],
  );
});
