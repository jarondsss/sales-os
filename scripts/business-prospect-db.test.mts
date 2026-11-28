import assert from "node:assert/strict";
import test from "node:test";
import { JWT } from "google-auth-library";
import { markProspectFollowedUp, readBusinessProspects } from "../lib/business-prospect-db.ts";

test("marks the matching saved prospect and reads the status on reload", async (t) => {
  const id = "MAP-0123456789abcdef01234567";
  const values = [
    ["business_id", "saved_at", "business_name", "category", "area", "phone", "google_maps_url", "website", "search_term"],
    ["MAP-111111111111111111111111", "", "Other business"],
    [],
    [id, "", "Target business"],
  ];
  const writes: string[] = [];
  const previousEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const previousKey = process.env.GOOGLE_PRIVATE_KEY;
  process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "test@example.com";
  process.env.GOOGLE_PRIVATE_KEY = "test-key";
  t.after(() => {
    if (previousEmail === undefined) delete process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    else process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = previousEmail;
    if (previousKey === undefined) delete process.env.GOOGLE_PRIVATE_KEY;
    else process.env.GOOGLE_PRIVATE_KEY = previousKey;
  });

  t.mock.method(JWT.prototype, "request", async (options: {
    data?: { data: { range: string; values: string[][] }[] };
  }) => {
    if (options.data) {
      for (const update of options.data.data) {
        writes.push(update.range);
        const row = Number(update.range.split("!J")[1]);
        values[row - 1][9] = update.values[0][0];
      }
    }
    return { data: { values } };
  });

  assert.deepEqual((await readBusinessProspects("test-sheet")).prospects.map((row) => row.followedUp), [false, false]);
  assert.equal(await markProspectFollowedUp("test-sheet", "MAP-missing"), false);
  assert.equal(await markProspectFollowedUp("test-sheet", id), true);
  assert.equal(await markProspectFollowedUp("test-sheet", id), true);
  assert.deepEqual(writes, ["PROSPEK_BISNIS!J1", "PROSPEK_BISNIS!J4"]);
  assert.deepEqual((await readBusinessProspects("test-sheet")).prospects.map((row) => row.followedUp), [true, false]);
});
