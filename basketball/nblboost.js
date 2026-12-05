/* ESPN 聯賽（NBL 等）資料補強：
   1. ESPN 的比賽摘要沒有本季平均時，改用球隊賽程的逐場比分自己算（本季場均得失分、主客場戰績）。
   2. ESPN 沒開盤口時，可以手動輸入 Sportsbet／TAB 等平台的讓分與大小分，模型會拿來對照。
   3. 提供其他平台的連結（官方數據、盤口），方便主播交叉確認。 */

const seasonCache = new Map();

function schedScore(c) {
  const s = c?.score;
  const v = typeof s === "object" ? (s?.value ?? s?.displayValue) : s;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

async function loadEspnSeason(teamId, kickoff) {
  const key = `${espnLeague()}:${teamId}`;
  if (seasonCache.has(key)) return;
  seasonCache.set(key, { status: "loading" });
  try {
    const sc = await fetchJson(`${espnApi()}/teams/${teamId}/schedule`, new AbortController().signal);
    const kick = new Date(kickoff || Date.now()).getTime();
    const games = [];
    for (const e of sc.events || []) {
      const comp = e.competitions?.[0];
      if (!comp?.status?.type?.completed) continue;
      if (e.seasonType?.type && e.seasonType.type !== 2) continue;
      if (new Date(e.date).getTime() >= kick - 3600000) continue;
      const mine = comp.competitors?.find((c) => String(c.team?.id || c.id) === String(teamId));
      const opp = comp.competitors?.find((c) => c !== mine);
      const pf = schedScore(mine);
      const pa = schedScore(opp);
      if (pf == null || pa == null || pf + pa < 60) continue;
      games.push({ pf, pa, home: mine.homeAway === "home", date: e.date });
    }
    if (!games.length) { seasonCache.set(key, { status: "none" }); return; }
    const n = games.length;
    const sum = (f) => games.reduce((a, g) => a + f(g), 0);
    const hm = games.filter((g) => g.home);
    const aw = games.filter((g) => !g.home);
    const rec = (list) => `${list.filter((g) => g.pf > g.pa).length}-${list.filter((g) => g.pf < g.pa).length}`;
    seasonCache.set(key, {
      status: "ok",
      gp: n,
      avgPoints: Math.round(sum((g) => g.pf) / n * 10) / 10,
      avgPointsAgainst: Math.round(sum((g) => g.pa) / n * 10) / 10,
      record: rec(games),
      homeRec: rec(hm),
      awayRec: rec(aw),
      src: `ESPN 賽程逐場比分計算（${n} 場）`
    });
  } catch {
    seasonCache.set(key, { status: "none" });
  }
  maybeRender({ soft: true });
}

/* 每次畫面前呼叫：ESPN 沒給本季平均時，用自己算的補上 */
function espnSeasonFill(m) {
  if (!m || m.league || typeof isEspnLeague !== "function" || !isEspnLeague()) return;
  for (const side of ["home", "away"]) {
    if (typeof teamAvg === "function" && teamAvg(m, side)) continue;
    const c = seasonCache.get(`${espnLeague()}:${m[side].id}`);
    if (!c) { loadEspnSeason(m[side].id, m.kickoff || m.date); continue; }
    if (c.status !== "ok") continue;
    m.season = m.season || {};
    m.season[side] = { ...(m.season[side] || {}), avgPoints: c.avgPoints, avgPointsAgainst: c.avgPointsAgainst, src: c.src, gp: c.gp };
    if (!m[side].record) m[side].record = c.record;
    if (!m[side].split) m[side].split = side === "home" ? c.homeRec : c.awayRec;
    m.seasonComputed = true;
  }
}

/* ---------- 手動盤口 ---------- */
function moddsKey(id) { return "bb-manual-odds:" + id; }
const moddsMem = new Map();
function moddsGet(id) { try { const v = localStorage.getItem(moddsKey(id)); if (v) return JSON.parse(v); } catch { /* 用記憶體 */ } return moddsMem.get(id) || null; }
function moddsSet(id, v) { v ? moddsMem.set(id, v) : moddsMem.delete(id); try { v ? localStorage.setItem(moddsKey(id), JSON.stringify(v)) : localStorage.removeItem(moddsKey(id)); } catch { /* 只存在這個分頁 */ } }

function moddsApply(m) {
  if (!m || (m.odds && !m.oddsManual)) return;
  const v = moddsGet(m.id);
  if (!v || !Number.isFinite(Number(v.spread)) && !Number.isFinite(Number(v.total))) { if (m.oddsManual) { m.odds = null; m.oddsManual = null; } return; }
  const sp = Number(v.spread);
  const tt = Number(v.total);
  const side = (line) => ({ pre: Number.isFinite(line) ? { line } : null, open: null });
  m.odds = {
    provider: `手動輸入（${v.src || "其他平台"}）`,
    spread: { home: side(Number.isFinite(sp) ? sp : NaN), away: side(Number.isFinite(sp) ? -sp : NaN) },
    total: { over: side(Number.isFinite(tt) ? tt : NaN), under: side(Number.isFinite(tt) ? tt : NaN) },
    moneyline: { home: { pre: null, open: null }, away: { pre: null, open: null } }
  };
  m.oddsManual = v;
  m.oddsProvider = `手動輸入（${v.src || "其他平台"}）`;
}

function otherLinks(m) {
  const lg = m.league || (typeof espnLeague === "function" ? espnLeague() : "nba");
  if (lg === "nbl") return [
    ["NBL 官方賽程數據", "https://www.nbl.com.au/fixtures"],
    ["Sportsbet NBL 盤口", "https://www.sportsbet.com.au/betting/basketball-aus-other/australian-nbl"],
    ["TAB NBL 盤口", "https://www.tab.com.au/sports/betting/Basketball/competitions/NBL"],
    ["Flashscore NBL", "https://www.flashscore.com/basketball/australia/nbl/"]
  ];
  if (lg === "cba") return [["CBA 官方", "https://www.cbaleague.com/"], ["Flashscore CBA", "https://www.flashscore.com/basketball/china/cba/"]];
  if (lg === "fiba") return [["FIBA 官網", "https://www.fiba.basketball/en"], ["Flashscore FIBA", "https://www.flashscore.com/basketball/world/"]];
  if (lg === "wnbl") return [["WNBL 官方", "https://www.basketball.com.au/schedule/wnbl"], ["Sportsbet WNBL", "https://www.sportsbet.com.au/betting/basketball-aus-other"]];
  return [];
}

function manualOddsBox(m) {
  if (m.odds && !m.oddsManual) return null;
  const v = moddsGet(m.id) || {};
  const H = m.home.name;
  const inp = (k, ph) => h("input", { type: "text", inputmode: "decimal", class: "anchor-in", placeholder: ph, value: v[k] ?? "", "data-k": k, style: "width:9em" });
  const f = [inp("spread", `${H} 讓分（例 -4.5）`), inp("total", "大小分（例 172.5）"), h("input", { type: "text", class: "anchor-in", placeholder: "來源（例 Sportsbet）", value: v.src ?? "", "data-k": "src", style: "width:10em" })];
  const save = h("button", { class: "anchor-copy all", type: "button" }, ui("套用盤口"));
  const clear = h("button", { class: "anchor-copy", type: "button" }, ui("清除"));
  save.addEventListener("click", () => {
    const o = {};
    for (const el of f) o[el.dataset.k] = el.value.trim();
    if (!o.spread && !o.total) return;
    moddsSet(m.id, o);
    state.pred = null;
    maybeRender({ soft: true });
  });
  clear.addEventListener("click", () => { moddsSet(m.id, null); m.odds = null; m.oddsManual = null; state.pred = null; maybeRender({ soft: true }); });
  const links = otherLinks(m);
  return h("div", { class: "manual-odds" },
    h("h3", null, ui(m.oddsManual ? `盤口（手動輸入：${m.oddsManual.src || "其他平台"}）` : "ESPN 沒有盤口：手動輸入其他平台的盤口")),
    h("p", { class: "faint" }, ui("到下面任一平台看這場的讓分（主隊）和大小分，填進來按「套用盤口」，預測會改成「模型 vs 盤口」對照。只存在這台裝置。")),
    h("div", { class: "anchor-fields" }, f), save, " ", clear,
    links.length ? h("p", null, ...links.flatMap(([t, u], i) => [i ? "｜" : "", h("a", { href: u, target: "_blank", rel: "noopener" }, ui(t))])) : null);
}
