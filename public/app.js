"use strict";

const $ = selector => document.querySelector(selector);
const state = { lessons: [], activities: [], dialects: [], dialect: "sixian", favorites: [], practice: {}, currentIndex: 0, scene: "all", slow: false, repeat: false, toastTimer: null, mediaRecorder: null, chunks: [], recordingTimer: null, recordingUrl: null };
const today = new Date().toLocaleDateString("sv-SE");
const dayNames = ["日", "一", "二", "三", "四", "五", "六"];
const STORAGE_KEY = "ha-learning-state-v1";

function saveLocalState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ dialect: state.dialect, favorites: state.favorites, practice: state.practice })); } catch { /* Storage may be disabled or full. */ } }
function loadLocalState() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch { return null; } }

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
async function api(url, options = {}) {
  const response = await fetch(url, { headers: { "Content-Type": "application/json" }, ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "連線時發生問題，請稍後再試。");
  return data;
}
function toast(message) {
  const el = $("#toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => el.classList.remove("show"), 2500);
}
function getLessons() { return state.lessons.filter(item => state.scene === "all" || item.category === state.scene); }
function getCurrentLesson() { const list = getLessons(); return list.length ? list[state.currentIndex % list.length] : null; }
function updateDayLabels() {
  const date = new Date(); $("#today-label").textContent = `${date.getMonth() + 1} 月 ${date.getDate()} 日，星期${dayNames[date.getDay()]}`;
}
function renderDialect() {
  const select = $("#dialect-select");
  select.innerHTML = state.dialects.map(d => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`).join("");
  select.value = state.dialect;
  const dialect = state.dialects.find(d => d.id === state.dialect);
  $("#dialect-note").textContent = dialect ? `${dialect.name}｜${dialect.region}。聲調、音韻與部分詞彙和其他腔調有所不同。` : "";
}
function renderSceneOptions() {
  const select = $("#scene-select");
  [...new Set(state.lessons.map(x => x.category))].forEach(scene => {
    const option = document.createElement("option"); option.value = scene; option.textContent = scene; select.append(option);
  });
}
function renderLesson() {
  const list = getLessons(); const lesson = getCurrentLesson();
  $("#lesson-total").textContent = String(list.length).padStart(2, "0");
  $("#lesson-number").textContent = String(list.length ? state.currentIndex + 1 : 0).padStart(2, "0");
  const dots = $("#card-dots"); dots.replaceChildren();
  list.forEach((_, i) => { const dot = document.createElement("button"); dot.className = `card-dot${i === state.currentIndex ? " active" : ""}`; dot.setAttribute("aria-label", `第 ${i + 1} 句`); dot.addEventListener("click", () => { state.currentIndex = i; renderLesson(); }); dots.append(dot); });
  if (!lesson) { $("#lesson-title").textContent = "這個情境還沒有句型"; $("#lesson-zh").textContent = "試試其他情境，或稍後再回來看看。"; $("#lesson-hakka").textContent = ""; $("#lesson-roman").textContent = ""; $("#lesson-tip").textContent = ""; $("#lesson-category").textContent = "—"; $("#lesson-duration").textContent = "◷ —"; $("#lesson-index").textContent = "00"; $("#favorite-button").classList.remove("is-favorite"); $("#complete-button").disabled = true; return; }
  $("#lesson-category").textContent = lesson.category; $("#lesson-duration").textContent = `◷ ${lesson.duration}`;
  $("#lesson-title").textContent = lesson.title; $("#lesson-zh").textContent = lesson.zh;
  $("#lesson-hakka").textContent = lesson.hak; $("#lesson-roman").textContent = lesson.roman;
  $("#lesson-tip").textContent = lesson.tip; $("#lesson-index").textContent = String(state.currentIndex + 1).padStart(2, "0");
  const d = state.dialects.find(item => item.id === state.dialect); $("#dialect-inline").textContent = d ? `（${d.name}）` : "";
  $("#pronunciation-notice").textContent = lesson.draft ? "示範句為試作內容，客語說法與標音尚待母語者校訂。" : "";
  $("#audio-note").textContent = lesson.audio ? "客語示範音檔" : "尚無校訂音檔";
  const fav = state.favorites.includes(lesson.id); $("#favorite-button").classList.toggle("is-favorite", fav); $("#favorite-button").textContent = fav ? "♥" : "♡";
  const completed = (state.practice[today] || []).includes(lesson.id); $("#complete-button").disabled = completed; $("#complete-button").textContent = completed ? "✓ 今天完成了" : "✓ 完成練習";
  $("#side-count").textContent = String(state.practice[today]?.length || 0).padStart(2, "0");
}
function renderProgress() {
  const wrap = $("#week-bars"); wrap.replaceChildren(); const now = new Date(); const mondayOffset = (now.getDay() + 6) % 7;
  const days = Array.from({ length: 7 }, (_, i) => { const date = new Date(now); date.setDate(now.getDate() - mondayOffset + i); return date; });
  days.forEach(date => {
    const key = date.toLocaleDateString("sv-SE"); const count = (state.practice[key] || []).length;
    const col = document.createElement("div"); col.className = "day-col";
    col.innerHTML = `<div class="bar-track"><div class="bar-fill${key === today ? " today" : ""}" style="height:${count ? Math.min(100, count * 46) : 0}%"></div></div><span class="day-label${key === today ? " today" : ""}">${dayNames[date.getDay()]}</span>`; wrap.append(col);
  });
  const total = days.reduce((sum, date) => sum + (state.practice[date.toLocaleDateString("sv-SE")] || []).length, 0);
  $("#weekly-total").textContent = total; $("#streak-count").textContent = calculateStreak();
  $("#side-count").textContent = String(state.practice[today]?.length || 0).padStart(2, "0");
}
function calculateStreak() {
  let n = 0; const date = new Date();
  if (!(state.practice[date.toLocaleDateString("sv-SE")] || []).length) date.setDate(date.getDate() - 1);
  while ((state.practice[date.toLocaleDateString("sv-SE")] || []).length) { n++; date.setDate(date.getDate() - 1); }
  return n;
}
function renderFavorites() {
  const wrap = $("#favorites-list"); wrap.replaceChildren();
  const items = state.lessons.filter(lesson => state.favorites.includes(lesson.id));
  if (!items.length) { wrap.innerHTML = '<div class="empty-state">還沒有收藏的句子。遇到喜歡的句型，按下右上角的 ♡ 就能收起來。</div>'; return; }
  items.forEach(lesson => {
    const card = document.createElement("article"); card.className = "saved-card";
    card.innerHTML = `<div class="saved-card-top"><span class="tag category-tag">${escapeHtml(lesson.category)}</span><button class="icon-button is-favorite" aria-label="取消收藏 ${escapeHtml(lesson.title)}">♥</button></div><h3>${escapeHtml(lesson.title)}</h3><p>${escapeHtml(lesson.zh)}</p><p class="phrase-small">${escapeHtml(lesson.hak)}</p><button class="text-button open-favorite">回到這句 →</button>`;
    card.querySelector(".icon-button").addEventListener("click", () => toggleFavorite(lesson.id));
    card.querySelector(".open-favorite").addEventListener("click", () => { state.scene = "all"; $("#scene-select").value = "all"; state.currentIndex = state.lessons.findIndex(x => x.id === lesson.id); renderLesson(); switchView("learn"); });
    wrap.append(card);
  });
}
function renderActivities() {
  const area = $("#area-filter").value; const topic = $("#topic-filter").value;
  const items = state.activities.filter(a => (area === "all" || a.area === area) && (topic === "all" || a.topic === topic));
  const wrap = $("#activities-list"); wrap.replaceChildren();
  if (!items.length) { wrap.innerHTML = '<div class="empty-state">目前沒有符合條件的活動。</div>'; return; }
  items.forEach(item => {
    const card = document.createElement("article"); card.className = "activity-card";
    card.innerHTML = `<div class="activity-visual">✳</div><div><div class="activity-meta"><span>${escapeHtml(item.area)}</span><span>${escapeHtml(item.topic)}</span></div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.organizer)} · ${escapeHtml(item.description)}</p></div><div class="activity-date">${escapeHtml(item.dateLabel)}</div>`; wrap.append(card);
  });
}
function populateActivityFilters() {
  const areas = [...new Set(state.activities.map(a => a.area))]; const topics = [...new Set(state.activities.map(a => a.topic))];
  areas.forEach(value => { const o = document.createElement("option"); o.value = value; o.textContent = value; $("#area-filter").append(o); });
  topics.forEach(value => { const o = document.createElement("option"); o.value = value; o.textContent = value; $("#topic-filter").append(o); }); renderActivities();
}
function switchView(name) {
  document.querySelectorAll(".view-section").forEach(section => section.classList.toggle("active", section.id === `view-${name}`));
  document.querySelectorAll("[data-view]").forEach(button => button.classList.toggle("active", button.dataset.view === name));
  const labels = { learn: "今日學習", favorites: "我的收藏", activity: "活動交流" }; $("#crumb-current").textContent = labels[name] || labels.learn;
  if (name === "favorites") renderFavorites(); if (name === "activity") renderActivities(); window.scrollTo({ top: 0, behavior: "smooth" });
}
async function toggleFavorite(id) {
  const previous = [...state.favorites]; state.favorites = state.favorites.includes(id) ? state.favorites.filter(x => x !== id) : [...state.favorites, id]; saveLocalState(); renderLesson(); renderFavorites();
  try { const result = await api(`/api/favorites/${encodeURIComponent(id)}`, { method: "PUT" }); state.favorites = result.favorites; saveLocalState(); renderLesson(); renderFavorites(); }
  catch { toast("已在此裝置更新收藏；連線後端同步暫時未成功。"); return; }
  toast(state.favorites.includes(id) ? "已收藏這句" : "已從收藏移除");
}
async function recordPractice(lesson) {
  if ((state.practice[today] || []).includes(lesson.id)) return;
  state.practice[today] = [...new Set([...(state.practice[today] || []), lesson.id])]; saveLocalState(); renderProgress(); renderLesson();
  try { const result = await api("/api/practice", { method: "POST", body: JSON.stringify({ lessonId: lesson.id, date: today, completed: true }) }); state.practice[today] = result.lessonIds; saveLocalState(); renderProgress(); renderLesson(); }
  catch { toast("練習已記在此裝置；連線後端同步暫時未成功。"); return; }
  toast("今天多完成了一句，做得很好！");
}
function speakLesson() {
  const lesson = getCurrentLesson(); if (!lesson) return;
  if (lesson.audio) { const audio = new Audio(lesson.audio); audio.playbackRate = state.slow ? 0.78 : 1; audio.play().catch(() => toast("音檔目前無法播放。")); if (state.repeat) audio.addEventListener("ended", () => { audio.currentTime = 0; audio.play().catch(() => {}); }); return; }
  if (!window.speechSynthesis) { toast("此瀏覽器不支援語音播放，請查看句型文字。"); return; }
  if (lesson.draft) toast("目前以瀏覽器中文語音試播，並非客語標準發音。");
  window.speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(lesson.zh); utterance.lang = "zh-TW"; utterance.rate = state.slow ? 0.72 : 0.92;
  const play = () => { window.speechSynthesis.speak(utterance); if (state.repeat) utterance.onend = () => { utterance.onend = null; setTimeout(() => window.speechSynthesis.speak(utterance), 220); }; };
  play();
}
function formatTime(seconds) { return `0:${String(seconds).padStart(2, "0")}`; }
async function beginRecording() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast("這個瀏覽器不支援錄音，請使用較新的瀏覽器並在安全連線下開啟。"); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); state.chunks = []; state.mediaRecorder = new MediaRecorder(stream);
    state.mediaRecorder.ondataavailable = event => { if (event.data.size) state.chunks.push(event.data); };
    state.mediaRecorder.onstop = () => {
      stream.getTracks().forEach(track => track.stop()); if (!state.chunks.length) return;
      if (state.recordingUrl) URL.revokeObjectURL(state.recordingUrl);
      state.recordingUrl = URL.createObjectURL(new Blob(state.chunks, { type: state.mediaRecorder.mimeType || "audio/webm" })); $("#recording-audio").src = state.recordingUrl; $("#recording-result").hidden = false;
      $("#record-label").textContent = "再錄一次"; $("#record-button").classList.remove("recording"); $("#record-timer").textContent = ""; clearInterval(state.recordingTimer);
      const lesson = getCurrentLesson(); if (lesson) recordPractice(lesson);
    };
    state.mediaRecorder.start(); $("#record-button").classList.add("recording"); $("#record-label").textContent = "完成並回聽"; let seconds = 0; $("#record-timer").textContent = formatTime(seconds);
    state.recordingTimer = setInterval(() => { seconds++; $("#record-timer").textContent = formatTime(seconds); if (seconds >= 30) stopRecording(); }, 1000);
  } catch (error) { toast(error.name === "NotAllowedError" ? "尚未取得麥克風權限；你也可以先用聽讀方式練習。" : "無法啟動麥克風，請確認裝置設定後再試。" ); }
}
function stopRecording() { if (state.mediaRecorder?.state === "recording") state.mediaRecorder.stop(); }
function toggleSetting(button, setting, label) { state[setting] = !state[setting]; button.classList.toggle("active", state[setting]); button.setAttribute("aria-pressed", String(state[setting])); button.querySelector("span").textContent = state[setting] ? "ON" : "OFF"; if (label) button.firstChild.textContent = `${label} `; }
async function init() {
  try {
    const [content, saved] = await Promise.all([api("/api/content"), api("/api/state")]);
    state.lessons = content.lessons; state.activities = content.activities; state.dialects = content.dialects;
    const local = loadLocalState(); const remoteIsEmpty = !(saved.favorites || []).length && !Object.keys(saved.practice || {}).length && (saved.dialect || "sixian") === "sixian";
    const preferred = remoteIsEmpty && local ? local : saved;
    state.dialect = preferred.dialect || "sixian"; state.favorites = preferred.favorites || []; state.practice = preferred.practice || {}; saveLocalState();
    updateDayLabels(); renderDialect(); renderSceneOptions(); renderLesson(); renderProgress(); populateActivityFilters();
  } catch (error) { toast(error.message); $("#lesson-title").textContent = "目前無法載入練習內容"; $("#lesson-zh").textContent = "請確認網路連線後重新整理頁面。"; }
  document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => switchView(button.dataset.view)));
  $("#dialect-select").addEventListener("change", async event => {
    state.dialect = event.target.value; renderDialect(); renderLesson();
    saveLocalState(); try { await api("/api/preferences", { method: "PUT", body: JSON.stringify({ dialect: state.dialect }) }); toast("已更新偏好腔調"); } catch { toast("偏好已存在此裝置，後端同步暫時未成功。"); }
  });
  $("#scene-select").addEventListener("change", event => { state.scene = event.target.value; state.currentIndex = 0; renderLesson(); });
  $("#favorite-button").addEventListener("click", () => { const lesson = getCurrentLesson(); if (lesson) toggleFavorite(lesson.id); });
  $("#prev-button").addEventListener("click", () => { const length = getLessons().length; if (length) { state.currentIndex = (state.currentIndex - 1 + length) % length; renderLesson(); } });
  $("#next-button").addEventListener("click", () => { const length = getLessons().length; if (length) { state.currentIndex = (state.currentIndex + 1) % length; renderLesson(); } });
  $("#complete-button").addEventListener("click", () => { const lesson = getCurrentLesson(); if (lesson) recordPractice(lesson); });
  $("#play-button").addEventListener("click", speakLesson);
  $("#speed-button").addEventListener("click", event => toggleSetting(event.currentTarget, "slow", "慢速"));
  $("#repeat-button").addEventListener("click", event => toggleSetting(event.currentTarget, "repeat", "重複"));
  $("#record-button").addEventListener("click", () => state.mediaRecorder?.state === "recording" ? stopRecording() : beginRecording());
  $("#discard-recording").addEventListener("click", () => { $("#recording-audio").pause(); $("#recording-audio").removeAttribute("src"); $("#recording-result").hidden = true; if (state.recordingUrl) URL.revokeObjectURL(state.recordingUrl); state.recordingUrl = null; toast("已清除這段錄音"); });
  $("#area-filter").addEventListener("change", renderActivities); $("#topic-filter").addEventListener("change", renderActivities);
}
init();
