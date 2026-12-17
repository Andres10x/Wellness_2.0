// Ignore suffixes and keep a hyphenated surname together.
export function surnameParts(name: string) {
  const parts = name.trim().split(/\s+/);
  if (/^(jr|sr|ii|iii|iv|v)\.?$/i.test(parts.at(-1) ?? "")) parts.pop();
  return parts
    .slice(1)
    .slice(-2)
    .map((part) => part.replace(/[.,]+$/, ""));
}

function keyOf(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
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

export function surnameColours(
  members: { id: string; name: string; surnameCount?: 1 | 2 }[],
) {
  const families = new Map<string, string>();
  const used = new Set<string>();
  const colours = new Map<string, string>();
  function colourFor(key: string) {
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
    return colour;
  }
  const names = members.map((member) => ({
    member,
    parts: surnameParts(member.name).map(keyOf),
  }));
  // Allocate existing last-name colours first so a split never displaces them.
  for (const { parts } of names) {
    const last = parts.at(-1);
    if (last) colourFor(last);
  }
  for (const { member, parts } of names) {
    if (member.surnameCount === 2 && parts.length === 2 && parts[0])
      colourFor(parts[0]);
  }
  for (const { member, parts } of names) {
    const right = families.get(parts.at(-1) ?? "");
    if (!right) continue;
    // In automatic mode only split when the preceding word is a known surname.
    const left =
      parts.length === 2 && member.surnameCount !== 1
        ? families.get(parts[0])
        : undefined;
    colours.set(
      member.id,
      left && left !== right
        ? `linear-gradient(90deg, ${left} 50%, ${right} 50%)`
        : right,
    );
  }
  return colours;
}
