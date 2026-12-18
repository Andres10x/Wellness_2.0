// Use the same condition names for record entry and plain-language explanations.
const conditions = {
  Asthma:
    "The airways in the lungs can swell and narrow, making it harder to breathe.",
  "Atrial fibrillation":
    "The upper chambers of the heart beat out of rhythm. This can make the pulse feel uneven.",
  "Breast cancer":
    "Some cells in the breast grow out of control and can spread to other parts of the body.",
  "Celiac disease":
    "The immune system reacts to gluten, a protein in wheat, barley and rye. This can damage the small intestine.",
  "Chronic kidney disease":
    "The kidneys have been damaged or have had trouble filtering the blood for at least three months.",
  "Colorectal cancer":
    "This cancer starts in the colon or rectum, the last parts of the digestive tract.",
  "Coronary artery disease":
    "The blood vessels that supply the heart become narrowed or blocked. Less oxygen can reach the heart muscle.",
  Depression:
    "This condition can cause lasting sadness or a loss of interest in everyday activities. It can also affect sleep and energy.",
  Eczema: "A skin condition that can cause dry, itchy, inflamed patches.",
  "High cholesterol":
    "There is more cholesterol, a fatty substance, in the blood than is recommended.",
  Hypertension:
    "This means high blood pressure. Blood pushes against the walls of the arteries with more force than usual over time.",
  Hypothyroidism:
    "The thyroid, a small gland in the neck, makes too little hormone. This can slow down how the body uses energy.",
  Migraine:
    "A condition that can cause attacks of head pain, nausea or sensitivity to light and sound.",
  Osteoarthritis:
    "The tissues in a joint, including the smooth covering on the ends of bones, change over time. This can lead to pain and stiffness.",
  Osteoporosis: "Bones become weaker and more likely to break.",
  Psoriasis:
    "The immune system makes skin cells build up too quickly. This can cause thick, scaly patches.",
  "Rheumatoid arthritis":
    "The immune system attacks the lining of joints, which can cause pain and swelling.",
  Stroke:
    "Part of the brain is injured when its blood supply is blocked or a blood vessel in the brain breaks.",
  "Type 1 diabetes":
    "The immune system damages the cells that make insulin, a hormone that helps sugar move from the blood into cells.",
  "Type 2 diabetes":
    "The body has trouble using insulin and may make too little of it. This can cause sugar to build up in the blood.",
};
export const catalog = Object.keys(conditions);

const terms = {
  ...conditions,
  "Heart attack":
    "Part of the heart muscle is damaged when it cannot get enough blood.",
  "Lung cancer": "A cancer that starts in the lungs.",
  "Pancreatic cancer":
    "A cancer that starts in the pancreas, an organ that helps digest food and control blood sugar.",
  Pneumonia:
    "An infection that can fill the tiny air sacs in the lungs with fluid.",
  "Heart failure":
    "The heart has trouble filling with blood or pumping enough blood for the body. It does not mean the heart has stopped.",
  Diabetes:
    "A condition in which the amount of sugar in the blood is too high.",
  Hyperlipidaemia:
    "There are high levels of fats, such as cholesterol or triglycerides, in the blood.",
  "Heat stroke":
    "The body becomes dangerously hot and cannot cool itself. It is a medical emergency.",
  "Pulmonary hypertension":
    "Blood pressure is high in the blood vessels that carry blood to the lungs.",
  Anaemia:
    "The blood has too few healthy red blood cells or too little of the protein that carries oxygen.",
  Albuterol:
    "A medicine that relaxes muscles around the airways so air can move more easily. It is also called salbutamol.",
  Metformin:
    "A medicine that helps lower blood sugar by reducing the sugar the liver releases and helping the body use insulin.",
  Atorvastatin:
    "A medicine that helps lower cholesterol by reducing how much the liver makes.",
  Lisinopril:
    "A medicine that relaxes blood vessels and can lower blood pressure.",
  Amoxicillin:
    "An antibiotic in the penicillin family used to treat certain bacterial infections.",
  Penicillin:
    "A type of antibiotic used to treat certain bacterial infections.",
  Pollen:
    "Tiny grains released by plants that can trigger an allergic reaction.",
  Anaphylaxis:
    "A severe allergic reaction that can affect breathing or blood flow. It is a medical emergency.",
  Influenza:
    "Also known as the flu, this is a viral infection of the nose, throat and sometimes the lungs.",
  Tdap: "A vaccine that helps protect against tetanus, diphtheria and whooping cough.",
  MMR: "A vaccine that helps protect against measles, mumps and rubella.",
  Hysterectomy:
    "Surgery to remove the uterus (womb). The name alone does not say whether the ovaries were removed.",
  "Total hysterectomy":
    "Surgery to remove the uterus (womb) and cervix. This term alone does not say whether the ovaries were removed.",
  "Caesarean section":
    "Surgery to deliver a baby through cuts in the abdomen and uterus.",
  Appendectomy:
    "Surgery to remove the appendix, a small pouch attached to the large intestine.",
  Cholecystectomy:
    "Surgery to remove the gallbladder, a small organ that stores a digestive fluid called bile.",
  Colonoscopy:
    "An exam that uses a thin, flexible camera to look inside the large intestine.",
  Biopsy:
    "A small sample of cells or tissue is taken and examined. The word alone does not give the result.",
  Laparoscopic: "The surgeon uses a camera and tools through small cuts.",
  Ultrasound:
    "A scan that uses sound waves to make pictures of the inside of the body.",
  MRI: "Magnetic resonance imaging uses a strong magnet and radio waves to make detailed pictures inside the body.",
  "CT scan":
    "A scan that combines X-rays to make detailed pictures inside the body.",
  ECG: "An electrocardiogram records the electrical signals that control the heartbeat.",
  CBC: "A complete blood count measures red blood cells, white blood cells and platelets.",
  HbA1c:
    "A blood test that gives an idea of average blood sugar over the past two to three months.",
  LDL: "A particle that carries cholesterol in the blood. High levels can lead to buildup in the arteries.",
  HDL: "A particle that carries cholesterol back to the liver, where the body can remove it.",
  BP: "Blood pressure is the force of blood against the walls of the arteries.",
  eGFR: "A number that estimates how well the kidneys filter waste from the blood.",
  Benign: "When describing a growth, this usually means it is not cancer.",
  Malignant: "When describing a tumour, this means cancerous.",
  Bilateral: "On both sides of the body.",
  Chronic:
    "Lasting a long time. This word alone does not say how severe something is.",
  Acute: "Often means something started suddenly or lasts a short time.",
  "Rule out":
    "A possible cause is being checked. This is not a confirmed diagnosis.",
  "No evidence of":
    "The test or exam did not find signs of what follows this phrase.",
  "Family history":
    "A relative was reported to have a health issue. This does not confirm a diagnosis for anyone else.",
  "History of":
    "This describes something recorded in the past. It may or may not still be present.",
  "Status post": "This means after an event or procedure.",
  "As needed":
    "This describes something used only when needed. It does not specify a safe dose.",
  Unremarkable:
    "The person writing the report did not see anything unusual in the part being described.",
  Pending: "The result or decision is not available yet.",
  "Follow-up": "Another visit or check to see how things are going.",
};

const aliases: Record<string, keyof typeof terms> = {
  HTN: "Hypertension",
  "high blood pressure": "Hypertension",
  AFib: "Atrial fibrillation",
  "atrial fib": "Atrial fibrillation",
  CKD: "Chronic kidney disease",
  "coeliac disease": "Celiac disease",
  hyperlipidemia: "Hyperlipidaemia",
  T1DM: "Type 1 diabetes",
  T2DM: "Type 2 diabetes",
  "type II diabetes": "Type 2 diabetes",
  "myocardial infarction": "Heart attack",
  "cerebrovascular accident": "Stroke",
  anemia: "Anaemia",
  "albuterol inhaler": "Albuterol",
  salbutamol: "Albuterol",
  flu: "Influenza",
  EKG: "ECG",
  A1C: "HbA1c",
  "complete blood count": "CBC",
  electrocardiogram: "ECG",
  "r/o": "Rule out",
  "s/p": "Status post",
  "hx of": "History of",
  FHx: "Family history",
  PRN: "As needed",
  "c-section": "Caesarean section",
  "cesarean section": "Caesarean section",
  "follow up": "Follow-up",
};

const normalise = (text: string) =>
  text
    .toLowerCase()
    .replace(/[‐‑–-]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
const lookup = new Map<string, keyof typeof terms>();
for (const name of Object.keys(terms) as (keyof typeof terms)[])
  lookup.set(normalise(name), name);
for (const [alias, name] of Object.entries(aliases))
  lookup.set(normalise(alias), name);

// Only static dictionary keys are used in the pattern. Prefer whole phrases
// over a shorter term within them, such as "diabetes" in "type 1 diabetes".
const pattern = new RegExp(
  "\\b(?:" +
    [...lookup.keys()].sort((a, b) => b.length - a.length).join("|") +
    ")\\b",
  "g",
);
export function definitions(text: string) {
  const found = new Map<string, string>();
  for (const match of normalise(text).matchAll(pattern)) {
    const term = lookup.get(match[0])!;
    found.set(term, terms[term]);
  }
  return Array.from(found, ([term, meaning]) => ({ term, meaning }));
}
