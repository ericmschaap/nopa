// "How did it go?" (#42): pure helpers, no React Native imports.

/** "Anna was with Sam today", "Anna and Ben were with Sam today". Only backers, never who wasn't. */
export function backersLine(names: string[], athlete: string): string {
  if (names.length === 0) return '';
  const who = names.length === 1 ? names[0]
    : names.length <= 3 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
      : `${names.slice(0, 2).join(', ')} and ${names.length - 2} others`;
  return `${who} ${names.length === 1 ? 'was' : 'were'} with ${athlete || 'you'} today`;
}

/** The size to shrink a photo to: the long side at most `max` pixels, never enlarged. */
export function fitWithin(width: number, height: number, max = 1280): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
