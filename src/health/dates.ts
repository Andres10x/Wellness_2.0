export function localDay(d = new Date()) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}

type LifeDates = {
  birthDate?: string;
  deathDate?: string;
  lifeStatus?: string;
  age?: number;
};

// Compare calendar dates directly so time zones cannot shift birthdays.
export function ageOf(person: LifeDates, today = localDay()) {
  const birth = person.birthDate;
  if (!birth) return person.age;
  const end = person.lifeStatus === "Deceased" ? person.deathDate : today;
  if (!end || end < birth) return undefined;
  return (
    Number(end.slice(0, 4)) -
    Number(birth.slice(0, 4)) -
    Number(end.slice(5) < birth.slice(5))
  );
}
export function ageLabel(person: LifeDates) {
  const age = ageOf(person);
  if (!person.birthDate && age !== undefined)
    return (
      (person.lifeStatus === "Deceased" ? "Deceased · " : "") +
      "Recorded age " +
      age
    );
  if (person.lifeStatus === "Deceased")
    return age === undefined ? "Deceased" : "Deceased · Age at death " + age;
  return age === undefined
    ? "Age unknown"
    : age + (age === 1 ? " year old" : " years old");
}
