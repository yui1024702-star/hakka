"use strict";

const express = require("express");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, "data"));
const PUBLIC_DIR = path.join(__dirname, "public");
const SEED_DIR = path.join(__dirname, "data");
const DIALECTS = new Set(["sixian", "hailu"]);
const MAX_FAVORITES = 500;

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb", strict: true }));
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

let writeQueue = Promise.resolve();
function saveJson(name, value) {
  const task = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const target = path.join(DATA_DIR, name);
    const temp = `${target}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
    await fs.rename(temp, target);
  });
  writeQueue = task.catch(() => {});
  return task;
}

function validDialect(value) { return typeof value === "string" && DIALECTS.has(value); }
function validDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}
function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.get("/api/content", asyncRoute(async (_req, res) => {
  const [lessons, activities, dialects] = await Promise.all([
    readJson(path.join(SEED_DIR, "lessons.json"), []),
    readJson(path.join(SEED_DIR, "activities.json"), []),
    readJson(path.join(SEED_DIR, "dialects.json"), [])
  ]);
  res.json({ lessons, activities, dialects });
}));

app.get("/api/state", asyncRoute(async (_req, res) => {
  const state = await readJson(path.join(DATA_DIR, "state.json"), { dialect: "sixian", favorites: [], practice: {} });
  res.json(state);
}));

app.put("/api/preferences", asyncRoute(async (req, res) => {
  const { dialect } = req.body || {};
  if (!validDialect(dialect)) return res.status(400).json({ error: "請選擇有效的腔調。" });
  const state = await readJson(path.join(DATA_DIR, "state.json"), { dialect: "sixian", favorites: [], practice: {} });
  state.dialect = dialect;
  await saveJson("state.json", state);
  res.json({ dialect: state.dialect });
}));

app.put("/api/favorites/:lessonId", asyncRoute(async (req, res) => {
  const id = req.params.lessonId;
  if (!/^[\w-]{1,80}$/.test(id)) return res.status(400).json({ error: "句型編號格式不正確。" });
  const lessons = await readJson(path.join(SEED_DIR, "lessons.json"), []);
  if (!lessons.some(item => item.id === id)) return res.status(404).json({ error: "找不到這張句型卡。" });
  const state = await readJson(path.join(DATA_DIR, "state.json"), { dialect: "sixian", favorites: [], practice: {} });
  const favorites = new Set(Array.isArray(state.favorites) ? state.favorites : []);
  if (favorites.has(id)) favorites.delete(id);
  else {
    if (favorites.size >= MAX_FAVORITES) return res.status(400).json({ error: "收藏已達上限，請先移除一些句型。" });
    favorites.add(id);
  }
  state.favorites = [...favorites];
  await saveJson("state.json", state);
  res.json({ favorites: state.favorites });
}));

app.post("/api/practice", asyncRoute(async (req, res) => {
  const { lessonId, date, completed } = req.body || {};
  if (typeof lessonId !== "string" || !/^[\w-]{1,80}$/.test(lessonId)) return res.status(400).json({ error: "句型編號格式不正確。" });
  if (!validDate(date) || date > new Date().toISOString().slice(0, 10)) return res.status(400).json({ error: "日期格式不正確。" });
  if (typeof completed !== "boolean") return res.status(400).json({ error: "練習狀態格式不正確。" });
  const lessons = await readJson(path.join(SEED_DIR, "lessons.json"), []);
  if (!lessons.some(item => item.id === lessonId)) return res.status(404).json({ error: "找不到這張句型卡。" });
  const state = await readJson(path.join(DATA_DIR, "state.json"), { dialect: "sixian", favorites: [], practice: {} });
  state.practice ||= {};
  const day = state.practice[date] || [];
  state.practice[date] = completed ? [...new Set([...day, lessonId])] : day.filter(id => id !== lessonId);
  await saveJson("state.json", state);
  res.json({ date, lessonIds: state.practice[date] });
}));

app.use(express.static(PUBLIC_DIR, { extensions: ["html"], maxAge: process.env.NODE_ENV === "production" ? "1h" : 0 }));
app.use("/api", (_req, res) => res.status(404).json({ error: "找不到這個 API。" }));
app.use((_req, res) => res.status(404).sendFile(path.join(PUBLIC_DIR, "index.html")));
app.use((error, _req, res, _next) => {
  if (error instanceof SyntaxError && "body" in error) return res.status(400).json({ error: "JSON 格式不正確。" });
  if (error.type === "entity.too.large") return res.status(413).json({ error: "傳送資料超過大小限制。" });
  console.error("Request failed:", error.message);
  res.status(500).json({ error: "服務暫時無法處理，請稍後再試。" });
});

app.listen(PORT, "0.0.0.0", () => console.log(`客語微學習 App listening on port ${PORT}`));
