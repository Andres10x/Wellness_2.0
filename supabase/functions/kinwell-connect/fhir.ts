import type {
  AllergyIntolerance,
  Condition,
  Immunization,
  MedicationStatement,
  Procedure,
} from "fhir/r4";
import type { RecordText } from "../_shared/recordGuide.ts";

export type SharedEntry = Omit<RecordText, "group" | "detail"> & {
  group: Exclude<RecordText["group"], "Reported cause of death">;
  detail?: string;
};

// Kinwell does not capture vaccination status or date in structured fields.
// Use R4 primitive extensions for missing data, never assume "completed".
const absent = {
  extension: [
    {
      url: "http://hl7.org/fhir/StructureDefinition/data-absent-reason",
      valueCode: "unknown",
    },
  ],
};
type ClinicalResource =
  | Condition
  | Procedure
  | MedicationStatement
  | AllergyIntolerance
  | (Omit<Immunization, "status"> & { _status: typeof absent });

function resource(
  e: SharedEntry,
  patient: { reference: string },
): ClinicalResource {
  const code = { text: e.name };
  const fields = e.detail?.trim() ? { note: [{ text: e.detail }] } : {};
  switch (e.group) {
    case "Conditions":
      return { resourceType: "Condition", subject: patient, code, ...fields };
    case "Medications":
      return {
        resourceType: "MedicationStatement",
        subject: patient,
        status: "unknown",
        medicationCodeableConcept: code,
        ...fields,
      };
    case "Allergies":
      return {
        resourceType: "AllergyIntolerance",
        patient,
        code,
        clinicalStatus: absent,
        ...fields,
      };
    case "Procedures":
      return {
        resourceType: "Procedure",
        subject: patient,
        status: "unknown",
        code,
        ...(e.procedureDate ? { performedDateTime: e.procedureDate } : {}),
        ...fields,
      };
    case "Immunizations":
      return {
        resourceType: "Immunization",
        patient,
        vaccineCode: code,
        _status: absent,
        _occurrenceDateTime: absent,
        ...fields,
      };
  }
}

export function recordBundle(records: SharedEntry[]) {
  const urn = () => "urn:uuid:" + crypto.randomUUID();
  const reference = urn();
  return {
    resourceType: "Bundle",
    type: "collection",
    entry: [
      {
        fullUrl: reference,
        resource: { resourceType: "Patient", id: reference.slice(9) },
      },
      ...records.map((e) => ({
        fullUrl: urn(),
        resource: resource(e, { reference }),
      })),
    ],
  };
}
