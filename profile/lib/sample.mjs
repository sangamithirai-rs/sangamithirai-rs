// Sample data, used ONLY when profile/data/github.json does not exist. Every card that uses it says "Sample data".
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function sampleData(today = new Date()) {
  const rnd = mulberry32(2029);
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  // 53 weeks, weeks start on Sunday, ending with the week that contains today
  const start = new Date(end); start.setUTCDate(end.getUTCDate() - end.getUTCDay() - 52 * 7);
  const days = [];
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const wk = d.getUTCDay() === 0 || d.getUTCDay() === 6;
    const burst = Math.sin(d.getTime() / 8.64e7 / 21) > 0.2;
    let c = rnd() < (burst ? 0.78 : 0.34) ? Math.ceil(rnd() * (burst ? 9 : 4)) : 0;
    if (wk && rnd() < 0.4) c = 0;
    days.push({ date: d.toISOString().slice(0, 10), count: c });
  }
  return {
    sample: true,
    login: "sample",
    totals: { commits: 240, pullRequests: 18, issues: 7, stars: 6, repos: 12 },
    contributions: { total: days.reduce((a, d) => a + d.count, 0), days },
    languages: [
      { name: "TypeScript", size: 520 }, { name: "Python", size: 190 }, { name: "JavaScript", size: 140 },
      { name: "CSS", size: 90 }, { name: "HTML", size: 60 },
    ],
    repos: [],
  };
}
