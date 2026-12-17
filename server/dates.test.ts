import { test } from "node:test";
import assert from "node:assert/strict";
import { ageOf, ageLabel } from "../src/health/dates.ts";

test("calendar ages respect birthdays, newborns and leap years", () => {
  const person = { birthDate: "2000-02-29" };
  assert.equal(ageOf(person, "2000-02-29"), 0);
  assert.equal(ageOf(person, "2023-02-28"), 22);
  assert.equal(ageOf(person, "2023-03-01"), 23);
  assert.equal(ageOf(person, "2024-02-29"), 24);
});
test("death freezes age, missing dates do not imply an age, and legacy ages survive", () => {
  const person = { lifeStatus: "Deceased", birthDate: "1950-06-01" };
  assert.equal(ageOf(person), undefined);
  assert.equal(
    ageLabel({ ...person, deathDate: "2020-05-31" }),
    "Deceased · Age at death 69",
  );
  assert.equal(ageOf({ ...person, deathDate: "1940-06-01" }), undefined);
  assert.equal(ageOf({ age: 80 }), 80);
});
