/** Saturated enough to read as a cursor, dark enough for white text on top. */
const PALETTE = [
  '#D6336C',
  '#E8590C',
  '#2B8A3E',
  '#1971C2',
  '#7048E8',
  '#0C8599',
  '#A61E4D',
  '#5F3DC4',
];

/** A person keeps the same colour everywhere, for everyone, without storing it. */
export function colorFor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
