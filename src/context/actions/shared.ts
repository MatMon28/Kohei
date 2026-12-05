export const upsert = <T extends { id: string }>(list: T[], item: T): T[] =>
  (list.some((entry) => entry.id === item.id) ? list.map((entry) => (entry.id === item.id ? item : entry)) : [...list, item]);

export const removeById = <T extends { id: string }>(list: T[], id: string): T[] =>
  list.filter((entry) => entry.id !== id);

export const appendIfMissing = <T extends { id: string }>(list: T[], item: T): T[] =>
  (list.some((entry) => entry.id === item.id) ? list : [...list, item]);
