/* 查 ESPN 某些聯賽某幾天有沒有比賽（GitHub Actions 上跑；沙盒連不到 ESPN）
   用法：node tools/probe.js "soccer/jpn.w.1:20261123,soccer/afc.champions:20261124" */
const list = String(process.argv[2] || "").split(",").filter(Boolean);
(async () => {
  for (const item of list) {
    if (item.startsWith("raw=")) {
      const u = `https://site.api.espn.com/apis/site/v2/sports/${item.slice(4).replaceAll("~", "&")}`;
      try { const r = await fetch(u); const t = await r.text(); console.log(`== RAW ${u} → ${r.status}`); for (const ln of t.match(/.{1,3000}/gs) || []) console.log("RAWLINE " + ln); } catch (err) { console.log(`== RAW ERR ${err.message}`); }
      continue;
    }
    const [path, dates] = item.split(":");
    const url = `https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard${dates ? `?dates=${dates}` : ""}`;
    try {
      const r = await fetch(url);
      const j = r.ok ? await r.json() : {};
      const ev = (j.events || []).map((e) => `${e.date} ${e.name} [${e.id}] ${(e.competitions?.[0]?.competitors || []).map((c) => `${c.homeAway}:${c.team?.id}:${c.team?.displayName}`).join(" ")}`);
      console.log(`== ${path} ${dates || ""} → ${r.status} ${j.leagues?.[0]?.name || ""}`);
      for (const x of ev) console.log("   " + x);
    } catch (err) {
      console.log(`== ${path} ${dates || ""} → ERR ${err.message}`);
    }
  }
})();
