/* 主播快卡：站在主播角度，把這場最能直接念給觀眾聽的句子排在最上面。
   每句都標「事實／計算／推測」，可以單句複製或全部複製。
   沒有即時比分的聯賽（FIBA、亞洲聯賽），可以手動輸入比分與剩餘時間，馬上算出現場口播。 */

const AN_TAG = { 事實: "fact", 計算: "calc", 推測: "guess", 互動: "ask" };

/* 依開賽時間（台北）決定「今天上午／中午／下午／今晚」 */
function anWhen(m) {
  const d = new Date(m.kickoff || m.date || Date.now());
  const hr = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Taipei" }).format(d)) % 24;
  const part = hr < 11 ? "上午" : hr < 14 ? "中午" : hr < 18 ? "下午" : "晚上";
  const ymd = (x) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(x);
  const today = ymd(new Date());
  const day = ymd(d);
  if (day === today) return part === "晚上" ? "今晚" : "今天" + part;
  const tmr = ymd(new Date(Date.now() + 864e5));
  const ytd = ymd(new Date(Date.now() - 864e5));
  if (day === tmr) return part === "晚上" ? "明晚" : "明天" + part;
  if (day === ytd) return part === "晚上" ? "昨晚" : "昨天" + part;
  return `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))} ${part}`;
}
/* 把固定寫死的「今晚」換成實際時段 */
function anFixWhen(text, m) {
  return String(text).replaceAll("今晚", anWhen(m));
}

function anNum(v, d = 1) { return Number.isFinite(v) ? String(Math.round(v * 10 ** d) / 10 ** d) : "–"; }

function anPred(m) {
  if (state.pred && state.pred.id === m.id) return state.pred;
  return typeof loadPrediction === "function" ? loadPrediction(m.id) : null;
}

/* 手動比分（只存在這個分頁） */
function anLiveKey(m) { return "anchor-live:" + m.id; }
function anLiveGet(m) { try { return JSON.parse(sessionStorage.getItem(anLiveKey(m)) || "null"); } catch { return null; } }
function anLiveSet(m, v) { try { sessionStorage.setItem(anLiveKey(m), JSON.stringify(v)); } catch { /* 略過 */ } }

function anBaseLines(m) {
  const H = m.home.name;
  const A = m.away.name;
  const out = [];
  const comp = m.comp || (m.league === "fiba" ? "FIBA 國際賽" : m.league === "cba" ? "CBA" : "");
  out.push(["事實", `${anWhen(m)}${comp ? ` ${comp}` : ""}，${A} 對上 ${H}${m.venue ? `，地點在 ${m.venue.replace(/（.*?）/, "")}` : ""}${m.neutral ? "，中立場地" : ""}。`]);
  if (m.home.record || m.away.record) out.push(["事實", `賽前戰績：${H} ${m.home.record || "–"}、${A} ${m.away.record || "–"}。`]);
  const hs = m.season?.home;
  const as = m.season?.away;
  if (hs && as && Number.isFinite(hs.avgPoints) && Number.isFinite(as.avgPoints)) {
    const nh = hs.avgPoints - hs.avgPointsAgainst;
    const na = as.avgPoints - as.avgPointsAgainst;
    const cmp = Math.abs(nh - na) < 1 ? "兩隊場均淨勝分幾乎一樣，實力很接近" : `場均淨勝分 ${nh > na ? H : A} 較好`;
    const style = hs.avgPoints + hs.avgPointsAgainst > as.avgPoints + as.avgPointsAgainst + 8 ? `，${H} 的比賽節奏比較快` : as.avgPoints + as.avgPointsAgainst > hs.avgPoints + hs.avgPointsAgainst + 8 ? `，${A} 的比賽節奏比較快` : "";
    out.push(["計算", `場均得失分：${H} 得 ${anNum(hs.avgPoints)}、失 ${anNum(hs.avgPointsAgainst)}；${A} 得 ${anNum(as.avgPoints)}、失 ${anNum(as.avgPointsAgainst)}。${cmp}${style}。`]);
  }
  const note = (m.fibaNote || "").split("。").map((s) => s.trim()).filter((s) => s && !/開賽時間|開賽 \d|預測只供參考|季平均取自/.test(s));
  for (const s of note.slice(0, 4)) out.push(["事實", s + "。"]);
  const f = (side) => (m.form || []).find((x) => x.id === m[side].id)?.games || [];
  for (const side of ["home", "away"]) {
    const g = f(side);
    if (g.length >= 2) {
      const w = g.filter((x) => x.result === "W").length;
      out.push(["事實", `${m[side].name} 近 ${g.length} 場（看板有的資料）${w} 勝 ${g.length - w} 敗。`]);
    }
  }
  const p = anPred(m);
  if (p && Number.isFinite(p.mu)) {
    const fav = p.mu >= 0 ? H : A;
    const gap = Math.abs(p.mu);
    const feel = gap < 4 ? "幾乎五五波，最後五分鐘才會分勝負" : gap < 10 ? `${fav} 稍佔上風，但一波流就能翻盤` : `${fav} 實力明顯較好，看對手能不能把比分咬住`;
    out.push(["計算", `看板模型${p.rebuilt ? "（開賽後用賽前資料重建）" : ""}：${fav} 贏約 ${anNum(gap, 0)} 分、總分約 ${anNum(p.muT, 0)}。`]);
    out.push(["推測", `${feel}。`]);
  }
  out.push(["互動", `你覺得誰會贏？${H} 扣 1、${A} 扣 2！`]);
  return out;
}

/* 依手動比分推算現場口播（FIBA 一場 40 分鐘、每節 10 分鐘；其他聯賽沿用 bxElapsed 的長度） */
function anLiveLines(m, v) {
  const H = m.home.name;
  const A = m.away.name;
  if (v.hs === "" || v.as === "" || v.hs == null || v.as == null) return [];
  const hs = Number(v.hs);
  const as = Number(v.as);
  if (!Number.isFinite(hs) || !Number.isFinite(as)) return [];
  const qLen = m.league === "nba" ? 12 : 10;
  const reg = qLen * 4;
  const q = Math.min(4, Math.max(1, Number(v.q) || 1));
  const left = v.min === "" || v.min == null ? NaN : Math.min(qLen, Math.max(0, Number(v.min)));
  const el = Math.max(0.5, (q - 1) * qLen + (Number.isFinite(left) ? qLen - left : 0));
  const rem = Math.max(0, reg - el);
  const out = [];
  const diff = hs - as;
  const lead = diff === 0 ? `雙方 ${hs} 平手` : `${diff > 0 ? H : A} 領先 ${Math.abs(diff)} 分（${H} ${hs}：${as} ${A}）`;
  out.push(["事實", `第 ${q} 節${Number.isFinite(left) ? `剩 ${anNum(left)} 分鐘` : ""}，${lead}。`]);
  const pace = (hs + as) / el * reg;
  out.push(["計算", `照目前節奏，全場總分會在 ${anNum(pace, 0)} 分左右。`]);
  const p = anPred(m);
  if (p && Number.isFinite(p.mu) && Number.isFinite(p.muT)) {
    const fr = rem / reg;
    const w = Math.min(1, el / reg);
    const projT = hs + as + rem * (w * (hs + as) / el + (1 - w) * p.muT / reg);
    const projM = diff + p.mu * fr;
    const ph = (projT + projM) / 2;
    const pa = (projT - projM) / 2;
    const vsPre = (hs + as) / el * reg - p.muT;
    out.push(["計算", `看板推算終場約 ${H} ${anNum(ph, 0)}：${anNum(pa, 0)} ${A}（賽前預估總分 ${anNum(p.muT, 0)}）。`]);
    out.push(["推測", Math.abs(vsPre) < 8 ? "節奏跟賽前預期差不多。" : vsPre > 0 ? "得分比賽前預期快很多，兩邊防守都還沒進入狀況。" : "得分比賽前預期慢，是一場防守戰。"]);
    const preFav = p.mu >= 0 ? H : A;
    const nowFav = diff === 0 ? null : diff > 0 ? H : A;
    if (nowFav && nowFav !== preFav && Math.abs(diff) >= 5) out.push(["推測", `賽前看好 ${preFav}，現在反而是 ${nowFav} 領先，冷門味道出來了！`]);
  }
  if (rem <= 5 && Math.abs(diff) <= 6) out.push(["推測", "最後五分鐘、差距在兩個回合內，每一次進攻都可能決定勝負！"]);
  out.push(["互動", `接下來誰能打出一波流？${H} 扣 1、${A} 扣 2！`]);
  return out;
}

function anList(lines) {
  return h("ul", { class: "anchor-list" }, lines.map(([tag, text]) => {
    const say = text;
    const b = h("button", { class: "anchor-copy", type: "button" }, ui("複製"));
    b.addEventListener("click", () => copyText(say, b));
    return h("li", { class: "anchor-li" },
      h("span", { class: `ca-tag ${AN_TAG[tag] || ""}` }, ui(tag)), " ",
      h("span", { class: "anchor-say" }, ui(say)), " ", b);
  }));
}

function anchorCard(m) {
  if (!m) return null;
  const phase = m.status?.phase;
  const sec = h("section", { class: "panel anchor-card", id: "anchor" }, h("h2", null, ui("🎙️ 主播快卡")));
  const base = anBaseLines(m);
  const liveBox = h("div", { class: "anchor-live" });
  const needManual = m.league && phase !== "pre" && (m.home.score === "" || m.away.score === "");
  let liveLines = [];
  if (needManual) {
    const saved = anLiveGet(m) || {};
    const inp = (k, ph, w) => h("input", { type: "number", inputmode: "decimal", class: "anchor-in", placeholder: ph, value: saved[k] ?? "", style: `width:${w}` , "data-k": k });
    const fields = [inp("hs", `${m.home.name} 分數`, "7.5em"), inp("as", `${m.away.name} 分數`, "7.5em"), inp("q", "第幾節", "4.5em"), inp("min", "本節剩幾分鐘", "7em")];
    const out = h("div");
    const redraw = () => {
      const v = {};
      for (const f of fields) v[f.dataset.k] = f.value;
      anLiveSet(m, v);
      liveLines = anLiveLines(m, v);
      out.replaceChildren(liveLines.length ? anList(liveLines) : h("p", { class: "faint" }, ui("輸入兩隊比分後，這裡會即時產生現場口播。")));
    };
    for (const f of fields) f.addEventListener("input", redraw);
    liveBox.append(h("h3", null, ui("現場比分（手動輸入）")),
      h("p", { class: "faint" }, ui("這個聯賽的來源沒有即時比分。看 Sofascore／FIBA 直播後把比分填進來，口播會馬上更新；只存在這個分頁。")),
      h("div", { class: "anchor-fields" }, fields), out);
    redraw();
  }
  const all = h("button", { class: "anchor-copy all", type: "button" }, ui("全部複製"));
  all.addEventListener("click", () => copyText([...liveLines, ...base].map(([t, s]) => `【${t}】${s}`).join("\n"), all));
  if (needManual) sec.append(liveBox);
  sec.append(h("h3", null, ui(phase === "pre" ? "賽前可以直接念的" : "背景與賽前資料")), anList(base), all,
    h("p", { class: "faint" }, ui("事實：來源查得到；計算：看板用數字算的；推測：看板的判斷，口播時請用「看起來」「可能」帶過。")));
  return sec;
}

/* 主播評分檢查表的資料（籃球） */
function bbHostCheck(m) {
  if (typeof hostCheck !== "function" || !m) return null;
  const H = m.home.name;
  const A = m.away.name;
  const p = anPred(m);
  let fav = "", dog = "", favWhy = "", dogWhy = "";
  if (p && Number.isFinite(p.mu) && Math.abs(p.mu) >= 1) {
    const homeFav = p.mu > 0;
    fav = homeFav ? H : A; dog = homeFav ? A : H;
    const ph = Number.isFinite(p.pHome) ? (homeFav ? p.pHome : 1 - p.pHome) : null;
    favWhy = `看板模型看好贏約 ${anNum(Math.abs(p.mu), 0)} 分${ph ? `、勝率 ${Math.round(ph * 100)}%` : ""}`;
    dogWhy = "籃球一波 10-0 就能翻盤";
  }
  const odds = [];
  if (p && Number.isFinite(p.mu)) {
    odds.push(`看板模型：${p.mu >= 0 ? H : A} 贏約 ${anNum(Math.abs(p.mu), 0)} 分、總分約 ${anNum(p.muT, 0)}（僅供參考）。`);
    if (Number.isFinite(p.line)) odds.push(`盤口讓分 ${H} ${p.line > 0 ? "+" : ""}${p.line}、大小分 ${p.total ?? "–"}；模型跟盤口差 ${anNum(Math.abs(p.mu + p.line), 1)} 分。`);
    else odds.push("這場沒有公開盤口，看板只能給得失分模型；開打後在主播快卡輸入比分，就能看滾盤推算。");
  }
  const ph = m.status?.phase;
  const live = m.status?.state === "in";
  return hostCheck({ sport: "basketball", home: H, away: A, comp: m.comp || "", kickoff: m.kickoff || m.date, venue: (m.venue || "").replace(/（.*?）/, ""),
    phase: ph === "pre" ? "pre" : live ? "live" : "post",
    score: m.home.score !== "" && m.away.score !== "" ? `${H} ${m.home.score}：${m.away.score} ${A}` : "",
    fav, dog, favWhy, dogWhy, odds, next: "" });
}
