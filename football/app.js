let pending = false;

function h(tag, props, ...kids) {
  const node = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "dataset") Object.assign(node.dataset, value);
      else if (key === "text") node.textContent = value;
      else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2), value);
      else if (key === "disabled" || key === "hidden" || key === "open") node[key] = Boolean(value);
      else node.setAttribute(key, value === true ? "" : String(value));
    }
  }
  if (tag === "button" && !node.hasAttribute("type")) node.type = "button";
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    node.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

async function copyText(text, button) {
  const old = button.textContent;
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
    else throw new Error("clipboard");
  } catch {
    const area = h("textarea", { class: "sr" });
    area.value = text;
    document.body.append(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
  button.textContent = "已複製";
  setTimeout(() => {
    button.textContent = old;
  }, 1400);
}

function scriptBlock(lines, label) {
  lines = (lines || []).filter(Boolean);
  if (!lines.length) return null;
  const shown = lines.map((line) => speak(line));
  const button = h("button", { class: "copy" }, ui("複製口播"));
  button.addEventListener("click", () => copyText(shown.join("\n"), button));
  return h("div", { class: "script" },
    h("div", { class: "script-k" }, ui(label || "口播")),
    shown.map((line) => h("p", { class: "say" }, line)),
    button
  );
}

function logoNode(src, abbr) {
  const wrap = h("span", { class: "logo" });
  if (!src) {
    wrap.append(h("span", { class: "abbr" }, abbr || "隊"));
    return wrap;
  }
  const img = h("img", { alt: "", src });
  img.addEventListener("error", () => {
    wrap.replaceChildren(h("span", { class: "abbr" }, abbr || "隊"));
  });
  wrap.append(img);
  return wrap;
}

function footer() {
  const lg = new URLSearchParams(location.search).get("league");
  const note = {
    "uae.1": "資料來源：阿聯酋職業聯賽官方賽程快照（2026-11-17 18:20），比分不會自動更新，請說「更新阿聯酋超」重抓。其他聯賽來自 ESPN。時間為台北時間。",
    "jpn.w.1": "資料來源：WE 聯賽（日女職）賽程快照（ESPN 沒有收錄，只放已查證的場次），比分不會自動更新，請說「更新日女職」重抓。其他聯賽來自 ESPN。時間為台北時間。",
    "idn.1": "資料來源：印尼超賽程快照（ESPN 沒有收錄，只放已查證的場次），比分不會自動更新，請說「更新印尼超」重抓。其他聯賽來自 ESPN。時間為台北時間。",
    "idn.2": "資料來源：印尼甲賽程快照（ESPN 沒有收錄，只放已查證的場次），比分不會自動更新，請說「更新印尼甲」重抓。其他聯賽來自 ESPN。時間為台北時間。",
    "chn.cup": "資料來源：中國足協盃賽程快照（中國足協官方通知；ESPN 沒有收錄）。比分不會自動更新。",
    "jpn.emperor": "資料來源：天皇盃賽程快照（日本足協公布賽程、J 聯賽官網；ESPN 沒有收錄），比分不會自動更新，請說「更新天皇盃」重抓。其他聯賽來自 ESPN。時間為台北時間。",
    "kor.1": "資料來源：韓K聯賽程快照（ESPN 沒有收錄，只放已查證的場次），比分不會自動更新，請說「更新韓K聯」重抓。其他聯賽來自 ESPN。時間為台北時間。"
  }[lg];
  return h("footer", { class: "foot" }, ui(note || "資料來源：ESPN。時間為台北時間。口播只依畫面上的數據，預測句會標明「以目前數據來看」。"));
}

function errorBox(retry) {
  return h("div", { class: "error-box" },
    h("p", null, "資料暫時無法取得"),
    h("button", { class: "retry", onclick: retry }, "重試")
  );
}

function setProgress(text) {
  const node = document.getElementById("progress");
  if (node) node.textContent = text;
}

function maybeRender(options) {
  const soft = !!options?.soft;
  const sel = document.getSelection?.();
  const app = document.getElementById("app");
  const selecting = sel && !sel.isCollapsed && app && app.contains(sel.anchorNode);
  const typing = document.activeElement && ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName);
  if (soft && (selecting || typing)) {
    pending = true;
    const stamp = document.getElementById("updated");
    const when = state.model ? state.summaryLoadedAt : state.scheduleLoadedAt;
    if (stamp && when) stamp.textContent = "更新於 " + taipeiClock(new Date(when));
    return;
  }
  pending = false;
  const y = soft ? window.scrollY : 0;
  /* 重新渲染時保留使用者手動展開／收合的段落 */
  const folds = soft ? [...document.querySelectorAll("details[data-k]")].map((d) => [d.dataset.k, d.open]) : [];
  render();
  for (const [k, open] of folds) { const d = document.querySelector(`details[data-k="${CSS.escape(k)}"]`); if (d) d.open = open; }
  window.scrollTo(0, y);
}

function render() {
  const route = readRoute();
  if (!route.event) {
    state.filter = route.filter || "all";
    state.day = route.day || "";
    state.tab = ["live", "pre", "post"].includes(route.tab) ? route.tab : "all";
  }
  const app = document.getElementById("app");
  app.replaceChildren();
  try {
    if (route.event && route.league) renderMatch(app, route);
    else renderSchedule(app);
  } catch (err) {
    console.error(err);
    app.append(h("div", { class: "wrap" }, errorBox(() => location.reload())), footer());
  }
  centerDateStrip();
}

function centerDateStrip() {
  const strip = document.querySelector(".datestrip");
  const btn = strip?.querySelector('[aria-pressed="true"]');
  if (!strip || !btn) return;
  strip.scrollLeft = btn.offsetLeft - strip.clientWidth / 2 + btn.clientWidth / 2;
}

function langToggle() {
  const go = (next) => {
    if (locale() === next) return;
    setLocale(next);
    relabelNames();
    maybeRender({ soft: true });
  };
  return h("div", { class: "langbar", role: "group", "aria-label": "用語" },
    h("button", { class: "chip", "aria-pressed": String(locale() === "tw"), onclick: () => go("tw") }, "台灣用語"),
    h("button", { class: "chip", "aria-pressed": String(locale() === "cn"), onclick: () => go("cn") }, "大陆用语")
  );
}

function headerBar(title, sub, actions, extra) {
  return h("header", { class: extra ? "top compact" : "top" },
    h("div", { class: "top-row" },
      h("div", { class: "brand" }, h("h1", null, ui(title)), sub ? h("p", { class: "sub", id: "updated" }, ui(sub)) : null),
      h("div", { class: "top-actions" }, actions)
    ),
    extra || langToggle()
  );
}

function bucketOf(match) {
  if (match.state === "in") return "live";
  if (match.state === "pre") return "pre";
  return "post";
}

function dayMatches(day, today) {
  const byLeague = state.matches.filter((match) => state.filter === "all" || match.league === state.filter);
  return byLeague.filter((match) => taipeiYmd(match.date) === day || (day === today && match.state === "in"));
}

function setScheduleParams(next) {
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  const filter = next.filter ?? state.filter;
  const day = next.day ?? state.day;
  const tab = next.tab ?? state.tab;
  if (filter && filter !== "all") url.searchParams.set("filter", filter);
  if (day && day !== taipeiYmd(new Date())) url.searchParams.set("day", day);
  if (tab && tab !== "all") url.searchParams.set("tab", tab);
  history.replaceState({}, "", url);
  maybeRender({ soft: false });
}

function dateStrip(bounds, day) {
  const strip = h("div", { class: "datestrip", role: "tablist", "aria-label": "選擇日期" });
  for (const ymd of eachYmd(bounds.start, bounds.end)) {
    const meta = ymdMeta(ymd);
    const list = dayMatches(ymd, bounds.today);
    const live = list.some((match) => match.state === "in");
    let rel = meta.wd;
    if (ymd === bounds.today) rel = "今天";
    else if (ymd === addDays(bounds.today, 1)) rel = "明天";
    else if (ymd === addDays(bounds.today, -1)) rel = "昨天";
    strip.append(h("button", {
      class: ymd === bounds.today ? "day-btn today" : "day-btn",
      role: "tab",
      "aria-pressed": String(ymd === day),
      onclick: () => setScheduleParams({ day: ymd, tab: "all" })
    },
    h("span", { class: "d-rel" }, ui(rel)),
    h("span", { class: "d-num" }, `${meta.m}/${meta.d}`),
    h("span", { class: "d-cnt" }, live ? [h("span", { class: "live-dot" }), String(list.length)] : (list.length ? `${list.length} 場` : "–"))));
  }
  return strip;
}

function statusTabs(groups) {
  const tabs = [
    ["all", "全部", groups.live.length + groups.pre.length + groups.post.length],
    ["live", "進行中", groups.live.length],
    ["pre", "未開賽", groups.pre.length],
    ["post", "已完賽", groups.post.length]
  ];
  return h("div", { class: "status-tabs", role: "toolbar", "aria-label": "比賽狀態" }, tabs.map(([id, label, n]) => h("button", {
    class: `stab ${id}`,
    "aria-pressed": String(state.tab === id),
    onclick: () => {
      setScheduleParams({ tab: id });
      window.scrollTo(0, 0);
    }
  }, id === "live" && n ? h("span", { class: "live-dot" }) : null, ui(label), h("b", null, String(n)))));
}

function renderSchedule(app) {
  clearRail();
  floatingSearch();
  const bounds = windowBounds();
  const day = state.day && state.day >= bounds.start && state.day <= bounds.end ? state.day : bounds.today;
  state.day = day;
  const list = dayMatches(day, bounds.today);
  const groups = {
    live: list.filter((match) => bucketOf(match) === "live").sort(sortMatch),
    pre: list.filter((match) => bucketOf(match) === "pre").sort(sortMatch),
    post: list.filter((match) => bucketOf(match) === "post").sort((a, b) => sortMatch(b, a))
  };
  const sub = state.scheduleLoadedAt ? `更新於 ${taipeiClock(new Date(state.scheduleLoadedAt))}` : "台北時間";
  const refresh = h("button", { class: "icon-btn", id: "refresh", onclick: (e) => manualRefresh(e.currentTarget) }, ui("重新整理"));
  app.append(headerBar("足球轉播看板", sub, [refresh], [dateStrip(bounds, day), statusTabs(groups)]));
  const wrap = h("div", { class: "wrap" });
  if (new URLSearchParams(location.search).get("view") === "history" && typeof historyView === "function") {
    wrap.append(h("nav", { class: "sport-switch" }, h("a", { href: "./" }, "← ", ui("回賽程"))), historyView());
    app.append(wrap, footer());
    app.dataset.view = "history";
    return;
  }
  if (!state.matches.length && !state.scheduleError && !state.scheduleReady) {
    wrap.append(h("p", { class: "muted", id: "progress" }, "載入賽程中…"));
    app.append(wrap, footer());
    app.dataset.view = "schedule";
    return;
  }
  if (state.scheduleError && !state.matches.length) {
    wrap.append(errorBox(() => loadSchedule("full")));
    app.append(wrap, footer());
    return;
  }
  if (state.leagueErrors.length) {
    wrap.append(h("div", { class: "banner" }, `部分聯賽暫時無法取得：${state.leagueErrors.join("、")}。`));
  }
  wrap.append(h("nav", { class: "sport-switch" }, h("a", { href: "./", "aria-current": "page" }, "⚽ ", ui("足球")), h("a", { href: "../basketball/" }, "🏀 ", ui("籃球")), h("a", { href: "?view=history" }, "📊 ", ui("預測歷史")),
    h("a", { href: "https://app.notion.com/p/diamondteam/40c71e16c0258132b8f7ec5751c312b0", target: "_blank", rel: "noopener", title: "Notion：大事件與熱門話題" }, "📒 ", ui("大事件與熱門話題"))));
  wrap.append(chipRow());
  wrap.append(h("div", { class: "day-h" }, dayTitle(day, bounds.today), h("span", { class: "faint" }, ui(" · 台北時間 · 比賽中每 20 秒更新"))));
  const sections = [
    ["live", "進行中", "目前沒有進行中的比賽"],
    ["pre", "未開賽", "這天沒有還沒開始的比賽"],
    ["post", "已完賽", "這天還沒有完賽的比賽"]
  ].filter(([id]) => state.tab === "all" || state.tab === id);
  let shown = 0;
  for (const [id, title, emptyText] of sections) {
    const items = groups[id];
    if (state.tab === "all" && !items.length) continue;
    wrap.append(h("div", { class: "section-h", id: `${id}-section` },
      h("h2", null, id === "live" && items.length ? [h("span", { class: "live-dot" }), " ", ui(title)] : ui(title)),
      h("span", { class: "faint" }, items.length ? `${items.length} 場` : ui(emptyText))
    ));
    items.forEach((match) => wrap.append(matchCard(match)));
    shown += items.length;
  }
  if (!shown) {
    const next = eachYmd(addDays(day, 1), bounds.end).find((ymd) => dayMatches(ymd, bounds.today).length);
    wrap.append(h("div", { class: "empty" },
      ui(state.tab === "all" ? "這天沒有比賽" : "這個分類沒有比賽"),
      next ? h("button", { class: "retry", onclick: () => setScheduleParams({ day: next, tab: "all" }) }, ui(`看 ${dayTitle(next, bounds.today)}`)) : null
    ));
  }
  wrap.append(langToggle());
  app.append(wrap, footer());
  app.dataset.ready = state.scheduleReady ? "1" : "0";
  app.dataset.view = "schedule";
  document.title = "足球轉播看板";
}

function chipRow() {
  const row = h("div", { class: "chips", role: "toolbar", "aria-label": "聯賽篩選" });
  const all = [{ slug: "all", name: "全部聯賽" }, ...LEAGUES];
  for (const league of all) {
    row.append(h("button", {
      class: "chip",
      "aria-pressed": String(state.filter === league.slug),
      onclick: () => setFilter(league.slug)
    }, ui(league.name)));
  }
  /* 澳女聯是籃球，資料放在籃球看板；這裡給一個捷徑直接跳過去 */
  row.append(h("a", { class: "chip", href: "../basketball/?league=wnbl", title: "澳洲女子職業籃球聯賽（WNBL），在籃球看板" }, "🏀 ", ui("澳女聯")));
  return row;
}

function setFilter(slug) {
  state.filter = slug;
  setScheduleParams({ filter: slug });
}

function sortMatch(a, b) {
  const t = new Date(a.date) - new Date(b.date);
  if (t) return t;
  return LEAGUES.findIndex((l) => l.slug === a.league) - LEAGUES.findIndex((l) => l.slug === b.league);
}

function countdown(iso) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "即將開賽";
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${mins} 分鐘後開賽`;
  if (mins < 24 * 60) return `${Math.floor(mins / 60)} 小時 ${mins % 60} 分後開賽`;
  return "";
}

function matchCard(match) {
  const live = match.state === "in";
  const pre = match.state === "pre" || match.clock === "未開賽";
  const card = h("a", {
    class: live ? "match-card live" : pre ? "match-card pre" : "match-card post",
    href: `?league=${encodeURIComponent(match.league)}&event=${encodeURIComponent(match.id)}`
  });
  card.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    openMatch(match.league, match.id);
  });
  const status = h("span", { class: "pill" }, live ? [h("span", { class: "live-dot" }), ui(match.clock)] : ui(match.clock));
  card.append(
    h("div", { class: "card-top" },
      h("span", { class: "pill" }, ui(match.leagueName)),
      h("span", null, `${taipeiYmd(match.date) !== state.day ? shortDate(match.date) + " " : ""}${taipeiHM(match.date)} 台北`),
      status
    ),
    teamLine(match.home, pre),
    teamLine(match.away, pre)
  );
  const oddsLine = scheduleOddsLine(match);
  if (oddsLine) card.append(h("p", { class: "odds-mini" }, ui(oddsLine.includes("獨贏") ? `盤口 ${oddsLine}（主/和/客）` : `盤口 ${oddsLine}`)));
  if (pre) {
    const cd = countdown(match.date);
    card.append(h("p", { class: "card-foot" }, cd ? h("span", { class: "faint" }, ui(cd)) : null, h("span", { class: "go" }, ui("看盤口預測 →"))));
  } else if (!live) {
    card.append(h("p", { class: "card-foot" }, h("span", { class: "go" }, ui("看全場復盤 →"))));
  } else {
    card.append(h("p", { class: "card-foot" }, h("span", { class: "go" }, ui("看即時復盤 →"))));
  }
  return card;
}

function teamLine(team, pre) {
  return h("div", { class: "team-row" },
    h("div", { class: "team-id" }, logoNode(team.logo, team.abbr), h("strong", null, team.name)),
    h("span", { class: "score-side" }, pre ? "–" : (team.score ?? "–"))
  );
}

function renderMatch(app, route) {
  const model = state.model;
  const refresh = h("button", {
    class: state.summaryLoading ? "icon-btn busy" : "icon-btn",
    id: "refresh",
    onclick: (e) => manualRefresh(e.currentTarget)
  }, ui("重新整理"));
  const sub = state.summaryLoadedAt ? `更新於 ${taipeiClock(new Date(state.summaryLoadedAt))}` : "讀取比賽";
  app.append(headerBar(
    model ? `${model.home.name} 對 ${model.away.name}` : "比賽",
    sub,
    [h("button", { class: "back", onclick: () => goSchedule() }, ui("← 賽程")), refresh]
  ));
  const wrap = h("div", { class: "wrap" });
  if (!model && state.summaryLoading) {
    wrap.append(h("p", { class: "muted", id: "progress" }, "載入比賽資料…"));
    app.append(wrap, footer());
    app.dataset.view = "match";
    return;
  }
  if (!model) {
    wrap.append(errorBox(() => loadMatch(route.league, route.event)));
    app.append(wrap, footer());
    app.dataset.view = "match";
    return;
  }
  if (state.summaryStaleError) {
    wrap.append(h("div", { class: "banner" }, "資料暫時無法取得，畫面上是上一次成功的內容。",
      h("button", { class: "retry", onclick: () => loadMatch(route.league, route.event) }, "重試")));
  }
  document.title = `${model.home.name} 對 ${model.away.name}｜足球轉播看板`;
  /* 2.0 分頁：「看板」是原本的完整頁面，其餘分頁各自獨立渲染 */
  const view = typeof v2View === "function" ? v2View() : "board";
  wrap.append(...[typeof stickyBar === "function" ? stickyBar(model) : null, scoreboard(model), typeof kitPanel === "function" ? kitPanel("football", model) : null, typeof valueStrip === "function" && (new URLSearchParams(location.search).get("view") || "board") === "board" ? valueStrip(model) : null, typeof viewTabs === "function" ? viewTabs() : null, typeof situationStrip === "function" ? situationStrip(model) : null, view === "board" && typeof liveCard === "function" ? liveCard(model) : null].filter(Boolean));
  if (view !== "board") {
    if (typeof clearRail === "function") clearRail();
    if (typeof floatingSearch === "function") floatingSearch();
    if (typeof ledgerCapture === "function") ledgerCapture(model);
    if (typeof histRemember === "function") histRemember(model);
    wrap.append(...[v2Render(model, view)].filter(Boolean));
    app.append(wrap, footer());
    app.dataset.ready = "1";
    app.dataset.view = "match";
    return;
  }
  wrap.append(matchNav(model), grokButton(model), moodNowBlock(model));
  const phase = model.minute.phase;
  const pre = phase === "pre";
  const done = phase === "ft" || model.minute.state === "post";
  const hasComm = commRich(model);
  if (typeof ledgerCapture === "function") ledgerCapture(model);
    if (typeof histRemember === "function") histRemember(model);
  if (pre) {
    wrap.append(...[typeof fbAnchorCard === "function" ? fbAnchorCard(model) : null, typeof fbHostCheck === "function" ? fbHostCheck(model) : null, previewBlock(model), previewHomeBlock(model), previewAwayBlock(model), predSection(model), inplayBlock(model), cornerBlock(model), cardsBlock(model), injuryBlock(model), starsBlock(model), typeof subsBlock === "function" ? subsBlock(model) : null, historyBlock(model), coachBlock(model), venueBlock(model), movementBlock(model), formBlock(model), h2hBlock(model), cheatBlock(model), statsBlock(model), formationBlock(model), lineupBlock(model), oddsBlock(model), linksBlock(model), glossaryBlock(model)].filter(Boolean));
  } else if (done) {
    wrap.append(...[typeof fbAnchorCard === "function" ? fbAnchorCard(model) : null, typeof fbHostCheck === "function" ? fbHostCheck(model) : null, recapBlock(model), settleBlock(model), cornerBlock(model), cardsBlock(model), starsBlock(model), typeof subsBlock === "function" ? subsBlock(model) : null, statsBlock(model), timeline(model), hasComm ? null : checkpointBlock(), savedPredSection(model), movementBlock(model), formationBlock(model), lineupBlock(model), oddsBlock(model), formBlock(model), h2hBlock(model), historyBlock(model), coachBlock(model), venueBlock(model), injuryBlock(model), previewBlock(model), previewHomeBlock(model), previewAwayBlock(model), linksBlock(model), glossaryBlock(model)].filter(Boolean));
  } else {
    wrap.append(...[typeof fbAnchorCard === "function" ? fbAnchorCard(model) : null, typeof fbHostCheck === "function" ? fbHostCheck(model) : null, analysisBlock(model), savedPredSection(model), inplayBlock(model), cornerBlock(model), cardsBlock(model), recapBlock(model), settleBlock(model), injuryBlock(model), starsBlock(model), typeof subsBlock === "function" ? subsBlock(model) : null, statsBlock(model), timeline(model), hasComm ? null : checkpointBlock(), movementBlock(model), oddsBlock(model), formationBlock(model), cheatBlock(model), lineupBlock(model), formBlock(model), h2hBlock(model), historyBlock(model), coachBlock(model), venueBlock(model), previewBlock(model), previewHomeBlock(model), previewAwayBlock(model), linksBlock(model), glossaryBlock(model)].filter(Boolean));
  }
  app.append(wrap, footer());
  app.dataset.ready = "1";
  app.dataset.view = "match";
  if (typeof warmNames === "function") {
    const ens = [];
    for (const side of ["home", "away"]) for (const p of model.roster?.[side]?.players || []) if (p.en) ens.push(p.en);
    warmNames(ens);
  }
}

function matchNav(model) {
  const phase = model.minute.phase;
  const pre = phase === "pre";
  const items = pre
    ? [["anchor", "主播快卡"], ["hostcheck", "評分檢查"], ["kit", "今日球衣"], ["values", "身價"], ["preview", "整場前瞻"], ["preview-home", "主隊前瞻"], ["preview-away", "客隊前瞻"], ["prediction", "盤口預測"], ["inplay", "滾球"], ["corners", "角球"], ["cards", "知識卡"], ["injuries", "傷兵"], ["stars", "球星"], ["subs", "輪換"], ["history", "兩隊故事"], ["coaches", "教練"], ["venue", "體育館"], ["movement", "盤口異動"], ["form", "近況"], ["lineups", "陣容"], ["links", "外部資料"]]
    : [["anchor", "主播快卡"], ["hostcheck", "評分檢查"], ...(phase === "ft" ? [] : [["kit", "今日球衣"], ["values", "身價"], ["mood", "押韻"], ["inplay", "滾球"]]), ["recap", "復盤"], ["settle", "對帳"], ["corners", "角球"], ["stats", "技術統計"], ["timeline", "賽點"], ...(phase === "ft" ? [] : [["live-analysis", "即時分析"]]), ["stars", "球星"], ["subs", "輪換"], ["cards", "知識卡"], ["injuries", "傷兵"], ["history", "兩隊故事"], ["coaches", "教練"], ["venue", "體育館"], ["preview", "整場前瞻"], ["preview-home", "主隊前瞻"], ["preview-away", "客隊前瞻"], ["movement", "盤口異動"], ["prediction", "賽前預測"], ["links", "外部資料"]];
  /* 側欄按鈕順序跟頁面區塊分開。進行中：話術、預測、滾球、角球，再接復盤、對帳。 */
  const railRank = { anchor: 1, hostcheck: 2, kit: 5, values: 6, mood: 10, prediction: 20, inplay: 30, corners: 40, cards: 45, preview: 46, "preview-home": 47, "preview-away": 48, recap: 50, settle: 55, stats: 60, timeline: 70, "live-analysis": 80, stars: 90, subs: 95, injuries: 110, history: 120, coaches: 130, venue: 135, movement: 140, links: 150 };
  const railItems = pre ? items : items.slice().sort((a, b) => (railRank[a[0]] ?? 500) - (railRank[b[0]] ?? 500));
  sideRail(railItems);
  return h("nav", { class: "chips match-nav", "aria-label": "本頁區塊" }, items.map(([id, label]) => h("a", { class: "chip", href: "#" + id, onclick: (event) => {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  } }, ui(label))));
}

function predSection(model) {
  const p = state.pred;
  if (p && p.id === model.id && p.data) return predictionBlock(model, p.data);
  return predictionBlock(model, null, { loading: !p || p.id !== model.id || p.status === "loading" });
}

function savedPredSection(model) {
  const saved = loadPrediction(model.id);
  const p = state.pred && state.pred.id === model.id ? state.pred : null;
  const done = model.minute.phase === "ft" || model.minute.state === "post";
  if (p?.data && !done) {
    const box = h("details", { class: "block-details", id: "prediction" }, h("summary", null, ui(saved ? "賽前盤口預測（開賽前存檔，點開看）" : "賽前盤口預測（開賽後以賽前資料補算，點開看）")));
    box.append(predictionBlock(model, p.data, { id: "prediction-inner", title: "賽前盤口預測", note: saved ? `${saved.cloud ? "☁️ 雲端" : ""}存檔時間 ${taipeiClock(new Date(saved.at))}。` : "這個瀏覽器開賽前沒打開過本場，這份是用賽前盤與賽前近況補算的。" }));
    return box;
  }
  if (!saved) return done ? null : h("section", { class: "block", id: "prediction" }, h("h2", null, ui("賽前盤口預測")), h("p", { class: "muted" }, ui("計算中…")));
  const top = saved.top || {};
  return h("section", { class: "block", id: "prediction" },
    h("h2", null, ui("賽前盤口預測（存檔）")),
    h("p", { class: "faint" }, ui(`${saved.cloud ? "☁️ 雲端" : ""}存檔時間 ${taipeiClock(new Date(saved.at))}；預期進球 ${trimNum(saved.lh)} : ${trimNum(saved.la)}；主勝 ${pct(top.home || 0)}、和 ${pct(top.draw || 0)}、客勝 ${pct(top.away || 0)}。`)),
    saved.best?.length ? h("ul", { class: "bullets" }, saved.best.map((b) => h("li", null, ui(`${b.market}｜${b.label}（${pct(b.p)}）`)))) : null,
    h("p", { class: "faint" }, ui("命中對照在上方「全場整體復盤」。"))
  );
}

async function ensurePrediction(model) {
  const pre = model.minute.phase === "pre";
  const done = model.minute.phase === "ft" || model.minute.state === "post";
  if (done) return;
  const cur = state.pred;
  if (cur && cur.id === model.id && (cur.status === "loading" || (cur.status === "ok" && Date.now() - cur.at < (pre ? 10 * 60000 : 24 * 3600000)))) return;
  state.predAbort?.abort();
  const ctrl = new AbortController();
  state.predAbort = ctrl;
  state.pred = { id: model.id, status: "loading", at: Date.now(), data: cur && cur.id === model.id ? cur.data : null };
  try {
    const data = await runPrediction(model, ctrl.signal);
    if (state.pred?.id !== model.id) return;
    state.pred = { id: model.id, status: "ok", at: Date.now(), data };
    if (pre) savePrediction(model, data);
  } catch (err) {
    if (err.name === "AbortError") return;
    console.error(err);
    if (state.pred?.id === model.id) state.pred = { id: model.id, status: "err", at: Date.now(), data: null };
  }
  if (state.model?.id === model.id) maybeRender({ soft: true });
}

function goSchedule() {
  if (state.enteredFromSchedule) {
    state.enteredFromSchedule = false;
    history.back();
    return;
  }
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  if (state.filter && state.filter !== "all") url.searchParams.set("filter", state.filter);
  if (state.day && state.day !== taipeiYmd(new Date())) url.searchParams.set("day", state.day);
  if (state.tab && state.tab !== "all") url.searchParams.set("tab", state.tab);
  history.replaceState({}, "", url);
  loadRoute();
}

function openMatch(league, id) {
  state.enteredFromSchedule = true;
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("league", league);
  url.searchParams.set("event", id);
  history.pushState({}, "", url);
  loadRoute();
}

function scoreboard(model) {
  const pre = model.minute.phase === "pre";
  const live = model.minute.state === "in";
  const halfH = model.home.linescores?.[0]?.displayValue;
  const halfA = model.away.linescores?.[0]?.displayValue;
  const phase = phaseText(model.minute);
  const board = h("section", { class: "board", id: "board" });
  board.append(h("p", { class: "faint" }, [model.leagueName, model.venue, model.city].filter(Boolean).join(" · ")));
  const center = h("div", { class: "scoreline" });
  if (pre) {
    center.append(h("div", { class: "clock" }, taipeiHM(model.kickoff)), h("div", { class: "faint" }, "未開賽 · 台北"));
  } else {
    center.append(...[
      h("div", { class: "nums" }, model.home.score, h("span", null, "-"), model.away.score),
      h("div", { class: live ? "clock live" : "clock", id: "live-clock" }, model.minute.label),
      phase && phase !== model.minute.label ? h("div", { class: "faint" }, phase) : null,
      halfH != null && halfA != null ? h("div", { class: "faint" }, `上半場 ${halfH}-${halfA}`) : null
    ].filter(Boolean));
  }
  board.append(h("div", { class: "board-grid" }, teamCol(model.home, "主"), center, teamCol(model.away, "客")));
  if (live) {
    board.append(h("p", { class: "fresh", id: "fresh" }, ui(freshText())));
  }
  return board;
}

function teamCol(team, tag) {
  const col = h("div", { class: "side" });
  const color = safeColor(team.color);
  if (color) col.style.borderTop = `3px solid ${color}`;
  col.append(h("span", { class: "tag" }, tag), logoNode(team.logo, team.abbr), h("div", { class: "name" }, team.name), team.rawName && team.rawName !== team.name ? h("div", { class: "name-en" }, team.rawName) : null);
  return col;
}

function grokButton(model) {
  const button = h("button", { class: "grok" }, "複製賽況給 Grok Bot");
  button.addEventListener("click", () => copyText(grokText(model), button));
  return h("div", { class: "row-actions" }, button);
}

function oddsBlock(model) {
  const report = oddsReport(model);
  const seenAt = state.memory?.oddsStamp?.at || state.summaryLoadedAt;
  const block = h("section", { class: "block", id: "odds" }, h("h2", null, ui("盤口參考與數據傾向")));
  block.append(h("p", { class: "odds-note" }, ui("賠率來源：ESPN（DraftKings 美式盤），可能與台灣運彩不同；僅供分析參考，不構成投注建議。在台灣僅台灣運彩為合法管道，請理性投注。")));
  if (!report) {
    block.append(h("p", null, "本場暫無盤口資料"));
    return block;
  }
  const stamp = seenAt ? `數字抓於 ${taipeiClock(new Date(seenAt))}（台北）` : "";
  block.append(h("p", { class: "faint" }, report.hasLive ? `有開賽盤，也有目前盤。${stamp}` : `以下是開賽盤。${stamp}`));
  for (const market of report.markets) block.append(oddsMarket(market));
  return block;
}

function oddsMarket(market) {
  const conf = market.confidence === "高" ? "conf-high" : market.confidence === "中" ? "conf-mid" : "conf-low";
  return h("article", { class: "cp" },
    h("h3", null, ui(market.title)),
    h("div", { class: market.rows.length > 2 ? "price-grid" : "price-grid two" }, market.rows.map((row) => h("div", { class: "price" },
      h("span", { class: "lbl" }, row.label),
      h("b", null, row.use ? fmtDecimal(row.use.decimal) : "–"),
      h("span", { class: "faint" }, row.use ? `隱含 ${fmtPct(row.use.implied)} · 美式 ${fmtAmerican(row.use.american)}` : "")
    ))),
    h("p", { class: "faint" }, market.rows.map((row) => `${row.label}：${row.line}`).join(" ")),
    h("p", { class: "lean" }, ui(market.lean), " · ", h("span", { class: `tag ${conf}` }, ui(`信心${market.confidence}`))),
    h("ul", { class: "bullets" }, market.reasons.map((reason) => h("li", null, ui(reason)))),
    scriptBlock(market.spoken)
  );
}

function analysisBlock(model) {
  const read = state.memory?.liveRead;
  const block = h("section", { class: "block script-panel", id: "live-analysis" }, h("h2", null, "即時賽況分析"));
  if (!read || model.minute.phase === "pre") {
    block.append(h("p", null, "比賽尚未開始。開賽後這裡會比較射門、角球、控球和牌的變化。"));
    block.append(scriptBlock(read?.spoken || ["比賽還沒開始，我先不講走勢，等有射門和控球再更新。"]));
    return block;
  }
  if (!read.since) block.append(h("p", { class: "faint" }, "這是這個瀏覽器第一次留下切片，還沒有上一次可以相減。約 15 分鐘的走勢，要等頁面多留一段時間。"));
  else block.append(h("p", { class: "faint" }, `跟上次切片比（${read.since.fromLabel} → ${read.since.toLabel}）。`));
  if (read.quarter) block.append(h("p", { class: "faint" }, `另一段約 ${read.quarter.mins} 分鐘（${read.quarter.fromLabel} → ${read.quarter.toLabel}）。`));
  else block.append(h("p", { class: "faint" }, "還沒有落在 10 到 25 分鐘前的切片，先不把任何變化說成最近 15 分鐘。"));
  const items = [];
  if (read.since?.sentence) items.push(read.since.sentence);
  if (read.quarter?.sentence) items.push(`約 ${read.quarter.mins} 分鐘這段：${read.quarter.sentence}`);
  if (read.newEvents?.length) items.push(`這次更新新增 ${read.newEvents.length} 筆事件。`);
  if (read.discipline?.fact) items.push(read.discipline.fact);
  if (read.gaps?.length) items.push("全場累積（不是最近 15 分鐘）：" + read.gaps.join(""));
  if (items.length) block.append(h("ul", { class: "bullets" }, items.map((item) => h("li", null, item))));
  if (read.since?.bits?.length) block.append(deltaTable(read.since, model));
  block.append(scriptBlock(read.spoken));
  return block;
}

function deltaTable(delta, model) {
  const labels = Object.fromEntries(MATCH_STATS);
  const keys = DELTA_KEYS.filter((key) => delta.home[key] || delta.away[key]);
  if (!keys.length) return null;
  const table = h("table", { class: "delta-table" },
    h("tr", null, h("th", null, "變化"), h("th", null, model.home.name), h("th", null, model.away.name))
  );
  for (const key of keys) {
    const hRow = delta.home[key];
    const aRow = delta.away[key];
    if ((hRow?.d || 0) === 0 && (aRow?.d || 0) === 0) continue;
    table.append(h("tr", null,
      h("td", null, labels[key] || key),
      h("td", null, hRow ? signed(hRow.d) : "–"),
      h("td", null, aRow ? signed(aRow.d) : "–")
    ));
  }
  return table;
}

function cheatBlock(model) {
  const lines = cheatLines(model);
  return h("section", { class: "block", id: "cheat" },
    h("h2", null, "主播小抄"),
    lines.length ? h("ul", { class: "bullets" }, lines.map((line) => h("li", null, line))) : h("p", null, "目前沒有足夠的背景資料。"),
    scriptBlock(cheatSpoken(lines))
  );
}

function checkpointBlock() {
  const list = [...(state.memory?.checkpoints || [])].sort((a, b) => a.sort - b.sort);
  const block = h("section", { class: "block", id: "checkpoints" },
    h("h2", null, "節點覆盤"),
    h("p", { class: "faint" }, "15 分、30 分、半場、60 分、75 分、全場，以及每一次進球。區間數字只在這個瀏覽器真的有前後兩次切片時才算。")
  );
  if (!list.length) {
    block.append(h("p", null, "開賽後會在這些時間點自動留下覆盤。"));
    return block;
  }
  for (const cp of list) block.append(checkpointCard(cp));
  return block;
}

function checkpointCard(cp) {
  const card = h("article", { class: "cp" },
    h("h3", null, cp.title),
    h("p", { class: "fact" }, cp.scorePhrase),
    cp.eventFacts?.length
      ? h("ul", { class: "bullets" }, cp.eventFacts.map((line) => h("li", null, line)))
      : h("p", null, "這段沒有進球、紅黃牌或換人。"),
    h("p", { class: "fact" }, cp.verdict || "")
  );
  if (cp.delta?.bits?.length) {
    card.append(h("p", { class: "faint" }, `技術統計變化（${cp.delta.fromLabel} → ${cp.delta.toLabel}），這是兩次抓資料的差。`));
    card.append(h("ul", { class: "bullets" }, cp.delta.bits.map((bit) => h("li", null, bit))));
  } else {
    card.append(h("p", { class: "faint" }, "這個節點沒有前後兩次技術統計切片，所以不算區間增減。"));
  }
  card.append(scriptBlock(cp.spoken));
  return card;
}

/* 賽點：最新的放最上面，可篩選進球、紅黃牌、VAR、換人 */
const TL_FILTERS = [["all", "全部"], ["goal", "進球"], ["card", "紅黃牌"], ["var", "VAR"], ["sub", "換人"]];
const tlFilter = new Map();
function tlMatch(ev, f) {
  if (f === "all") return true;
  if (f === "goal") return ev.kind === "goal" || ev.kind === "miss";
  if (f === "card") return ev.kind === "red" || ev.kind === "yellow";
  if (f === "var") return !!ev.isVar;
  if (f === "sub") return ev.kind === "sub";
  return true;
}
function timeline(model) {
  const fresh = new Set((state.memory?.liveRead?.newEvents || []).map((ev) => ev.id));
  const block = h("section", { class: "block", id: "timeline" }, h("h2", null, ui("賽點（最新在上）")));
  const all = model.events.filter((ev) => ev.kind !== "other" || ev.playerNames.length);
  if (!all.length) {
    const snap = typeof dataSource === "function" && dataSource(model).snapshot;
    block.append(h("p", null, snap && typeof stTag === "function" ? stTag("missing") : "", ui(snap ? " 這個聯賽只有賽程快照，沒有事件紀錄。" : model.minute.phase === "pre" ? "比賽開始後，進球、紅黃牌、換人會依時間列在這裡。" : "目前沒有事件。")));
    return block;
  }
  const key = (ev) => ["goal", "red", "miss"].includes(ev.kind) || ev.isVar;
  const lead = all.filter(key).slice(-2).reverse();
  if (lead.length) {
    const s = scriptBlock(lead.map((ev) => ev.spoken?.[0] || `${ev.minuteLabel} ${eventTitle(ev)}`), "最新關鍵事件");
    if (s) { s.classList.add("lead"); block.append(s); }
  }
  const f = tlFilter.get(model.id) || "all";
  const count = (k) => all.filter((ev) => tlMatch(ev, k)).length;
  block.append(h("div", { class: "chips tl-filter" }, TL_FILTERS.map(([k, label]) => h("button", { class: `chip${f === k ? " on" : ""}`, onclick: () => { tlFilter.set(model.id, k); maybeRender({ soft: true }); } }, ui(`${label} ${count(k)}`)))));
  const list = all.filter((ev) => tlMatch(ev, f)).slice().reverse();
  if (!list.length) {
    block.append(h("p", { class: "faint" }, typeof stTag === "function" ? stTag("zero") : "", ui(f === "var" ? " 目前沒有 VAR 紀錄（ESPN 不一定會標 VAR）。" : " 目前沒有這類事件。")));
    return block;
  }
  const ul = h("ul", { class: "tl" });
  for (const ev of list) {
    const row = h("li", { class: `ev ${ev.kind}` },
      h("div", { class: "ev-top" },
        h("span", { class: "min" }, ev.minuteLabel || "–"),
        h("span", null, eventTitle(ev)),
        ev.isVar ? h("span", { class: "new" }, "VAR") : null,
        fresh.has(ev.id) ? h("span", { class: "new" }, "新") : null
      ),
      h("div", { class: "fact" }, eventBody(ev)),
      scriptBlock(ev.spoken)
    );
    ul.append(row);
  }
  block.append(ul);
  return block;
}

function eventTitle(ev) {
  if (ev.kind === "goal") return ev.style ? `${ev.style}進球` : "進球";
  if (ev.kind === "yellow") return "黃牌";
  if (ev.kind === "red") return "紅牌";
  if (ev.kind === "sub") return "換人";
  if (ev.kind === "miss") return "點球沒進";
  return ev.fact || "比賽進程";
}

function eventBody(ev) {
  const bits = [];
  if (ev.teamName) bits.push(ev.teamName);
  if (ev.kind === "goal") {
    bits.push(playerButton(ev.playerIds[0], ev.scorer || "未列名"));
    if (ev.assist) bits.push(document.createTextNode(" 助攻 "), playerButton(ev.playerIds[1], ev.assist));
    if (ev.score) bits.push(document.createTextNode(" · 比分 " + ev.score));
    return bits;
  }
  if (ev.kind === "sub" && ev.subOn) {
    bits.push(document.createTextNode("上場 "), playerButton(ev.playerIds[0], ev.subOn), document.createTextNode("，下場 "), playerButton(ev.playerIds[1], ev.subOff));
    return bits;
  }
  if (ev.playerNames[0]) bits.push(playerButton(ev.playerIds[0], ev.playerNames[0]));
  return bits.length ? bits : ev.fact;
}

function playerButton(id, label) {
  if (!id) return document.createTextNode(label || "");
  return h("button", { class: "player-link", onclick: () => openPlayer(id) }, label || "球員");
}

function statsBlock(model) {
  const mode = model.stats.mode;
  const rows = mode === "season" ? SEASON_TEAM_STATS : MATCH_STATS;
  const title = mode === "season" ? "本季球隊數據" : "技術統計";
  const block = h("section", { class: "block", id: "stats" }, h("h2", null, title));
  if (mode === "none") {
    block.append(h("p", null, "技術統計尚未公布。"));
    return block;
  }
  if (mode === "season") block.append(h("p", { class: "faint" }, "開賽前 ESPN 給的是球隊累積，不是本場技術統計。"));
  if (mode === "match" && model.minute.phase !== "pre" && espnStatsEmpty(model)) {
    block.append(h("p", { class: "muted" }, ui("這場 ESPN 沒有提供技術統計（數字全是 0，友誼賽與部分聯賽常見）。角球可以到「角球」區手動記錄。")));
    return block;
  }
  /* 首屏先講射門、射正、xG（ESPN 有給才放）、角球；控球率附畫面判讀提示；其他數據收進詳細資料 */
  if (mode === "match" && model.minute.phase !== "pre") {
    const H = model.home.name, A = model.away.name;
    const sv = (k) => [model.stats.home[k], model.stats.away[k]];
    const pair = (k, label) => { const [a, b] = sv(k); return typeof a === "number" && typeof b === "number" ? `${label} ${fmtStat(k, a)} 比 ${fmtStat(k, b)}` : ""; };
    const xgKey = ["expectedGoals", "xG", "xg"].find((k) => typeof model.stats.home[k] === "number");
    const core = [pair("totalShots", "射門"), pair("shotsOnTarget", "射正"), xgKey ? pair(xgKey, "xG") : "", pair("wonCorners", "角球")].filter(Boolean);
    const lines = [];
    if (core.length) lines.push(`${H} 對 ${A}：${core.join("，")}。`);
    const [ph, pa] = sv("possessionPct");
    if (typeof ph === "number" && typeof pa === "number") {
      const more = ph >= pa ? H : A;
      lines.push(`控球率 ${more} ${fmtStat("possessionPct", Math.max(ph, pa))}：看畫面是在對方半場持球，還是只在後場倒腳。`);
    }
    const q = state.memory?.liveRead?.quarter;
    if (q?.sentence) lines.push(`近 ${q.mins} 分鐘：${q.sentence}`);
    if (!xgKey) lines.push("xG：ESPN 這場沒有提供，不估算。");
    const lead = scriptBlock(lines, "數據重點");
    if (lead) { lead.classList.add("lead"); block.append(lead); }
  }
  let any = false;
  for (const [key, label] of rows) {
    const hv = model.stats.home[key];
    const av = model.stats.away[key];
    if (hv == null && av == null) continue;
    any = true;
    const hNum = Number(hv) || 0;
    const aNum = Number(av) || 0;
    let hw;
    let aw;
    if (key === "possessionPct" || key === "passPct") {
      hw = Math.max(0, Math.min(100, hNum));
      aw = Math.max(0, Math.min(100, aNum));
    } else {
      const max = Math.max(hNum, aNum, 1);
      hw = hNum / max * 100;
      aw = aNum / max * 100;
    }
    const homeBar = h("i");
    homeBar.style.width = hw + "%";
    const awayBar = h("i");
    awayBar.style.width = aw + "%";
    block.append(h("div", { class: "stat" },
      h("b", { class: "home-n" }, fmtStat(key, hv)),
      h("div", null,
        h("span", { class: "lbl" }, ui(label)),
        h("div", { class: "tracks" }, h("span", { class: "track home" }, homeBar), h("span", { class: "track away" }, awayBar))
      ),
      h("b", null, fmtStat(key, av))
    ));
  }
  if (!any) block.append(h("p", null, "技術統計尚未公布。"));
  return block;
}

const PITCH_BAND = {
  G: ["gk", 0], GK: ["gk", 0],
  LB: ["def", 0], LWB: ["def", 0],
  "CD-L": ["def", 1], LCB: ["def", 1],
  CB: ["def", 2], CD: ["def", 2], SW: ["def", 2],
  "CD-R": ["def", 3], RCB: ["def", 3],
  RB: ["def", 4], RWB: ["def", 4],
  LDM: ["dm", 0],
  CDM: ["dm", 1], DM: ["dm", 1],
  RDM: ["dm", 2],
  LM: ["mid", 0],
  LCM: ["mid", 1],
  CM: ["mid", 2],
  RCM: ["mid", 3],
  RM: ["mid", 4],
  LW: ["am", 0], "AM-L": ["am", 0], LAM: ["am", 0],
  AM: ["am", 2], CAM: ["am", 2],
  RW: ["am", 4], "AM-R": ["am", 4], RAM: ["am", 4],
  LF: ["fwd", 0],
  SS: ["fwd", 1],
  F: ["fwd", 2], CF: ["fwd", 2], ST: ["fwd", 2],
  RF: ["fwd", 4],
  "CD-C": ["def", 2], "LB-L": ["def", 0], "RB-R": ["def", 4],
  "DM-L": ["dm", 0], "DM-C": ["dm", 1], "DM-R": ["dm", 2],
  "CM-L": ["mid", 1], "CM-C": ["mid", 2], "CM-R": ["mid", 3],
  "AM-C": ["am", 2], LWF: ["am", 0], RWF: ["am", 4],
  "CF-L": ["fwd", 1], "CF-C": ["fwd", 2], "CF-R": ["fwd", 3], "F-L": ["fwd", 1], "F-R": ["fwd", 3]
};
const BAND_TOP = { gk: 84, def: 68, dm: 54, mid: 40, am: 26, fwd: 12 };

function pitchPlayers(block, events, teamId) {
  const starters = block.players.filter((player) => player.starter);
  const byId = new Map(block.players.filter((player) => player.id).map((player) => [player.id, player]));
  /* 換人來源一：ESPN 名單的 subbedOutFor（最準）；來源二：事件的球員順序（上場, 下場） */
  const fromEvents = new Map();
  for (const ev of events || []) {
    if (ev.kind === "sub" && ev.teamId === teamId && ev.playerIds?.[1]) {
      fromEvents.set(ev.playerIds[1], { id: ev.playerIds[0], name: ev.subOn, minute: ev.minuteLabel });
    }
  }
  const nextOf = (player) => {
    if (player.outFor && byId.has(player.outFor)) return { player: byId.get(player.outFor), minute: player.outMin || player.subOff || "" };
    const ev = fromEvents.get(player.id);
    if (ev) return { player: byId.get(ev.id) || { id: ev.id, name: ev.name, jersey: "", posAbbr: "" }, minute: ev.minute };
    return null;
  };
  const isSent = (player) => player.redPlay || (player.redMins || []).length > 0 || (player.stats?.redCards || 0) > 0;
  const pack = (starter) => {
    let cur = starter;
    const chain = [];
    for (let guard = 0; guard < 4; guard += 1) {
      const next = nextOf(cur);
      if (!next) break;
      chain.push({ off: cur, minute: next.minute });
      cur = next.player;
    }
    return { player: cur, starter, chain, sent: isSent(cur) };
  };
  const gk = starters.find((player) => player.posAbbr === "G" || player.posAbbr === "GK") || starters.find((player) => player.formationPlace === 1);
  const rest = starters.filter((player) => player !== gk);
  const depthOf = (player) => {
    const role = PITCH_BAND[player.posAbbr];
    const band = role ? role[0] : "mid";
    return { d: { gk: 0, def: 1, dm: 2, mid: 3, am: 4, fwd: 5 }[band], x: role ? role[1] : 2 };
  };
  rest.sort((a, b) => depthOf(a).d - depthOf(b).d || depthOf(a).x - depthOf(b).x || a.formationPlace - b.formationPlace);
  const counts = String(block.formation || "").split("-").map(Number).filter((n) => n > 0);
  const rows = [];
  if (counts.length && counts.reduce((sum, n) => sum + n, 0) === rest.length) {
    let index = 0;
    for (const count of counts) {
      rows.push(rest.slice(index, index + count));
      index += count;
    }
  } else {
    const bands = ["def", "dm", "mid", "am", "fwd"];
    for (const band of bands) {
      const row = rest.filter((player) => (PITCH_BAND[player.posAbbr]?.[0] || "mid") === band);
      if (row.length) rows.push(row);
    }
  }
  const placed = [];
  if (gk) placed.push({ ...pack(gk), x: 50, y: 88 });
  rows.forEach((row, index) => {
    const y = rows.length === 1 ? 40 : 76 - (index * 58) / (rows.length - 1);
    row.forEach((player, col) => {
      placed.push({ ...pack(player), x: ((col + 1) / (row.length + 1)) * 100, y });
    });
  });
  return placed;
}

function formationBlock(model) {
  const block = h("section", { class: "block", id: "formation" }, h("h2", null, ui(model.minute.phase === "pre" ? "預計陣型" : "即時陣型")));
  const home = model.roster?.home;
  const away = model.roster?.away;
  const ready = (home?.players || []).some((player) => player.starter) || (away?.players || []).some((player) => player.starter);
  const checked = state.summaryLoadedAt ? `（最後檢查 ${taipeiClock(new Date(state.summaryLoadedAt)).slice(0, 5)}）` : "";
  if (!ready) {
    if (model.minute.phase === "pre") {
      block.append(h("p", null, ui(`首發名單還沒公布，通常開賽前約 1 小時出來。開賽前 90 分鐘內看板每分鐘自動檢查一次${checked}。`)));
    } else {
      block.append(h("p", null, ui(`ESPN 沒有提供這場的陣容資料${checked}。國際友誼賽、青年賽和部分小聯賽常見，這種情況看板無法畫陣型；可到下方「外部資料站」的 FotMob 或 Sofascore 查陣容。`)));
    }
    return block;
  }
  const swaps = ["home", "away"].reduce((n, side) => n + pitchPlayers(model.roster[side], model.events, model[side].id).filter((spot) => spot.chain.length).length, 0);
  block.append(h("p", { class: "faint" }, ui(model.minute.phase === "pre"
    ? `首發已公布${checked}。`
    : `場上目前球員${swaps ? `（已換人 ${swaps} 次，金框為替補上場）` : ""}，每次更新會自動換上新球員${checked}。`)));
  block.append(h("div", { class: "pitches" },
    pitchCard(model, "home"),
    pitchCard(model, "away")
  ));
  return block;
}

function pitchCard(model, side) {
  const team = model[side];
  const roster = model.roster[side];
  const shape = roster.formation || "";
  const note = formationNote(shape);
  const card = h("div", { class: "pitch-card" },
    h("h3", null, `${team.name}${shape ? " · " + shape : ""}`),
    note ? h("p", { class: "faint" }, ui(note)) : null
  );
  const pitch = h("div", { class: "pitch", "aria-label": ui("陣型圖") });
  const spots = pitchPlayers(roster, model.events, team.id);
  const shirt = typeof kitShirt === "function" ? kitShirt("football", model, side) : "";
  const dotStyle = shirt ? `;background:${shirt};color:${typeof kitText === "function" ? kitText(shirt) : "#fff"}` : "";
  for (const spot of spots) {
    const last = spot.chain[spot.chain.length - 1];
    pitch.append(h("button", {
      class: `dot${spot.sent ? " sent" : ""}${spot.chain.length ? " swapped" : ""}`,
      style: `left:${spot.x}%;top:${spot.y}%${dotStyle}`,
      onclick: () => spot.player.id && openPlayer(spot.player.id)
    },
      h("span", { class: "num" }, String(spot.player.jersey || "").trim()),
      h("span", { class: "pname" }, shortZh(spot.player)),
      last ? h("span", { class: "came" }, `↓${shortZh(spot.starter)} ${last.minute || ""}`.trim()) : null,
      spot.sent ? h("span", { class: "redtag" }, ui("紅牌")) : null
    ));
  }
  card.append(pitch);
  const outs = spots.filter((spot) => spot.chain.length);
  if (outs.length) {
    card.append(h("ul", { class: "sub-list" }, outs.flatMap((spot) => spot.chain.map((step, i) => {
      const on = i + 1 < spot.chain.length ? spot.chain[i + 1].off : spot.player;
      return h("li", null, ui(`${step.minute || ""} ${on.name} 換下 ${step.off.name}`.trim()));
    }))));
  }
  return card;
}

function shortZh(player) {
  const name = (typeof shownZh === "function" && player?.en ? shownZh(player.en) : player?.name) || "";
  if (/[\u4e00-\u9fff]/.test(name)) {
    const part = name.split("·");
    return part[part.length - 1];
  }
  return name.split(" ").slice(-1)[0];
}

function glossaryBlock(model) {
  const block = h("section", { class: "block", id: "glossary" }, h("h2", null, ui("術語小幫手")));
  const input = h("input", { class: "search", id: "gloss-search", type: "search", placeholder: ui("搜尋術語"), autocomplete: "off" });
  const live = h("div", { id: "gloss-live" });
  const tableWrap = h("div", { id: "gloss-table" });
  const paint = () => {
    const q = input.value.trim().toLowerCase();
    live.replaceChildren();
    if (!q) {
      const terms = matchTerms(model);
      if (terms.length) {
        live.append(h("h3", null, ui("本場用得到")));
        for (const term of terms) {
          live.append(h("article", { class: "term-card" },
            h("p", { class: "fact" }, `${term.tw} / ${term.cn} / ${term.en}`),
            h("p", { class: "say" }, speak(term.line))
          ));
        }
      }
    }
    tableWrap.replaceChildren();
    for (const [id, label] of GLOSS_GROUPS) {
      const rows = GLOSSARY.filter((item) => item.group === id && (!q || `${item.tw} ${item.cn} ${item.en}`.toLowerCase().includes(q)));
      if (!rows.length) continue;
      const table = h("table", { class: "gloss" },
        h("caption", null, ui(label)),
        h("tr", null, h("th", null, "台灣說法"), h("th", null, "大陆说法"), h("th", null, "English"))
      );
      for (const row of rows) {
        table.append(h("tr", null, h("td", null, row.tw), h("td", null, row.cn), h("td", null, row.en)));
      }
      tableWrap.append(table);
    }
    if (!tableWrap.childNodes.length) tableWrap.append(h("p", null, ui("沒有符合的術語")));
  };
  input.addEventListener("input", paint);
  paint();
  block.append(input, live, tableWrap);
  return block;
}

function lineupBlock(model) {
  const block = h("section", { class: "block", id: "lineups" }, h("h2", null, "陣容"));
  const input = h("input", { class: "search", id: "player-search", type: "search", placeholder: "搜尋本場球員", autocomplete: "off" });
  const results = h("div", { class: "search-results" });
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    results.replaceChildren();
    if (!q) return;
    const hits = allPlayers(model).filter((item) => playerHit(item.player, q));
    if (!hits.length) {
      results.append(h("p", { class: "muted" }, "沒有符合的球員"));
      return;
    }
    for (const hit of hits.slice(0, 12)) {
      results.append(h("button", { class: "hit", onclick: () => openPlayer(hit.player.id) },
        h("span", null, `${hit.player.jersey ? hit.player.jersey + " " : ""}${hit.player.name}`),
        h("span", { class: "faint" }, `${hit.team.name} · ${hit.player.posZh || ""}`)
      ));
    }
  });
  block.append(input, results, h("div", { class: "squads" }, squad(model.roster.home, model.home), squad(model.roster.away, model.away)));
  return block;
}

function allPlayers(model) {
  return [
    ...model.roster.home.players.map((player) => ({ player, team: model.home })),
    ...model.roster.away.players.map((player) => ({ player, team: model.away }))
  ];
}

function playerHit(player, q) {
  const zh = typeof shownZh === "function" ? shownZh(player.en) : "";
  return [player.name, player.en, player.shortName, player.lastName, player.jersey, zh].some((value) => String(value || "").toLowerCase().includes(q));
}

function squad(block, team) {
  const box = h("div", null, h("h3", null, `${team.name}${block.formation ? " · " + block.formation : ""}`));
  const starters = block.players.filter((p) => p.starter).sort((a, b) => a.formationPlace - b.formationPlace);
  const bench = block.players.filter((p) => !p.starter);
  if (!block.players.length) {
    box.append(h("p", null, "陣容尚未公布"));
    return box;
  }
  box.append(h("p", { class: "faint" }, starters.length ? "先發" : "名單"));
  (starters.length ? starters : block.players).forEach((player) => box.append(playerRow(player)));
  if (starters.length && bench.length) {
    box.append(h("p", { class: "faint" }, "替補"));
    bench.forEach((player) => box.append(playerRow(player)));
  }
  return box;
}

function playerRow(player) {
  const bits = [];
  if ((player.stats.totalGoals || 0) > 0) bits.push(`${trimNum(player.stats.totalGoals)} 球`);
  if ((player.stats.goalAssists || 0) > 0) bits.push(`${trimNum(player.stats.goalAssists)} 助攻`);
  if ((player.stats.yellowCards || 0) > 0 || player.yellowMins.length) bits.push("黃牌");
  if ((player.stats.redCards || 0) > 0 || player.redMins.length) bits.push("紅牌");
  if (player.subOn) bits.push(`${player.subOn} 上`);
  if (player.subOff) bits.push(`${player.subOff} 下`);
  const shirt = String(player.jersey || "").trim();
  return h("button", { class: "xi", onclick: () => openPlayer(player.id) },
    shirt ? h("span", { class: "no" }, shirt) : null,
    h("span", { class: "who" },
      typeof nameHead === "function" ? nameHead(player.en, shirt) : h("span", { class: "nm" }, player.name),
      h("span", { class: "pos" }, ui([player.posZh, bits.join(" · ")].filter(Boolean).join(" · ")))
    )
  );
}

function formBlock(model) {
  const block = h("section", { class: "block", id: "form" }, h("h2", null, "近況"));
  if (!model.form.length) {
    block.append(h("p", null, "沒有近況資料。"));
    return block;
  }
  for (const side of model.form) {
    block.append(h("h3", null, side.name));
    if (!side.games.length) {
      block.append(h("p", null, "沒有近 5 場資料。"));
      continue;
    }
    for (const game of side.games) {
      const label = game.result === "W" ? "勝" : game.result === "D" ? "和" : game.result === "L" ? "負" : "–";
      block.append(h("div", { class: "form-row" },
        h("span", { class: `result ${game.result || ""}` }, label),
        h("span", null, `${shortDate(game.date)} ${game.score || ""} ${game.opponent}`),
        h("span", { class: "faint" }, game.comp)
      ));
    }
  }
  return block;
}

function h2hBlock(model) {
  const block = h("section", { class: "block" }, h("h2", null, ui("對戰往績")));
  if (typeof ensureDeepH2H === "function") ensureDeepH2H(model);
  const deep = typeof h2hSummary === "function" ? h2hSummary(model, 10) : null;
  const espnH2h = model.h2h || { games: [], hw: 0, aw: 0, dr: 0 };
  if (deep?.status === "ok" && deep.n >= espnH2h.games.length && deep.n) {
    block.append(h("p", null, ui(`近 ${deep.n} 次交手（共查到 ${deep.total} 場）：${model.home.name} ${deep.w} 勝 ${deep.d} 和 ${deep.l} 負，進 ${deep.gf} 失 ${deep.ga}；總進球大於 2.5 有 ${deep.over25} 場。`)));
    for (const g of deep.games) {
      const hn = g.home === String(model.home.id) ? model.home.name : model.away.name;
      const an = g.home === String(model.home.id) ? model.away.name : model.home.name;
      block.append(h("div", { class: "h2h" }, ui(`${shortDate(g.date)} ${new Date(g.date).getFullYear()} ${hn} ${g.hs} - ${g.as} ${an}`), g.league ? h("span", { class: "faint" }, ui(` ${g.league}${g.src ? "（查證）" : ""}`)) : null));
    }
    const cur = deep.curated;
    if (cur?.notes?.length) block.append(h("ul", { class: "v2-list" }, cur.notes.map((x) => h("li", null, ui(x)))));
    block.append(h("p", { class: "faint" }, ui(`來源：ESPN 各賽事近 9 季賽程${cur ? `；另含查證資料（${cur.checked || ""}）` : ""}。`),
      ...(cur?.sources || []).map((x) => h("a", { href: x.url, target: "_blank", rel: "noopener", style: "margin-left:6px" }, ui(x.name)))));
    return block;
  }
  if (deep?.status === "loading") block.append(h("p", { class: "faint" }, ui("正在查詢多賽季交手紀錄…")));
  if (!espnH2h.games.length) {
    block.append(h("p", null, ui(deep?.status === "ok" ? "ESPN 近 9 季查不到兩隊交手紀錄。" : "沒有對戰往績。")));
    return block;
  }
  const decided = espnH2h.hw + espnH2h.aw + espnH2h.dr;
  if (decided) block.append(h("p", null, `${model.home.name} ${espnH2h.hw} 勝，和局 ${espnH2h.dr}，${model.away.name} ${espnH2h.aw} 勝。`));
  for (const game of espnH2h.games) {
    const homeSide = game.teams.find((t) => t.homeAway === "home") || game.teams[0];
    const awaySide = game.teams.find((t) => t !== homeSide);
    block.append(h("div", { class: "h2h" }, `${shortDate(game.date)} ${homeSide?.name || ""} ${homeSide?.score ?? ""} - ${awaySide?.score ?? ""} ${awaySide?.name || ""}`));
  }
  return block;
}

function findPlayer(model, id) {
  for (const item of allPlayers(model)) {
    if (item.player.id === String(id)) return item;
  }
  return null;
}

function ensureDialog() {
  let dialog = document.getElementById("player-dialog");
  if (dialog) return dialog;
  dialog = h("dialog", { id: "player-dialog", class: "player" });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    if (pending) {
      pending = false;
      maybeRender({ soft: true });
    }
  });
  document.body.append(dialog);
  return dialog;
}

function openPlayer(id) {
  const model = state.model;
  if (!model) return;
  const found = findPlayer(model, id);
  if (!found) return;
  const dialog = ensureDialog();
  dialog.dataset.id = found.player.id;
  fillDialog(dialog, found, { loading: true });
  if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
  loadSeason(model.leagueSlug, found.player.id).then((splits) => {
    if (dialog.dataset.id !== found.player.id) return;
    fillDialog(dialog, found, { splits });
  }).catch(() => {
    if (dialog.dataset.id !== found.player.id) return;
    fillDialog(dialog, found, { error: true });
  });
}

function seasonBlock(extra) {
  const season = h("div");
  season.append(h("h3", null, "賽季數據"));
  if (extra.loading) season.append(h("p", { class: "muted" }, "讀取賽季數據…"));
  else if (extra.error) season.append(h("p", null, "賽季數據暫時無法取得"));
  else if (!extra.splits?.length) season.append(h("p", null, "這份賽季數據沒有可顯示的項目。"));
  else {
    for (const split of extra.splits) {
      season.append(h("p", { class: "faint" }, split.title));
      season.append(h("div", { class: "grid-stats" }, split.rows.slice(0, 8).map((row) => h("div", { class: "cell" }, h("b", null, String(row.value)), h("span", null, row.label)))));
    }
  }
  return season;
}

function fillDialog(dialog, found, extra) {
  const player = found.player;
  const lines = outlookLines(player);
  const spoken = playerSpoken(player, found.team.name, lines);
  dialog.replaceChildren(h("div", { class: "sheet" },
    h("div", { class: "sheet-top" },
      h("div", null,
        h("p", { class: "faint" }, found.team.name),
        h("h2", null, player.name),
        player.en && player.en !== player.name ? h("p", { class: "faint" }, player.en) : null
      ),
      h("button", { class: "icon-btn", onclick: () => dialog.close() }, "關閉")
    ),
    h("p", null, `${player.jersey ? player.jersey + " 號 · " : ""}${player.posZh || "位置未列"} · ${player.starter ? "先發" : "替補"}`),
    h("h3", null, "本場"),
    statGrid(player),
    minuteLine(player),
    seasonBlock(extra),
    h("h3", null, "判斷"),
    h("ul", { class: "bullets" }, lines.map((line) => h("li", null, line))),
    scriptBlock(spoken)
  ));
}

function statGrid(player) {
  const rows = [
    ["totalGoals", "進球"],
    ["goalAssists", "助攻"],
    ["totalShots", "射門"],
    ["shotsOnTarget", "射正"],
    ["yellowCards", "黃牌"],
    ["redCards", "紅牌"],
    ["saves", "撲救"],
    ["foulsCommitted", "犯規"],
    ["goalsConceded", "失球"]
  ];
  const cells = [];
  for (const [key, label] of rows) {
    const value = player.stats[key];
    if (value == null) continue;
    if (["saves", "foulsCommitted", "goalsConceded", "shotsOnTarget"].includes(key) && value === 0 && key !== "shotsOnTarget") continue;
    cells.push(h("div", { class: "cell" }, h("b", null, trimNum(value)), h("span", null, label)));
  }
  if (!cells.length) return h("p", null, "本場數據還沒有。");
  return h("div", { class: "grid-stats" }, cells);
}

function minuteLine(player) {
  const bits = [];
  if (player.goalMins.length) bits.push(`進球 ${player.goalMins.join("、")}`);
  if (player.assistMins.length) bits.push(`助攻 ${player.assistMins.join("、")}`);
  if (player.yellowMins.length) bits.push(`黃牌 ${player.yellowMins.join("、")}`);
  if (player.redMins.length) bits.push(`紅牌 ${player.redMins.join("、")}`);
  if (player.subOn) bits.push(`上場 ${player.subOn}`);
  if (player.subOff) bits.push(`下場 ${player.subOff}`);
  if (!bits.length) return null;
  return h("p", null, bits.join(" · "));
}

async function loadSchedule(mode) {
  state.abort?.abort();
  state.abort = new AbortController();
  const token = ++state.token;
  const plan = wantedDays(mode);
  const showSpinner = !state.matches.length;
  state.scheduleError = false;
  if (showSpinner) render();
  try {
    await probeRange(plan.days);
    if (token !== state.token) return;
    const seen = new Map();
    const ok = new Set();
    const errors = [];
    let done = 0;
    const targets = plan.leagues ? LEAGUES.filter((league) => plan.leagues.has(league.slug)) : LEAGUES;
    await Promise.all(targets.map(async (league) => {
      try {
        const events = await fetchLeague(league.slug, plan.days);
        if (token !== state.token) return;
        ok.add(league.slug);
        for (const ev of events) {
          const match = normalizeEvent(ev, league);
          if (!match || !match.date || !inWindow(match.date, plan.start, plan.end)) continue;
          seen.set(match.id, match);
        }
      } catch (err) {
        if (err.name === "AbortError") throw err;
        errors.push(league.name);
      } finally {
        done += 1;
        setProgress(`載入賽程中… ${done}/${targets.length}`);
      }
    }));
    if (token !== state.token) return;
    if (plan.full) {
      const kept = state.matches.filter((match) => !ok.has(match.league));
      state.matches = [...kept, ...seen.values()];
    } else {
      const map = new Map(state.matches.map((match) => [match.id, match]));
      for (const match of seen.values()) map.set(match.id, match);
      state.matches = [...map.values()];
    }
    state.leagueErrors = errors;
    if (plan.full && errors.length < LEAGUES.length) {
      state.fullLoaded = true;
      state.fullAt = Date.now();
    }
    state.scheduleReady = state.matches.length > 0 || errors.length < LEAGUES.length;
    state.scheduleLoadedAt = Date.now();
    state.scheduleError = !state.matches.length && errors.length === LEAGUES.length;
    state.scheduleStaleError = false;
    maybeRender({ soft: !showSpinner });
  } catch (err) {
    if (err.name === "AbortError" || token !== state.token) return;
    if (!state.matches.length) state.scheduleError = true;
    else state.scheduleStaleError = true;
    maybeRender({ soft: state.matches.length > 0 });
  }
}

async function loadMatch(league, id) {
  state.abort?.abort();
  state.abort = new AbortController();
  const token = ++state.token;
  const same = state.model && state.model.id === String(id);
  state.summaryLoading = true;
  state.summaryError = false;
  if (!same) {
    state.lastPulseSig = null;
    state.summaryStaleError = false;
    state.model = null;
    state.memory = null;
    render();
  } else {
    document.getElementById("refresh")?.classList.add("busy");
  }
  try {
    const data = await fetchJson(`${API}/${league}/summary?event=${encodeURIComponent(id)}`);
    if (token !== state.token) return;
    const model = buildModel(data, league);
    state.model = model;
    state.memory = updateMemory(model);
    state.summaryLoadedAt = Date.now();
    state.summaryLoading = false;
    state.summaryError = false;
    maybeRender({ soft: !!same });
    showGoalFlash();
    if (typeof cloudSeed === "function") cloudSeed(model).then((got) => { if (got && state.model?.id === model.id) maybeRender({ soft: true }); });
    ensurePrediction(model);
    ensureCards(model);
  } catch (err) {
    if (err.name === "AbortError" || token !== state.token) return;
    state.summaryLoading = false;
    if (same && state.model) state.summaryStaleError = true;
    else state.summaryError = true;
    maybeRender({ soft: !!same });
  }
}

async function loadRoute() {
  const route = readRoute();
  if (!(route.event && route.league)) document.getElementById("player-dialog")?.close();
  if (route.event && route.league) {
    await loadMatch(route.league, route.event);
    return;
  }
  if (!state.matches.length || !state.fullLoaded) {
    if (!state.matches.length) await loadSchedule("live");
    if (readRoute().event) return;
    await loadSchedule("full");
  }
  else {
    maybeRender({ soft: false });
    const age = Date.now() - state.scheduleLoadedAt;
    if (age > 20000) await loadSchedule(anyLive() ? "live" : "full");
  }
}

async function manualRefresh(btn) {
  const work = async () => {
    clearTimeout(state.timer);
    /* 手動按就不要用暫存：賽程、快照聯賽（阿聯酋超、韓K聯）、雲端快照都重抓 */
    if (typeof dayCache !== "undefined") dayCache.clear();
    if (typeof snapPacks !== "undefined") for (const k of Object.keys(snapPacks)) delete snapPacks[k];
    if (typeof cloudTried !== "undefined") cloudTried.clear();
    state.rangeCache = null;
    const route = readRoute();
    if (route.event && route.league) await loadMatch(route.league, route.event);
    else await loadSchedule(anyLive() ? "live" : "today");
    armTimer();
  };
  if (typeof runRefresh === "function" && btn) return runRefresh(btn, work);
  return work();
}

/* ---------- 即時偵測：每 5 秒打一次輕量的比分端點，有變化就立刻抓完整資料 ---------- */

function freshText() {
  const at = state.pulseAt || state.summaryLoadedAt;
  if (!at) return "";
  const sec = Math.max(0, Math.round((Date.now() - at) / 1000));
  const snapL = typeof snapLeagueOf === "function" ? snapLeagueOf(state.model?.leagueSlug) || snapLeagueOf(state.model?.id) : null;
  if (snapL) return `● ${snapL.zh}是賽程快照，沒有即時比分；比分請看轉播，賽後說「更新${snapL.zh}」`;
  return `● 即時偵測中・${sec} 秒前確認・ESPN 資料本身約比電視慢 30–90 秒`;
}

function pulseSig(c) {
  return [c.status?.period, ...(c.competitors || []).map((x) => x.score), (c.details || []).length].join("|");
}

function modelSig(m) {
  return [m.minute.period, m.home.score, m.away.score, (m.events || []).filter((ev) => ev.kind !== "marker").length].join("|");
}

async function pulse() {
  const route = readRoute();
  const m = state.model;
  if (!route.event || !m || m.minute.state !== "in" || document.hidden || state.pulseBusy) return;
  state.pulseBusy = true;
  try {
    const day = String(m.kickoff || "").slice(0, 10).replaceAll("-", "");
    const res = await fetch(`${API}/${route.league}/scoreboard?dates=${day}&_=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const ev = (data.events || []).find((e) => String(e.id) === String(route.event));
    const c = ev?.competitions?.[0];
    if (!c) return;
    state.pulseAt = Date.now();
    const sig = pulseSig(c);
    const scoreNow = Object.fromEntries((c.competitors || []).map((x) => [x.homeAway, Number(x.score)]));
    const clock = c.status?.displayClock;
    const el = document.getElementById("live-clock");
    if (el && clock) el.textContent = clock;
    const scoreChanged = scoreNow.home !== Number(m.home.score) || scoreNow.away !== Number(m.away.score);
    const scoreKey = `${route.event}:${scoreNow.home}-${scoreNow.away}`;
    if (scoreChanged && state.alertedScore !== scoreKey) {
      state.alertedScore = scoreKey;
      goalAlert(m, scoreNow, c);
    }
    const first = state.lastPulseSig == null;
    const changed = sig !== state.lastPulseSig;
    state.lastPulseSig = sig;
    /* 比分或事件數變了就立刻重抓；完整資料還沒跟上比分時，每 8 秒再追一次 */
    if ((changed && !first) || (scoreChanged && Date.now() - (state.summaryLoadedAt || 0) > 8000)) {
      await loadMatch(route.league, route.event);
    }
  } catch { /* 偵測失敗就等下一輪 */ } finally {
    state.pulseBusy = false;
    const f = document.getElementById("fresh");
    if (f) f.textContent = freshText();
  }
}

function goalAlert(m, now, comp) {
  const prev = { home: Number(m.home.score), away: Number(m.away.score) };
  const side = now.home > prev.home ? "home" : now.away > prev.away ? "away" : null;
  if (!side) return;
  const goal = [...(comp.details || [])].reverse().find((d) => d.scoringPlay);
  const who = playerZh(goal?.athletesInvolved?.[0]?.displayName || "");
  const min = goal?.clock?.displayValue || comp.status?.displayClock || "";
  const text = `⚽ 進球！${m[side].name}${who ? " " + who : ""} ${min}｜${m.home.name} ${now.home} : ${now.away} ${m.away.name}`;
  state.goalFlash = { text, until: Date.now() + 25000 };
  showGoalFlash();
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* 不支援就略過 */ }
}

function showGoalFlash() {
  document.getElementById("goal-flash")?.remove();
  const g = state.goalFlash;
  if (!g || Date.now() > g.until) return;
  const node = h("div", { class: "goal-flash", id: "goal-flash", role: "alert", onclick: () => { state.goalFlash = null; node.remove(); } }, ui(g.text));
  document.body.append(node);
  setTimeout(() => node.remove(), g.until - Date.now());
}

function armPulse() {
  clearInterval(state.pulseTimer);
  state.pulseTimer = setInterval(() => {
    pulse();
    const f = document.getElementById("fresh");
    if (f) f.textContent = freshText();
  }, 5000);
}

function armTimer() {
  clearTimeout(state.timer);
  const route = readRoute();
  const live = route.event ? state.model?.minute?.state === "in" : state.matches.some((match) => match.state === "in");
  const m = route.event ? state.model : null;
  const soon = m && m.minute?.phase === "pre" && new Date(m.kickoff || 0) - Date.now() < 90 * 60000
    && !(m.roster?.home?.players || []).some((player) => player.starter);
  state.timer = setTimeout(() => {
    autoRefresh();
  }, live ? (route.event ? 30000 : 10000) : soon ? 60000 : 180000);
}

async function autoRefresh() {
  try {
    const route = readRoute();
    if (document.hidden) { /* 分頁在背景時不打 API，回到畫面再更新 */ }
    else if (route.event && route.league) await loadMatch(route.league, route.event);
    else if (document.hidden) { /* 分頁在背景時不打 API */ }
    else if (state.matches.some((match) => match.state === "in")) await loadSchedule("live");
    else await loadSchedule(Date.now() - (state.fullAt || 0) > 30 * 60 * 1000 ? "full" : "today");
  } finally {
    armTimer();
  }
}

function bootPulse() {
  armPulse();
}

function boot() {
  bootPulse();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && Date.now() - Math.max(state.scheduleLoadedAt || 0, state.summaryLoadedAt || 0) > 20000) manualRefresh();
  });
  window.addEventListener("popstate", () => {
    loadRoute();
  });
  document.addEventListener("selectionchange", () => {
    if (pending && document.getSelection()?.isCollapsed) {
      pending = false;
      maybeRender({ soft: true });
    }
  });
  document.addEventListener("focusout", () => {
    setTimeout(() => {
      if (pending && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
        pending = false;
        maybeRender({ soft: true });
      }
    }, 0);
  });
  loadRoute().finally(() => armTimer());
}

boot();
