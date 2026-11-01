/**
 * How many classes in a row a student must attend to reach the threshold,
 * or how many they can still miss and stay at or above it. Excused classes are already out of `total`.
 */
export function outlook(present: number, total: number, threshold: number): { need: number; canMiss: number } {
  if (total <= 0 || threshold <= 0) return { need: 0, canMiss: 0 };
  const t = threshold / 100;
  if (present / total >= t) {
    // largest m with present / (total + m) >= t
    return { need: 0, canMiss: Math.max(0, Math.floor(present / t - total + 1e-9)) };
  }
  if (t >= 1) return { need: Infinity, canMiss: 0 };
  // smallest n with (present + n) / (total + n) >= t
  return { need: Math.ceil((t * total - present) / (1 - t) - 1e-9), canMiss: 0 };
}

export function outlookText(present: number, total: number, threshold: number) {
  const { need, canMiss } = outlook(present, total, threshold);
  if (total === 0) return '';
  if (need === Infinity) return `A ${threshold}% goal needs every class.`;
  if (need > 0) return `Attend the next ${need} class${need === 1 ? '' : 'es'} to reach ${threshold}%.`;
  if (canMiss > 0) return `You can miss ${canMiss} more class${canMiss === 1 ? '' : 'es'} and stay at ${threshold}%.`;
  return `You are right at ${threshold}%. Missing the next class drops you below.`;
}
