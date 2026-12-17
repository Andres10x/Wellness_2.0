type Relative = { id: string; role: string; parents: string[] };

// A relative may have a role but no recorded parent links.
function roleLevel(role: string) {
  if (/^great-grand/i.test(role)) return /child/i.test(role) ? 3 : -3;
  if (/^grand/i.test(role)) return /child|daughter|son/i.test(role) ? 2 : -2;
  if (/mother|father|parent|^aunt$|^uncle$/i.test(role)) return -1;
  if (/daughter|son$|child|^niece$|^nephew$/i.test(role)) return 1;
  return 0;
}

export function generationRows<T extends Relative>(members: T[]) {
  const links = new Map(members.map((m) => [m.id, new Map<string, number>()]));
  for (const child of members) {
    for (const parent of child.parents) {
      if (!links.has(parent)) continue;
      links.get(parent)!.set(child.id, 1);
      links.get(child.id)!.set(parent, -1);
    }
  }
  const self = members.find((m) => m.role === "You") ?? members[0];
  const levels = new Map<string, number>();
  const branches: string[][] = [];
  // Traverse both ways, starting with You, then any disconnected families.
  for (const root of [self, ...members]) {
    if (!root || levels.has(root.id)) continue;
    levels.set(root.id, root === self ? 0 : roleLevel(root.role));
    const queue = [root.id];
    if (root !== self) branches.push(queue);
    for (const id of queue) {
      for (const [next, offset] of links.get(id)!) {
        if (levels.has(next)) continue;
        levels.set(next, levels.get(id)! + offset);
        queue.push(next);
      }
    }
  }
  const rows = new Map<number, T[]>();
  for (const m of members) {
    const level = levels.get(m.id)!;
    if (!rows.has(level)) rows.set(level, []);
    rows.get(level)!.push(m);
  }
  // Connect each detached branch visually, without inventing a parent record.
  const roles = new Map(members.map((m) => [m.id, m.role]));
  const relatives = branches.map((ids) => {
    const id = ids.reduce((a, b) =>
      Math.abs(levels.get(a)!) <= Math.abs(levels.get(b)!) ? a : b,
    );
    return { id, level: levels.get(id)!, role: roles.get(id) };
  });
  return { self, relatives, rows: [...rows].sort(([a], [b]) => a - b) };
}

type Point = { x: number; y: number };

// Both sides of an invitation use the same spacing and collision rules. Place
// saved cards first so newly added family members never displace them.
export function treeLayout<T extends Relative>(
  members: T[],
  saved: ReadonlyMap<string, Point>,
  mobile: boolean,
  flipped = false,
) {
  const graph = generationRows(members);
  const positions = new Map<string, Point>();
  const occupied = [...saved.values()];
  for (const [level, row] of graph.rows) {
    const origin = level === 0 ? row.indexOf(graph.self) : (row.length - 1) / 2;
    const spacing = level === -1 && row.length === 2 ? 384 : 192;
    const y = level * (flipped ? -1 : 1) * (mobile ? 280 : 223);
    row.forEach(({ id }, index) => {
      const existing = saved.get(id);
      if (existing) {
        positions.set(id, { ...existing });
        return;
      }
      let x = (index - origin) * spacing;
      while (
        occupied.some((p) => Math.abs(p.x - x) < 180 && Math.abs(p.y - y) < 180)
      )
        x += 192;
      const point = { x, y };
      occupied.push(point);
      positions.set(id, point);
    });
  }
  return { ...graph, positions };
}
