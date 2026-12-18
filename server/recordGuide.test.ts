import { test } from "node:test";
import assert from "node:assert/strict";
import {
  catalog,
  definitions,
} from "../supabase/functions/_shared/medicalTerms.ts";
import {
  answerQuestion,
  explainNotes,
  overview,
  safetyMessage,
  visitPrompt,
  type RecordText,
} from "../supabase/functions/_shared/recordGuide.ts";

const entry: RecordText = {
  group: "Conditions",
  name: "Hypertension",
  detail: "Reported in family history",
};

test("the entire condition picker and common free-text records have definitions", () => {
  assert.equal(catalog.length, 20);
  for (const name of catalog) {
    const results = definitions(name);
    assert.deepEqual(
      results.map((d) => d.term),
      [name],
    );
    assert.ok(results[0].meaning.length > 20);
  }
  assert.match(overview(entry).join(" "), /high blood pressure/);
  assert.match(overview(entry).join(" "), /family history/);
  assert.match(
    overview({ ...entry, name: "Hysterectomy", group: "Procedures" })[0],
    /uterus/,
  );
  assert.match(
    overview({ ...entry, name: "Influenza", group: "Immunizations" }).join(" "),
    /vaccination record/,
  );
  assert.match(
    overview({
      ...entry,
      name: "Stroke",
      group: "Reported cause of death",
    }).join(" "),
    /cannot establish an inherited risk/,
  );
  assert.match(overview({ ...entry, name: "Zzyxx" })[0], /don’t recognise/);
});

test("abbreviations and overlapping terms resolve once, on word boundaries", () => {
  const terms = (s: string) => definitions(s).map((d) => d.term);
  assert.deepEqual(
    terms("HTN, high blood pressure + T2DM and Type-2 diabetes"),
    ["Hypertension", "Type 2 diabetes"],
  );
  assert.deepEqual(terms("s/p TOTAL hysterectomy; R/O pneumonia"), [
    "Status post",
    "Total hysterectomy",
    "Rule out",
    "Pneumonia",
  ]);
  assert.deepEqual(
    terms("heat stroke, pulmonary hypertension, chronic kidney disease"),
    ["Heat stroke", "Pulmonary hypertension", "Chronic kidney disease"],
  );
  assert.deepEqual(terms("influence wwwCBC cancerous"), []);
});

test("notes preserve reported status, uncertainty and negation without interpreting values", () => {
  const notes = (detail: string) =>
    explainNotes({ ...entry, detail }).join(" ");
  assert.match(
    notes("First recorded at age 21 · Past · CBC"),
    /age 21.*past condition.*complete blood count/,
  );
  assert.match(
    notes("Unknown · No evidence of stroke"),
    /does not say.*absent.*did not find signs/,
  );
  assert.match(
    notes("Ongoing · R/O pneumonia"),
    /ongoing.*not a confirmed diagnosis/,
  );
  assert.doesNotMatch(notes("Past visits for ECG"), /past condition/);
  assert.match(notes("HbA1c 8.4%"), /average blood sugar/);
  assert.doesNotMatch(notes("HbA1c 8.4%"), /normal|abnormal|too high/);
  assert.match(notes(""), /no notes/);
  assert.equal(
    answerQuestion(
      { ...entry, detail: "Unfamiliar phrase" },
      "Explain the notes",
    ),
    undefined,
  );
});

test("guided and typed follow-ups stay educational", () => {
  assert.match(
    answerQuestion(entry, "What does ECG mean?")![0],
    /electrical signals/,
  );
  assert.deepEqual(
    answerQuestion(entry, "What should I ask my doctor?"),
    answerQuestion(entry, visitPrompt),
  );
  assert.match(
    answerQuestion({ ...entry, group: "Medications" }, visitPrompt)![1],
    /pharmacist/,
  );
  assert.match(
    answerQuestion(
      { ...entry, group: "Procedures", procedureDate: "2025-03-01" },
      "When was this?",
    )![0],
    /2025-03-01/,
  );
  for (const q of [
    "Do I have hypertension?",
    "Is this normal?",
    "How much metformin should I take?",
    "What dose?",
  ])
    assert.deepEqual(answerQuestion(entry, q), [safetyMessage]);
  assert.equal(answerQuestion(entry, "What is XYZ?"), undefined);
});
