import assert from "node:assert/strict";
import test from "node:test";
import { reviewPlaces } from "../lib/business-prospects.ts";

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
});
