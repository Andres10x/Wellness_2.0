import { definitions } from "./medicalTerms.ts";

export const groups = [
  "Conditions",
  "Medications",
  "Allergies",
  "Procedures",
  "Immunizations",
] as const;

export type RecordText = {
  group: (typeof groups)[number] | "Reported cause of death";
  name: string;
  detail: string;
  procedureDate?: string;
};

const context = {
  Conditions:
    "The name alone does not tell us whether the condition is still active.",
  Medications:
    "This is a medication record. It does not tell us whether the person still takes it or what dose to use.",
  Procedures:
    "This is a record of a test or procedure. Its name alone cannot tell us the result.",
  Allergies:
    "This is listed as an allergy. The name alone does not tell us what reaction occurred or how severe it was.",
  Immunizations:
    "This is a vaccination record. It does not mean the person had the illness.",
  "Reported cause of death":
    "This was reported as a cause of death. This entry alone cannot establish an inherited risk.",
};

const questions = {
  Conditions: [
    "How was this condition identified?",
    "Is it still active, and what follow-up was recommended?",
  ],
  Medications: [
    "What was this medicine prescribed for?",
    "Which side effects or interactions should I ask the pharmacist about?",
  ],
  Procedures: [
    "Why was this procedure done?",
    "What did the report show, and was any follow-up recommended?",
  ],
  Allergies: [
    "What reaction was recorded?",
    "How was the allergy confirmed, and is there an emergency plan?",
  ],
  Immunizations: [
    "Which vaccine and dose were recorded?",
    "When, if at all, is another dose due?",
  ],
  "Reported cause of death": [
    "What information confirms the reported cause?",
    "Does this family history affect which checkups I should discuss?",
  ],
};

function terms(text: string) {
  return definitions(text).map(({ term, meaning }) => term + " — " + meaning);
}

export function overview(record: RecordText) {
  const meanings = definitions(record.name).map(({ term, meaning }) =>
    term.toLowerCase() === record.name.trim().toLowerCase()
      ? meaning
      : term + " — " + meaning,
  );
  return [
    ...(meanings.length
      ? meanings
      : [
          "I don’t recognise this exact term. Ask the clinician who recorded it to confirm the wording.",
        ]),
    record.group === "Conditions" &&
    record.detail === "Reported in family history"
      ? "This is a family history entry. It doesn’t mean other relatives have the condition."
      : context[record.group],
  ];
}

export function explainNotes({ detail, group }: RecordText) {
  if (!detail.trim()) return ["There are no notes for this entry."];
  const lines: string[] = [];
  // Only interpret Kinwell's structured prefix. Mentions in free text can
  // refer to something else, including another person's history.
  if (group === "Conditions") {
    const prefix = detail.match(
      /^(?:First recorded at age (\d{1,3}) · )?(Ongoing|Past|Unknown)(?: · |$)/,
    );
    if (prefix?.[1])
      lines.push(
        "The condition was first recorded at age " +
          prefix[1] +
          ". It may have started earlier.",
      );
    if (prefix?.[2] === "Past")
      lines.push("The record marks this as a past condition.");
    if (prefix?.[2] === "Ongoing")
      lines.push("The record marks this condition as ongoing.");
    if (prefix?.[2] === "Unknown")
      lines.push(
        "The record does not say whether this condition is still active.",
      );
  }
  if (/^Recorded in \d{4}$/.test(detail))
    lines.push(
      "This entry was recorded in " +
        detail.slice(-4) +
        ". That may be different from when it started.",
    );
  if (detail === "Seasonal")
    lines.push("Seasonal means symptoms may occur at certain times of year.");
  const meanings = terms(detail);
  if (
    meanings.length &&
    /\b(?:no|not|negative|without|denies|possible|suspected|unlikely|excluded|ruled out)\b/i.test(
      detail,
    )
  )
    lines.push(
      "These definitions explain individual words. The note may be describing something uncertain or absent.",
    );
  return [...lines, ...meanings];
}

export const notesPrompt = "Explain the notes";
export const visitPrompt = "Questions for my visit";
export const safetyMessage =
  "I can explain medical words, but I can’t diagnose a condition, interpret a result or recommend treatment. Please check with a clinician or pharmacist.";
export const unknownMessage =
  "I can’t explain that reliably from this entry. Try a single medical term or ask the clinician who wrote the record.";

// A local answer is always available for supported terms and guided questions.
// Only a wording question without a match should need a language model.
export function answerQuestion(
  record: RecordText,
  question: string,
): string[] | undefined {
  const q = question.trim();
  if (
    q === visitPrompt ||
    /\b(ask|questions? for)\b.*\b(doctor|clinician|visit|appointment|pharmacist)\b/i.test(
      q,
    )
  )
    return questions[record.group];
  if (
    /\b(should|must|dose|dosage|prescribe|recommend|treat|treatment|cure|dangerous|risk|normal|safe|diagnose|do i have|can i|how much|how many|stop taking|start taking)\b/i.test(
      q,
    )
  )
    return [safetyMessage];
  if (
    q === notesPrompt ||
    /^(?:explain |what (?:does|do) )?(?:the |my |these )?(?:notes?|status)(?: mean)?\??$/i.test(
      q,
    )
  ) {
    const lines = explainNotes(record);
    return lines.length ? lines : undefined;
  }
  if (
    /^(?:explain (?:this|the) (?:record|entry)|what does this mean|what is this)\??$/i.test(
      q,
    )
  )
    return overview(record);
  if (record.group === "Procedures" && /\b(when|date)\b/i.test(q))
    return [
      record.procedureDate
        ? "The date on this procedure record is " + record.procedureDate + "."
        : "This entry has no procedure date.",
    ];
  const meanings = terms(q);
  return meanings.length ? meanings : undefined;
}
