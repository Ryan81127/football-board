/* 主播評分檢查表（足球、籃球共用）
   依公司評分表逐項準備可以直接念的內容：開場歡迎、人設、平淡期素材、精彩鏡頭分析、互動、回應彈幕、留人、情緒、
   滾盤盤口分析（取代「福利」）、總節奏。
   平淡期素材與滾盤分析直接取自頁面各區的口播重點，所以跟下方資料一致；各區載入後自動補上。 */

let hcObs = null;
let hcTimer = 0;

function hcWhen(iso) {
  const d = new Date(iso || Date.now());
  const ymd = (x) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(x);
  const hr = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Taipei" }).format(d)) % 24;
  const part = hr < 11 ? "上午" : hr < 14 ? "中午" : hr < 18 ? "下午" : "晚上";
  const day = ymd(d);
  if (day === ymd(new Date())) return part === "晚上" ? "今晚" : "今天" + part;
  if (day === ymd(new Date(Date.now() + 864e5))) return part === "晚上" ? "明晚" : "明天" + part;
  return `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))} ${part}`;
}

function hcRow(text) {
  const b = h("button", { class: "anchor-copy", type: "button" }, ui("複製"));
  b.addEventListener("click", () => copyText(text, b));
  return h("li", { class: "anchor-li" }, h("span", { class: "anchor-say" }, text), " ", b);
}
function hcList(lines) { return h("ul", { class: "anchor-list" }, lines.filter(Boolean).map(hcRow)); }

function hcItem(no, title, rule, body, open = false) {
  return h("details", { class: "hc-item", open }, h("summary", null, h("b", null, ui(`${no}. ${title}`)), " ", h("span", { class: "faint" }, ui(`｜${rule}`))), body);
}

/* 從頁面某幾區的口播重點取句子 */
function hcSays(ids, max) {
  const out = [];
  for (const id of ids) {
    const sec = document.getElementById(id);
    if (!sec) continue;
    for (const p of sec.querySelectorAll(".say")) {
      const t = p.textContent.trim();
      if (t && !out.includes(t)) out.push(t);
      if (out.length >= max) return out;
    }
  }
  return out;
}

function hcFill() {
  const box = document.getElementById("hostcheck");
  if (!box) return;
  const filler = box.querySelector("[data-hc=filler]");
  const live = box.querySelector("[data-hc=odds]");
  if (filler) {
    const says = hcSays(["cards", "story", "preview", "preview-home", "preview-away", "venue", "coach", "stars", "form", "values", "h2h"], 8);
    const sig = says.join("|");
    if (filler.dataset.sig !== sig) {
      filler.dataset.sig = sig;
      filler.replaceChildren(says.length ? hcList(says) : h("p", { class: "faint" }, ui("各區資料載入中，知識卡、故事、前瞻的重點會自動排進來。")));
    }
  }
  if (live) {
    const says = hcSays(["inplay", "pred", "prediction", "moves"], 6);
    const sig = says.join("|");
    if (live.dataset.sig !== sig) {
      live.dataset.sig = sig;
      const base = JSON.parse(live.dataset.base || "[]");
      const all = [...says, ...base.filter((x) => !says.includes(x))];
      live.replaceChildren(all.length ? hcList(all) : h("p", { class: "faint" }, ui("盤口資料載入中。")));
    }
  }
}

function hcWatch() {
  const app = document.getElementById("app") || document.body;
  if (!hcObs && typeof MutationObserver === "function") {
    hcObs = new MutationObserver(() => { clearTimeout(hcTimer); hcTimer = setTimeout(hcFill, 450); });
    hcObs.observe(app, { childList: true, subtree: true });
  }
  setTimeout(hcFill, 0);
}

/* ctx：{ sport, home, away, comp, kickoff, venue, phase, score, fav, favWhy, dog, dogWhy, odds: [盤口重點句], next } */
function hostCheck(ctx) {
  const foot = ctx.sport === "football";
  const H = ctx.home;
  const A = ctx.away;
  const when = hcWhen(ctx.kickoff);
  const pre = ctx.phase === "pre";
  const live = ctx.phase === "live";
  const comp = ctx.comp ? `${ctx.comp}，` : "";
  const sec = h("section", { class: "block panel anchor-card hc-card", id: "hostcheck" },
    h("h2", null, ui("📋 主播評分檢查（每項都有可念的內容）")),
    h("p", { class: "faint" }, ui("依公司評分表逐項準備；「福利」改成滾盤盤口分析。點開每一項就能複製。")));

  // 1 開場歡迎
  sec.append(hcItem(1, "開場歡迎", "30 秒內歡迎＋賽事介紹", hcList([
    `哈囉各位觀眾大家好，歡迎來到直播間，我是萊恩！${when}${comp}${A} 對上 ${H}${ctx.venue ? `，比賽在 ${ctx.venue}` : ""}。`,
    ctx.fav ? `賽前看好的是 ${ctx.fav}${ctx.favWhy ? `，因為${ctx.favWhy}` : ""}；但 ${ctx.dog} 有沒有機會爆冷，等等一起看！` : `兩隊實力接近，這場會非常好看！`,
    "新朋友先點關注、留言跟我說你支持哪一隊，我們馬上開始！"
  ]), pre));

  // 2 人設建立
  sec.append(hcItem(2, "人設建立", "明確支持隊伍／觀點", h("div", null,
    hcList([
      ctx.fav ? `我今天站 ${ctx.fav}！${ctx.favWhy ? `理由很簡單：${ctx.favWhy}。` : ""}輸了我認，大家來監督！` : null,
      ctx.dog ? `我今天反過來挺 ${ctx.dog}！${ctx.dogWhy ? `${ctx.dogWhy}，` : ""}冷門才有故事，一起見證！` : null,
      `我的觀點：這場勝負關鍵在${foot ? "中場控球跟定位球" : "籃板和失誤"}，誰在這裡贏，誰就拿下比賽。`
    ]),
    h("p", { class: "faint" }, ui("選一個立場就整場堅持，進球或落後時都回扣這個立場，人設才會鮮明。")))));

  // 3 平淡期
  sec.append(hcItem(3, "平淡期", "無 30 秒以上冷場", h("div", null,
    h("p", { class: "faint" }, ui(`冷場超過 20 秒就念一條；${foot ? "死球、傷停、換人" : "暫停、罰球、換人"}時最好用。`)),
    h("div", { "data-hc": "filler" }, h("p", { class: "faint" }, ui("整理中…"))))));

  // 4 精彩鏡頭
  const hl = foot ? [
    `這球漂亮在哪？看傳球路線：中場一腳直塞穿透兩條防線，前鋒的反越位時機抓得剛好。`,
    `進球前那一次換位很關鍵：邊路拉開、中路後插上，${A} 的防線被扯出空檔。`,
    `門將這一撲不是運氣：站位先封近角，重心壓低，才來得及反應。`,
    `這次反擊從斷球到射門不到 10 秒，就是 ${H} 一直練的轉換速度。`
  ] : [
    `這球漂亮在哪？擋拆後防守換防慢半拍，持球者直接切進禁區。`,
    `看無球跑動：底線空切把防守者帶走，外線就空出來了。`,
    `這個封阻是時機：等對手出手才起跳，沒有被假動作騙到。`,
    `快攻從籃板到得分不到 5 秒，這就是轉換進攻的威力。`
  ];
  sec.append(hcItem(4, "精彩鏡頭", "有分析，不只喊好球", h("div", null,
    hcList(hl),
    h("p", { class: "faint" }, ui("公式：先喊一句情緒（「漂亮！」），再補一句『為什麼漂亮』（路線／跑位／時機／數據）。")))));

  // 5 互動（每小時 ≥ 5 次）
  const times = foot
    ? [["開賽前", `你覺得誰會贏？${H} 扣 1、平手扣 0、${A} 扣 2！`], ["15 分鐘", "第一個進球會在幾分鐘？留言猜！"], ["30 分鐘", "上半場到目前為止，誰踢得比較好？"], ["中場休息", "下半場會不會有進球？會的扣 1、不會扣 2！"], ["60 分鐘", "如果你是教練，現在要換誰上場？"], ["75 分鐘", "最後 15 分鐘，比分還會不會變？"], ["終場", "今天的 MVP 你投給誰？"]]
    : [["開賽前", `你覺得誰會贏？${H} 扣 1、${A} 扣 2！`], ["第 1 節結束", "第一節誰打得比較順？"], ["第 2 節", "半場比分你猜多少？留言！"], ["中場", "下半場誰會打出一波流？"], ["第 3 節", "目前全場最佳是誰？"], ["第 4 節", "最後五分鐘，誰能關鍵得分？"], ["終場", "今天的 MVP 你投給誰？"]];
  sec.append(hcItem(5, "互動", "每小時 ≥ 5 次", h("div", null,
    h("ul", { class: "anchor-list" }, times.map(([t, s]) => {
      const b = h("button", { class: "anchor-copy", type: "button" }, ui("複製"));
      b.addEventListener("click", () => copyText(s, b));
      return h("li", { class: "anchor-li" }, h("span", { class: "anchor-tag ask" }, ui(t)), " ", h("span", { class: "anchor-say" }, s), " ", b);
    })),
    h("p", { class: "faint" }, ui(`一場 ${foot ? "約 2 小時" : "約 2 小時"}，照上面時間點念就有 7 次，超過每小時 5 次。`)))));

  // 6 回應彈幕
  sec.append(hcItem(6, "回應彈幕", "積極回應", hcList([
    "「誰會贏？」→ 謝謝○○問！我站 " + (ctx.fav || H) + "，理由我剛剛說了，你站哪邊？",
    "「裁判黑哨」→ ○○你的心情我懂！我們看重播：這球的判罰依據是……大家覺得呢？",
    "「比分多少？」→ 歡迎剛進來的朋友！目前 " + (ctx.score || "還沒開賽") + "，先點個關注不迷路！",
    "「盤口怎麼看？」→ 好問題！看板模型的看法是：" + (ctx.odds?.[0] || "等等我在盤口分析那段詳細講") + "（僅供參考）。",
    "「好無聊」→ 馬上給你一個冷知識！（接平淡期素材第一條）"
  ]), false));

  // 7 留人
  sec.append(hcItem(7, "留人", "高潮後引導互動", hcList([
    `先別走！這球之後比賽才真的開始，${ctx.next || "接下來落後的一方一定會換人反撲"}。`,
    "剛剛那一下你們覺得是不是全場最佳？刷個 666，等等重播再分析一次！",
    "還有更刺激的：接下來 10 分鐘是比賽最關鍵的時段，留下來一起看！"
  ]), live));

  // 8 情緒
  sec.append(hcItem(8, "情緒", "真實自然", h("div", null,
    hcList([
      "開場：輕鬆、像跟朋友聊天（「今天這場我等很久了！」）",
      "進球／關鍵球：音量拉高、語速加快，喊完停一拍再分析",
      "支持的隊落後：真心可惜，但給希望（「還有時間，別放棄！」）",
      "爆冷：驚訝不做作（「這我真的沒想到！」）",
      "平淡期：放慢、講故事，不要硬嗨"
    ]),
    h("p", { class: "faint" }, ui("避免每次都用同一句台詞；同一個情緒準備 2～3 種說法輪流用。")))));

  // 9 滾盤盤口分析（取代福利）
  sec.append(hcItem(9, "滾盤盤口分析（取代福利）", "把盤口講成觀眾聽得懂的判斷", h("div", null,
    h("div", { "data-hc": "odds", "data-base": JSON.stringify(ctx.odds || []) }, h("p", { class: "faint" }, ui("整理中…"))),
    h("p", { class: "faint" }, ui("念盤口時一定加「看板模型」「僅供參考」，不要說成穩贏。")))));

  // 10 總節奏
  const plan = foot
    ? ["開賽前 5 分鐘：開場歡迎＋人設＋第一次互動", "0–15 分：描述比賽＋開場盤口看法", "15–45 分：每 10 分鐘輪流『比賽描述→數據→互動』", "中場休息：上半場重點覆盤＋滾盤盤口分析＋互動", "45–75 分：換人、戰術調整解讀", "75–90 分：拉高情緒、留人、預告終場", "終場：結果、立場回顧（站對站錯都要說）、MVP 互動"]
    : ["開賽前 5 分鐘：開場歡迎＋人設＋第一次互動", "每節前段：描述比賽、點出關鍵對位", "暫停／罰球：平淡期素材或數據", "每節結束：節次覆盤＋互動", "中場：上半場覆盤＋滾盤盤口分析", "第 4 節：拉高情緒、留人、關鍵球分析", "終場：結果、立場回顧、MVP 互動"];
  sec.append(hcItem(10, "總節奏", "無機械解說", h("div", null,
    hcList(plan),
    h("p", { class: "faint" }, ui("三種內容輪流：比賽描述（事實）→ 數據（計算）→ 互動（問題），不要連續 3 句都是同一種。")))));

  hcWatch();
  return sec;
}
