// Profiles store a full name. Keep hyphenated surnames intact and skip suffixes.
function surname(name: string) {
  const parts = name.trim().toLowerCase().normalize("NFC").split(/\s+/);
  if (/^(jr|sr|ii|iii|iv|v)\.?$/.test(parts.at(-1) ?? "")) parts.pop();
  if (parts.length < 2) return "";
  return parts
    .at(-1)!
    .replace(/[.,]+$/, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

const pastels = [
  "#dceeff",
  "#ffe6d1",
  "#d6f5e6",
  "#ede2ff",
  "#ffdfeb",
  "#fff1c2",
  "#d4f3f7",
  "#e6f4cc",
  "#ffdfd9",
  "#e1e6ff",
];

export function surnameColours(members: { id: string; name: string }[]) {
  const families = new Map<string, string>();
  const used = new Set<string>();
  const colours = new Map<string, string>();
  for (const member of members) {
    const key = surname(member.name);
    if (!key) continue;
    let colour = families.get(key);
    if (!colour) {
      let hash = 0;
      for (const letter of key)
        hash = (hash * 31 + letter.codePointAt(0)!) >>> 0;
      let index = hash % pastels.length;
      // Resolve collisions in member order so adding a relative keeps existing colours.
      if (used.size < pastels.length) {
        while (used.has(pastels[index])) index = (index + 1) % pastels.length;
        colour = pastels[index];
      } else {
        colour = `hsl(${(families.size * 137.508) % 360} 65% 91%)`;
      }
      families.set(key, colour);
      used.add(colour);
    }
    colours.set(member.id, colour);
  }
  return colours;
}
