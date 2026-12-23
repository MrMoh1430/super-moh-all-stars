'use strict';
// Reads the player's own RetroAchievements progress. Unlocking happens inside ports that support it.
const API = 'https://retroachievements.org/API/';
const MARIO = /\b(mario|luigi|yoshi|wario)\b/i;

async function call(fetcher, fn, params) {
  const r = await fetcher(`${API}${fn}.php?${new URLSearchParams(params)}`);
  if (r.status === 401 || r.status === 403) throw new Error('ra_auth');
  if (!r.ok) throw new Error('ra_down');
  return r.json();
}

async function progress({ user, key, fetcher = fetch }) {
  if (!user || !key) throw new Error('ra_auth');
  const rows = [];
  for (let o = 0; o < 2000; o += 500) {
    const j = await call(fetcher, 'API_GetUserCompletionProgress', { u: user, y: key, c: 500, o });
    const list = j.Results || [];
    rows.push(...list);
    if (list.length < 500) break;
  }
  return rows.filter((g) => MARIO.test(g.Title) && !/^~|\[Subset/.test(g.Title)).map((g) => ({
    id: Number(g.GameID), title: String(g.Title), system: String(g.ConsoleName || ''),
    earned: Number(g.NumAwarded) || 0, hard: Number(g.NumAwardedHardcore) || 0, total: Number(g.MaxPossible) || 0
  })).sort((a, b) => b.earned / (b.total || 1) - a.earned / (a.total || 1));
}
// One game's list, newest unlock state included, for the details page and the Home menu.
async function game({ user, key, id, fetcher = fetch }) {
  if (!user || !key) throw new Error('ra_auth');
  const j = await call(fetcher, 'API_GetGameInfoAndUserProgress', { u: user, y: key, g: id });
  return Object.values(j.Achievements || {}).sort((a, b) => a.DisplayOrder - b.DisplayOrder)
    .map((a) => ({ title: String(a.Title), text: String(a.Description), points: Number(a.Points) || 0, done: !!(a.DateEarned || a.DateEarnedHardcore) }));
}
module.exports = { progress, game };
