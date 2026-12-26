"use strict";
const $ = (id) => document.getElementById(id);
let INDEX = [];
let current = null;
let cryptoKey = null;

const b64ToBuf = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const bufToB64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));

async function deriveKey(account, password) {
  const meta = await (await fetch("data/meta.json")).json();
  const base = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(account + "\n" + password),
    "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: b64ToBuf(meta.salt),
      iterations: meta.iterations, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, true, ["decrypt"]);
}

async function decryptJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(res.status);
  const buf = b64ToBuf((await res.text()).replace(/\s+/g, ""));
  const gz = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: buf.slice(0, 12) }, cryptoKey, buf.slice(12));
  const stream = new Blob([gz]).stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(await new Response(stream).text());
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

const BASIC_CATS = ["投資觀念與方法", "技術分析", "期權與避險", "估值與財報", "總經與市場運作"];
const BEGINNER_ROUTE = [1, 3, 4, 9, 33, 2, 57, 58, 10, 22];
const openKeys = new Set(["entry:學基礎", "entry:看當下"]);
let navInit = false;

function epButton(r, badge) {
  return `<button type="button" class="ep-item${r.ep === current ? " active" : ""}" data-ep="${r.ep}">
     <span class="no">第${r.ep}期</span>${esc(r.title)}${badge ? `<span class="badge">${esc(badge)}</span>` : ""}<span class="dur">${esc(r.dur || "")}</span>
   </button>`;
}
function group(key, title, count, inner, cls) {
  const open = openKeys.has(key) ? " open" : "";
  return `<details class="nav-group ${cls || ""}" data-key="${esc(key)}"${open}>
    <summary>${esc(title)}<span class="gcount">${count}</span></summary>${inner}</details>`;
}
function alsoParts(r) {
  if (!r.also) return null;
  const [cat, sub] = r.also.split("｜");
  return { cat, sub: sub || "" };
}
function inBasicGroup(r, cat, sub) {
  if (r.entry === "學基礎" && r.cat === cat && r.sub === sub) return true;
  const a = alsoParts(r);
  return !!(a && a.cat === cat && a.sub === sub);
}
function renderBasics() {
  const route = BEGINNER_ROUTE.map((ep) => INDEX.find((r) => r.ep === ep)).filter(Boolean);
  let html = `<div class="route"><div class="route-title">新手路線（依序看）</div>` +
    route.map((r, i) => `<button type="button" class="route-chip${r.ep === current ? " active" : ""}" data-ep="${r.ep}">${i + 1}. 第${r.ep}期</button>`).join("") +
    `</div>`;
  for (const cat of BASIC_CATS) {
    const subs = [...new Set(INDEX.filter((r) => r.entry === "學基礎" && r.cat === cat).map((r) => r.sub))];
    let catInner = "", catCount = 0;
    for (const sub of subs) {
      const items = INDEX.filter((r) => inBasicGroup(r, cat, sub)).sort((a, b) => a.ep - b.ep);
      catCount += items.length;
      catInner += group(`sub:${cat}|${sub}`, sub, items.length,
        items.map((r) => epButton(r, r.entry !== "學基礎" ? "另收" : "")).join(""), "sub-group");
    }
    html += group(`cat:${cat}`, cat, catCount, catInner, "cat-group");
  }
  return html;
}
function renderCurrent() {
  const guide = INDEX.find((r) => r.ep === 79);
  const items = INDEX.filter((r) => r.entry === "看當下").sort((a, b) => b.ep - a.ep);
  return `<p class="nav-note">最新財報與前瞻，數字待核對，引用前請核對原音檔。</p>` +
    (guide ? epButton(guide, "財報表格說明書") : "") +
    items.map((r) => epButton(r)).join("");
}
function renderHistory() {
  const hist = INDEX.filter((r) => r.entry === "歷史資料");
  const alsoHist = INDEX.filter((r) => {
    const a = alsoParts(r);
    return r.entry !== "歷史資料" && a && ["每週財報", "大盤與板塊", "產業題材與個股"].includes(a.cat);
  });
  const all = [...hist, ...alsoHist];
  const years = [...new Set(all.map((r) => r.year || 0))].sort((a, b) => b - a);
  let html = `<p class="nav-note">舊財報與過去題材，依年份收合；年份為節目標題年份，少數為前後期推定。</p>`;
  for (const y of years) {
    const inYear = all.filter((r) => (r.year || 0) === y);
    let inner = "";
    const quarters = ["Q4", "Q3", "Q2", "Q1", "Q3 Q4"];
    for (const q of quarters) {
      const items = inYear.filter((r) => r.cat === "每週財報" && r.sub === q).sort((a, b) => b.ep - a.ep);
      if (items.length) inner += group(`hist:${y}:${q}`, `${q} 財報`, items.length,
        items.map((r) => epButton(r)).join(""), "sub-group");
    }
    const attached = inYear.filter((r) => { const a = alsoParts(r); return a && a.cat === "每週財報"; })
      .sort((a, b) => b.ep - a.ep);
    if (attached.length) inner += group(`hist:${y}:attached`, "教學集附財報", attached.length,
      attached.map((r) => epButton(r, "另收")).join(""), "sub-group");
    for (const cat of ["大盤與板塊", "產業題材與個股"]) {
      const items = inYear.filter((r) => r.cat === cat ||
        (alsoParts(r) && alsoParts(r).cat === cat)).sort((a, b) => b.ep - a.ep);
      if (items.length) inner += group(`hist:${y}:${cat}`, cat, items.length,
        items.map((r) => epButton(r, r.entry !== "歷史資料" ? "另收" : "")).join(""), "sub-group");
    }
    html += group(`hist:${y}`, y ? `${y} 年` : "年份未標（存疑）", inYear.length, inner, "cat-group");
  }
  return html;
}
function openGroupsForCurrent() {
  const r = INDEX.find((x) => x.ep === current);
  if (!r) return;
  openKeys.add("entry:" + r.entry);
  if (r.entry === "學基礎") { openKeys.add("cat:" + r.cat); openKeys.add(`sub:${r.cat}|${r.sub}`); }
  if (r.entry === "歷史資料") openKeys.add(`hist:${r.year || 0}`);
}
function renderList(filter) {
  const q = (filter || "").trim().toLowerCase();
  if (!navInit) {
    for (const cat of BASIC_CATS) openKeys.add("cat:" + cat);
    navInit = true;
  }
  openGroupsForCurrent();
  if (q) {
    const items = INDEX.filter((r) =>
      String(r.ep) === q || ("第" + r.ep + "期").includes(q) ||
      r.title.toLowerCase().includes(q) ||
      (r.cat + r.sub + r.entry).toLowerCase().includes(q))
      .sort((a, b) => b.ep - a.ep);
    $("count").textContent = `找到 ${items.length} 集（共 ${INDEX.length} 集，跨三入口不重複）`;
    $("epList").innerHTML = items.map((r) => epButton(r, r.entry)).join("") ||
      `<p style="padding:12px;color:var(--muted)">沒有符合的集數，換個關鍵字試試。</p>`;
  } else {
    const n = (e) => INDEX.filter((r) => r.entry === e).length;
    $("count").textContent = `共 ${INDEX.length} 集：學基礎 ${n("學基礎")}・看當下 ${n("看當下")}・歷史資料 ${n("歷史資料")}`;
    $("epList").innerHTML =
      group("entry:學基礎", "學基礎", n("學基礎"), renderBasics(), "entry-group") +
      group("entry:看當下", "看當下", n("看當下"), renderCurrent(), "entry-group") +
      group("entry:歷史資料", "歷史資料", n("歷史資料"), renderHistory(), "entry-group");
  }
  document.querySelectorAll(".ep-item,.route-chip").forEach((b) =>
    b.addEventListener("click", () => {
      location.hash = "ep=" + b.dataset.ep;
      $("sidebar").classList.remove("open");
    }));
  document.querySelectorAll("details.nav-group").forEach((d) =>
    d.addEventListener("toggle", () => {
      if (d.open) openKeys.add(d.dataset.key); else openKeys.delete(d.dataset.key);
    }));
}

async function loadEpisode(ep) {
  current = ep;
  renderList($("search").value);
  const active = document.querySelector(".ep-item.active");
  if (active) active.scrollIntoView({ block: "nearest" });
  $("epTitle").textContent = "載入中…";
  let d;
  try {
    d = await decryptJson(`data/ep${String(ep).padStart(3, "0")}.enc.txt`);
  } catch (e) {
    $("epTitle").textContent = `第${ep}期資料載入失敗`;
    $("summary").innerHTML = "<p>請確認網站是透過 http(s) 開啟（GitHub Pages 或本機伺服器），直接雙擊 index.html 時瀏覽器會擋下資料讀取。</p>";
    $("transcript").innerHTML = "";
    return;
  }
  document.title = `第${d.ep}期 ${d.title}｜视野环球财经`;
  $("epTitle").textContent = `第${d.ep}期　${d.title}`;
  const last = d.segments.length ? d.segments[d.segments.length - 1].e : "";
  const rec0 = INDEX.find((r) => r.ep === ep);
  let meta = `共 ${d.segments.length} 段逐字稿` + (last ? `・約 ${last}` : "");
  if (rec0 && rec0.entry) {
    meta += `・${rec0.entry}｜${rec0.cat}${rec0.sub ? "｜" + rec0.sub : ""}`;
    if (rec0.year) meta += `・${rec0.year_inferred ? "約" : ""}${rec0.year}年${rec0.year_inferred ? "（推定）" : ""}`;
    if (rec0.entry === "看當下") meta += "・數字待核對";
    if (ep === 79) meta += "・財報表格說明書";
    if (ep === 101 || ep === 200) meta += "・方法可學，當時行情判斷已過時";
  }
  $("epMeta").textContent = meta;
  $("prevBtn").disabled = ep <= 1;
  $("nextBtn").disabled = ep >= 314;
  $("player").src = d.drive_id
    ? `https://drive.google.com/file/d/${encodeURIComponent(d.drive_id)}/preview`
    : "about:blank";
  const rec = INDEX.find((r) => r.ep === ep);
  const yt = $("ytLink");
  if (rec && rec.youtube_id) {
    yt.href = `https://www.youtube.com/watch?v=${encodeURIComponent(rec.youtube_id)}`;
    yt.hidden = false;
  } else {
    yt.removeAttribute("href");
    yt.hidden = true;
  }
  $("summary").innerHTML = d.summary_html;
  $("transcript").innerHTML = d.segments.map((s) =>
    `<div class="seg"><div class="ts">${esc(s.t)}</div><p>${esc(s.x)}</p></div>`).join("");
  $("summaryPanel").scrollTop = 0;
  $("transcriptPanel").scrollTop = 0;
  window.scrollTo({ top: 0 });
}

function epFromHash() {
  const m = location.hash.match(/ep=(\d{1,3})/);
  const ep = m ? parseInt(m[1], 10) : 314;
  return Math.min(314, Math.max(1, ep));
}

function setTab(which) {
  const sum = which === "summary";
  $("tabSummary").classList.toggle("active", sum);
  $("tabTranscript").classList.toggle("active", !sum);
  if (window.innerWidth <= 1100) {
    $("summaryPanel").classList.toggle("hidden", !sum);
    $("transcriptPanel").classList.toggle("hidden", sum);
  } else {
    $("summaryPanel").classList.remove("hidden");
    $("transcriptPanel").classList.remove("hidden");
  }
}

$("search").addEventListener("input", (e) => renderList(e.target.value));
$("prevBtn").addEventListener("click", () => { location.hash = "ep=" + (current - 1); });
$("nextBtn").addEventListener("click", () => { location.hash = "ep=" + (current + 1); });
$("menuBtn").addEventListener("click", () => $("sidebar").classList.toggle("open"));
$("tabSummary").addEventListener("click", () => setTab("summary"));
$("tabTranscript").addEventListener("click", () => setTab("transcript"));
window.addEventListener("resize", () =>
  setTab($("tabSummary").classList.contains("active") ? "summary" : "transcript"));
window.addEventListener("hashchange", () => loadEpisode(epFromHash()));

async function enterApp() {
  INDEX = await decryptJson("data/index.enc.txt");
  $("loginGate").hidden = true;
  $("appRoot").hidden = false;
  setTab("summary");
  loadEpisode(epFromHash());
}

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("loginBtn");
  btn.disabled = true;
  $("loginError").textContent = "";
  try {
    cryptoKey = await deriveKey($("loginUser").value.trim(), $("loginPass").value);
    await enterApp();
    const raw = await crypto.subtle.exportKey("raw", cryptoKey);
    sessionStorage.setItem("rhinoKey", bufToB64(raw));
  } catch (err) {
    cryptoKey = null;
    $("loginError").textContent = "帳號或密碼不正確，請再試一次。";
  } finally {
    btn.disabled = false;
  }
});

(async function init() {
  const saved = sessionStorage.getItem("rhinoKey");
  if (!saved) return;
  try {
    cryptoKey = await crypto.subtle.importKey(
      "raw", b64ToBuf(saved), { name: "AES-GCM", length: 256 }, true, ["decrypt"]);
    await enterApp();
  } catch (e) {
    sessionStorage.removeItem("rhinoKey");
    cryptoKey = null;
  }
})();
