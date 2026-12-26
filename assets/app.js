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

function renderList(filter) {
  const q = (filter || "").trim().toLowerCase();
  const items = INDEX.filter((r) =>
    !q || String(r.ep) === q || ("第" + r.ep + "期").includes(q) ||
    r.title.toLowerCase().includes(q));
  $("count").textContent = q
    ? `找到 ${items.length} 集（共 ${INDEX.length} 集）`
    : `共 ${INDEX.length} 集，新到舊`;
  $("epList").innerHTML = items.map((r) =>
    `<button type="button" class="ep-item${r.ep === current ? " active" : ""}" data-ep="${r.ep}">
       <span class="no">第${r.ep}期</span>${esc(r.title)}<span class="dur">${esc(r.dur || "")}</span>
     </button>`).join("") ||
    `<p style="padding:12px;color:var(--muted)">沒有符合的集數，換個關鍵字試試。</p>`;
  document.querySelectorAll(".ep-item").forEach((b) =>
    b.addEventListener("click", () => {
      location.hash = "ep=" + b.dataset.ep;
      $("sidebar").classList.remove("open");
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
  $("epMeta").textContent = `共 ${d.segments.length} 段逐字稿` + (last ? `・約 ${last}` : "");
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
