/** Time of the last complete "time,price" line. */
export function lastTime(csv) {
  const lines = csv.trim().split('\n');
  for (let i = lines.length - 1; i >= 0; i--) if (/^\d{13},[\d.]+$/.test(lines[i].trim())) return Number(lines[i].split(',')[0]);
  return 0;
}
/** Closed candles only, later than what is already saved. */
export const newRows = (rows, after, now) => rows.filter(([t, p]) => t > after && t + 60e3 <= now && p > 0);

export function parseCandles(csv) {
  return csv.split('\n').filter((l) => /^\d{13},[\d.]+$/.test(l.trim())).map((l) => l.split(',').map(Number));
}
/** Coverage of the minute files. A half-written last line is ignored. */
export function summary(files) {
  const t = files.flatMap((f) => f.split('\n')).flatMap((l) => { try { return [JSON.parse(l).t]; } catch { return []; } });
  if (!t.length) return { count: 0, first: null, last: null, coverage: 0, longestGap: 0 };
  let gap = 0; for (let i = 1; i < t.length; i++) gap = Math.max(gap, Math.round((t[i] - t[i - 1]) / 6e4) - 1);
  const first = t[0], last = t.at(-1);
  return { count: t.length, first, last, coverage: Math.min(1, t.length / (Math.round((last - first) / 6e4) + 1)), longestGap: gap };
}
