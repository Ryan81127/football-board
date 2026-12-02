/* 主播快卡（足球）：把整頁各區的「口播重點」第一句集中到最上面，主播一眼就能挑來念。
   最上面是「現在就能說」的一句（依比賽階段），下面依區塊列出，每句可單獨複製，也能全部複製。
   內容直接取自各區已經寫好的口播重點，所以和下方資料永遠一致；各區載入後會自動補上。 */

const FB_ANCHOR_SKIP = new Set(["anchor", "hostcheck", "kit", "mood", "links"]);
let fbAnchorTimer = 0;
let fbAnchorObs = null;

function fbAnchorRow(tag, label, text) {
  const b = h("button", { class: "anchor-copy", type: "button" }, ui("複製"));
  b.addEventListener("click", () => copyText(text, b));
  return h("li", { class: "anchor-li" },
    tag ? h("span", { class: `anchor-tag ${tag}` }, ui(label)) : null, " ",
    h("span", { class: "anchor-say" }, text), " ", b);
}

/* 從頁面各區的口播重點各取前 1～2 句 */
function fbAnchorCollect() {
  const out = [];
  const seen = new Set();
  const secs = document.querySelectorAll("#app section[id], #app details[id], #app .block[id]");
  for (const sec of secs) {
    if (FB_ANCHOR_SKIP.has(sec.id) || sec.closest("#anchor")) continue;
    const lead = sec.querySelector(".script.lead") || sec.querySelector(".script");
    if (!lead) continue;
    const says = [...lead.querySelectorAll(".say")].map((p) => p.textContent.trim()).filter(Boolean);
    if (!says.length) continue;
    const title = (sec.querySelector("h2")?.textContent || sec.querySelector("summary")?.textContent || "").replace(/[🎙️📊]/gu, "").trim();
    const take = says.filter((s) => !seen.has(s)).slice(0, 2);
    take.forEach((s) => seen.add(s));
    if (take.length) out.push({ id: sec.id, title, says: take });
  }
  return out;
}

function fbAnchorFill() {
  const box = document.getElementById("anchor-collected");
  if (!box) return;
  const groups = fbAnchorCollect();
  const sig = JSON.stringify(groups);
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  if (!groups.length) { box.replaceChildren(h("p", { class: "faint" }, ui("各區資料載入中，口播重點出來後會自動排到這裡。"))); return; }
  box.replaceChildren(...groups.map((g) => h("div", { class: "anchor-group" },
    h("div", { class: "anchor-gk" }, h("a", { href: "#" + g.id, onclick: (event) => {
      if (typeof focusGo === "function" && focusGo(g.id)) { event.preventDefault(); return; }
      const t = document.getElementById(g.id);
      if (t) { event.preventDefault(); t.scrollIntoView({ behavior: "smooth", block: "start" }); }
    } }, ui(g.title || g.id)), " ›"),
    h("ul", { class: "anchor-list" }, g.says.map((s) => fbAnchorRow("", "", s))))));
}

function fbAnchorWatch() {
  const app = document.getElementById("app");
  if (!app) return;
  if (!fbAnchorObs && typeof MutationObserver === "function") {
    fbAnchorObs = new MutationObserver(() => {
      clearTimeout(fbAnchorTimer);
      fbAnchorTimer = setTimeout(fbAnchorFill, 400);
    });
    fbAnchorObs.observe(app, { childList: true, subtree: true });
  }
  setTimeout(fbAnchorFill, 0);
}

function fbAnchorCard(model) {
  if (!model) return null;
  const sec = h("section", { class: "block anchor-card", id: "anchor" }, h("h2", null, ui("🎙️ 主播快卡")));
  const now = [];
  if (typeof bcLines === "function") {
    const l = bcLines(model);
    if (l.quick) now.push(["fact", "現在", l.quick]);
    if (l.next) now.push(["guess", "看點", l.next]);
  }
  const H = typeof bcTeam === "function" ? bcTeam(model, "home") : model.home.name;
  const A = typeof bcTeam === "function" ? bcTeam(model, "away") : model.away.name;
  now.push(["ask", "互動", model.minute.phase === "pre" ? `你覺得誰會贏？${H} 扣 1、平手扣 0、${A} 扣 2！` : `下一球誰會進？${H} 扣 1、${A} 扣 2！`]);
  const all = h("button", { class: "anchor-copy all", type: "button" }, ui("全部複製"));
  all.addEventListener("click", () => {
    const lines = [...sec.querySelectorAll(".anchor-say")].map((x) => x.textContent.trim());
    copyText(lines.join("\n"), all);
  });
  sec.append(
    h("h3", null, ui("現在就能說")),
    h("ul", { class: "anchor-list" }, now.map(([tag, label, text]) => fbAnchorRow(tag, label, text))),
    h("h3", null, ui("各區口播重點（點標題跳到該區看細節）")),
    h("div", { id: "anchor-collected" }, h("p", { class: "faint" }, ui("整理中…"))),
    all,
    h("p", { class: "faint" }, ui("這裡的句子直接取自下方各區的口播重點；各區標的事實／計算／推測與來源，點標題就能看到。")));
  fbAnchorWatch();
  return sec;
}

/* 主播評分檢查表的資料（足球） */
function fbHostCheck(model) {
  if (typeof hostCheck !== "function" || !model) return null;
  const H = typeof bcTeam === "function" ? bcTeam(model, "home") : model.home.name;
  const A = typeof bcTeam === "function" ? bcTeam(model, "away") : model.away.name;
  const ph = model.minute?.phase;
  const done = ph === "ft" || model.minute?.state === "post";
  const data = state.pred && state.pred.id === model.id ? state.pred.data : null;
  const ml = data?.markets?.find((x) => x.id === "ml");
  let fav = "", dog = "", favWhy = "", dogWhy = "";
  if (ml?.rows) {
    const hw = ml.rows.find((r) => r.k === "home")?.p || 0;
    const aw = ml.rows.find((r) => r.k === "away")?.p || 0;
    const pc = (x) => `${Math.round(x * 100)}%`;
    if (Math.abs(hw - aw) >= 0.03) {
      const homeFav = hw > aw;
      fav = homeFav ? H : A; dog = homeFav ? A : H;
      favWhy = `看板模型勝率 ${pc(Math.max(hw, aw))}，比對手高`;
      dogWhy = `模型只給 ${pc(Math.min(hw, aw))}，但足球一球就能改變一切`;
    }
  }
  const odds = (data?.markets || []).filter((x) => ["ml", "ah", "ou"].includes(x.id) && x.lean).map((x) => `${x.title}：${x.lean}（看板模型，僅供參考）。`);
  const l = typeof bcLines === "function" ? bcLines(model) : {};
  return hostCheck({ sport: "football", home: H, away: A, comp: model.leagueName, kickoff: model.kickoff, venue: model.venue,
    phase: ph === "pre" ? "pre" : done ? "post" : "live",
    score: ph === "pre" ? "" : `${H} ${model.home.score ?? 0}：${model.away.score ?? 0} ${A}`,
    fav, dog, favWhy, dogWhy, odds, next: l.next || "" });
}
