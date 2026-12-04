/** Integer share of a damage budget, distributed without rounding drift. */
export function damageShare(total, count, index) {
  const value = Number.isFinite(Number(total)) ? Math.max(0, Math.round(Number(total))) : 0;
  const parts = Math.max(1, Math.floor(Number(count) || 1));
  const i = Math.floor(Number(index));
  if (!Number.isFinite(i) || i < 0 || i >= parts) return 0;
  return Math.round(value * (i + 1) / parts) - Math.round(value * i / parts);
}
