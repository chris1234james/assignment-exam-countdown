"use strict";

/* 作业考试倒计时看板（静态版）
   数据只存在访问者自己的浏览器 localStorage 里。 */

const STORAGE_KEY = "assignmentExamCountdown.v1";
const TZ = "Asia/Shanghai";

const NINJAS = [
  { name: "凯·火", color: "#d81e26", dark: "#8f0e18", band: "#f2b705", kai: true },
  { name: "杰·雷电", color: "#1f6fd6", dark: "#144a8f", band: "#0f2f57" },
  { name: "劳埃德·能量", color: "#1f9e4d", dark: "#146c34", band: "#c8ccd2" },
  { name: "赞·冰", color: "#eef1f4", dark: "#b9c2cc", band: "#f2b705" },
  { name: "寇·土", color: "#2b2b30", dark: "#101013", band: "#5a4632" },
  { name: "妮雅·水", color: "#8e2434", dark: "#5f1622", band: "#3aa6c9" },
  { name: "灰·钛金", color: "#9aa3ab", dark: "#626b73", band: "#d7dde2" },
];

const PRIORITY_LABEL = { high: "高优先级", mediumHigh: "中高优先级", normal: "中优先级", low: "低优先级" };

const EXAMPLE_ITEMS = [
  { kind: "homework", course: "计算机", title: "应用案例20和21", due: "2026-12-20T22:00:00+08:00", priority: "high" },
  { kind: "exam", course: "微积分", title: "微积分考试", due: "2026-12-22T09:00:00+08:00", priority: "high" },
  { kind: "exam", course: "舞蹈", title: "舞蹈考试", due: "2026-12-24T08:00:00+08:00", priority: "high" },
  { kind: "exam", course: "网球", title: "网球考试", due: "2026-12-25T14:00:00+08:00", priority: "mediumHigh" },
];

/* ---------- storage ---------- */
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.items)) return parsed;
    }
  } catch (e) { /* fall through to seed */ }
  const seeded = {
    seeded: true,
    lastCourse: "",
    items: EXAMPLE_ITEMS.map((ex, i) => ({
      id: "example-" + i,
      kind: ex.kind,
      course: ex.course,
      title: ex.title,
      due: ex.due,
      priority: ex.priority,
      submitVia: "",
      note: "",
      done: false,
      completedAt: null,
      isExample: true,
      createdAt: Date.now() + i,
    })),
  };
  saveState(seeded);
  return seeded;
}

function saveState(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* storage full/blocked */ }
}

let state = loadState();
const filters = { time: "all", kind: "all", course: "all" };

/* ---------- time helpers (Asia/Shanghai) ---------- */
const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short",
});

function shanghaiParts(date) {
  const out = {};
  for (const p of partsFmt.formatToParts(date)) out[p.type] = p.value;
  return out; // {year, month, day, hour, minute, weekday}
}

function dayNumber(date) {
  const p = shanghaiParts(date);
  return Date.UTC(+p.year, +p.month - 1, +p.day) / 86400000;
}

function formatDue(iso) {
  const d = new Date(iso);
  const p = shanghaiParts(d);
  const weekday = { Sun: "周日", Mon: "周一", Tue: "周二", Wed: "周三", Thu: "周四", Fri: "周五", Sat: "周六" }[p.weekday];
  return `${+p.month}月${+p.day}日 ${weekday} ${p.hour}:${p.minute}`;
}

function toInputValue(iso) {
  const p = shanghaiParts(new Date(iso));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

function fromInputValue(value) {
  // datetime-local 的值按北京时间理解
  return value ? new Date(value + ":00+08:00").toISOString() : null;
}

function shanghaiWallToDate(y, m, d, hh, mm) {
  const pad = (n) => String(n).padStart(2, "0");
  return new Date(`${y}-${pad(m)}-${pad(d)}T${pad(hh)}:${pad(mm)}:00+08:00`);
}

function remainingText(dueIso, now) {
  const diff = new Date(dueIso) - now;
  const abs = Math.abs(diff);
  const days = Math.floor(abs / 86400000);
  const hours = Math.floor((abs % 86400000) / 3600000);
  const mins = Math.floor((abs % 3600000) / 60000);
  let core;
  if (days > 0) core = `${days} 天 ${hours} 小时`;
  else if (hours > 0) core = `${hours} 小时 ${mins} 分钟`;
  else core = `${Math.max(mins, 1)} 分钟`;
  return diff >= 0 ? `还剩 ${core}` : `已逾期 ${core}`;
}

/* ---------- DOM helpers (user text always via textContent) ---------- */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function hoodSVG(ninja) {
  // 静态图形，颜色来自内置调色板，不含用户输入
  return `<svg viewBox="0 0 60 60" aria-hidden="true">
    <path d="M8 30 Q8 6 30 5 Q52 6 52 30 L49 48 Q30 56 11 48 Z" fill="${ninja.color}"/>
    <path d="M8 30 Q8 6 30 5 Q52 6 52 30 L51 35 Q30 26 9 35 Z" fill="${ninja.dark}"/>
    <path d="M13 16 Q30 10 47 16 L46 21 Q30 16 14 21 Z" fill="${ninja.band}"/>
    <path d="M15 27 Q30 22 45 27 L44 36 Q30 41 16 36 Z" fill="#f7c500"/>
    <path d="M19 28 l7 2 M41 28 l-7 2" stroke="#22160a" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="24" cy="33" r="2.2" fill="#22160a"/>
    <circle cx="36" cy="33" r="2.2" fill="#22160a"/>
    <path d="M13 38 Q30 44 47 38 L45 48 Q30 54 15 48 Z" fill="${ninja.dark}"/>
  </svg>`;
}

function ninjaForCourse(course) {
  let hash = 0;
  for (const ch of String(course || "")) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return NINJAS[hash % NINJAS.length];
}

function courseColor(course) {
  return ninjaForCourse(course).color === "#eef1f4" ? "#7d8a96" : ninjaForCourse(course).color;
}

/* ---------- grouping / filtering ---------- */
function groupOf(item, now) {
  if (item.done) return "done";
  if (!item.due) return "tbd";
  const due = new Date(item.due);
  if (due < now) return "overdue";
  const diffDays = dayNumber(due) - dayNumber(now);
  if (diffDays === 0) return "today";
  if (diffDays === 1) return "tomorrow";
  if (diffDays <= 7) return "week";
  return "later";
}

const GROUP_ORDER = [
  ["overdue", "已逾期", NINJAS[4]],
  ["today", "今天", NINJAS[0]],
  ["tomorrow", "明天", NINJAS[1]],
  ["week", "一周内", NINJAS[2]],
  ["later", "更晚", NINJAS[5]],
  ["tbd", "截止时间待定", NINJAS[5]],
  ["done", "已完成", NINJAS[2]],
];

function passesFilters(item, now) {
  if (filters.kind !== "all" && item.kind !== filters.kind) return false;
  if (filters.course !== "all" && item.course !== filters.course) return false;
  const g = groupOf(item, now);
  switch (filters.time) {
    case "all": return true;
    case "today": return g === "today";
    case "tomorrow": return g === "tomorrow";
    case "overdue": return g === "overdue";
    case "done": return g === "done";
    default: return true;
  }
}

function sortItems(items) {
  return items.slice().sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.due && b.due) return new Date(a.due) - new Date(b.due);
    if (a.due) return -1;
    if (b.due) return 1;
    return a.createdAt - b.createdAt;
  });
}

/* ---------- rendering ---------- */
const $ = (id) => document.getElementById(id);

function renderHoodRow() {
  const row = $("hoodRow");
  row.textContent = "";
  for (const ninja of NINJAS) {
    const wrap = el("div", "hood" + (ninja.kai ? " is-kai" : ""));
    wrap.innerHTML = hoodSVG(ninja); // 静态内置图形
    wrap.appendChild(el("span", null, ninja.name));
    row.appendChild(wrap);
  }
  document.querySelectorAll(".mini-hood").forEach((node) => {
    const map = { red: NINJAS[0], blue: NINJAS[1], green: NINJAS[2], black: NINJAS[4] };
    node.innerHTML = hoodSVG(map[node.dataset.hood] || NINJAS[0]);
  });
}

function renderHero(now) {
  const pending = sortItems(state.items.filter((i) => !i.done && i.due));
  const next = pending[0];
  const badge = $("heroExampleBadge");
  const countdown = $("heroCountdown");
  if (!next) {
    $("heroKicker").textContent = "暂时没有带截止时间的任务";
    $("heroTitle").textContent = "忍者小队待命🥷";
    $("heroMeta").textContent = "点右下角「+ 添加」，接下你的第一个任务";
    countdown.textContent = "";
    badge.hidden = true;
    return;
  }
  const due = new Date(next.due);
  const diff = due - now;
  $("heroKicker").textContent = diff < 0 ? "已经逾期，先补这个！" : "最近截止，先干这个";
  $("heroTitle").textContent = `${next.course} · ${next.title}`;
  $("heroMeta").textContent = `${next.kind === "exam" ? "考试" : "作业"} · ${formatDue(next.due)} 截止`;
  badge.hidden = !next.isExample;

  const abs = Math.abs(diff);
  const d = Math.floor(abs / 86400000);
  const h = Math.floor((abs % 86400000) / 3600000);
  const m = Math.floor((abs % 3600000) / 60000);
  const s = Math.floor((abs % 60000) / 1000);
  countdown.textContent = "";
  const addPart = (num, unit, cls) => {
    const n = el("span", cls || null, String(num));
    countdown.appendChild(n);
    countdown.appendChild(el("span", "unit", unit));
  };
  if (d > 0) addPart(d, "天");
  addPart(h, "时");
  addPart(m, "分");
  addPart(s, "秒", "seconds");
  countdown.className = "hero-countdown" + (diff < 0 ? " is-overdue" : diff < 86400000 ? " is-urgent" : "");
}

function renderStats(now) {
  const items = state.items;
  $("statOverdue").textContent = items.filter((i) => groupOf(i, now) === "overdue").length;
  $("stat24h").textContent = items.filter((i) => !i.done && i.due && new Date(i.due) - now >= 0 && new Date(i.due) - now <= 86400000).length;
  $("statWeek").textContent = items.filter((i) => ["today", "tomorrow", "week"].includes(groupOf(i, now))).length;
  $("statDone").textContent = items.filter((i) => i.done).length;
}

function renderCourseOptions() {
  const courses = [...new Set(state.items.map((i) => i.course).filter(Boolean))].sort();
  const select = $("courseFilter");
  const current = filters.course;
  select.textContent = "";
  select.appendChild(new Option("全部课程", "all"));
  for (const c of courses) select.appendChild(new Option(c, c));
  select.value = courses.includes(current) ? current : "all";
  filters.course = select.value;

  const list = $("courseList");
  list.textContent = "";
  for (const c of courses) list.appendChild(new Option(c));
}

function renderItem(item, now) {
  const card = el("article", "item" + (item.done ? " is-done" : ""));

  const check = el("button", "check-btn" + (item.done ? " is-done" : ""), item.done ? "✓" : "");
  check.type = "button";
  check.title = item.done ? "恢复未完成" : "标记完成";
  check.setAttribute("aria-label", check.title);
  check.addEventListener("click", () => {
    item.done = !item.done;
    item.completedAt = item.done ? new Date().toISOString() : null;
    saveState(state);
    render();
  });
  card.appendChild(check);

  const body = el("div", "item-body");
  const badges = el("div", "item-badges");
  const courseBadge = el("span", "badge", item.course);
  courseBadge.style.background = courseColor(item.course);
  badges.appendChild(courseBadge);
  badges.appendChild(el("span", "badge " + (item.kind === "exam" ? "badge-kind-exam" : "badge-kind-homework"), item.kind === "exam" ? "考试" : "作业"));
  if (item.isExample) badges.appendChild(el("span", "badge badge-example", "示例"));
  badges.appendChild(el("span", "badge badge-priority" + (item.priority === "high" ? " badge-priority-high" : ""), PRIORITY_LABEL[item.priority] || "中优先级"));
  body.appendChild(badges);

  body.appendChild(el("h3", "item-title", item.title));
  if (item.note) body.appendChild(el("p", "item-line", "要求：" + item.note));
  if (item.submitVia) body.appendChild(el("p", "item-line", "提交：" + item.submitVia));

  if (item.done) {
    body.appendChild(el("p", "item-line", item.completedAt ? formatDue(item.completedAt) + " 完成" : "已完成"));
  } else if (item.due) {
    const diff = new Date(item.due) - now;
    const line = el("p", "item-line");
    const dueSpan = el("span", "item-due" + (diff < 0 ? " is-overdue" : diff < 86400000 ? " is-soon" : ""), remainingText(item.due, now));
    line.appendChild(dueSpan);
    line.appendChild(document.createTextNode(" · " + formatDue(item.due)));
    body.appendChild(line);
  } else {
    body.appendChild(el("p", "item-line item-due is-tbd", "截止时间待定"));
  }

  const actions = el("div", "item-actions");
  const editBtn = el("button", "text-btn", "编辑");
  editBtn.type = "button";
  editBtn.addEventListener("click", () => openDialog(item));
  const delBtn = el("button", "text-btn", "删除");
  delBtn.type = "button";
  delBtn.addEventListener("click", () => {
    if (window.confirm(`确定删除「${item.course} · ${item.title}」吗？`)) {
      state.items = state.items.filter((i) => i.id !== item.id);
      saveState(state);
      render();
    }
  });
  actions.appendChild(editBtn);
  actions.appendChild(delBtn);
  body.appendChild(actions);
  card.appendChild(body);

  const hood = el("div", "item-hood");
  hood.innerHTML = hoodSVG(ninjaForCourse(item.course)); // 静态内置图形
  card.appendChild(hood);
  return card;
}

function renderList(now) {
  const list = $("list");
  list.textContent = "";
  const visible = sortItems(state.items.filter((i) => passesFilters(i, now)));
  $("emptyState").hidden = visible.length > 0;

  for (const [key, label, ninja] of GROUP_ORDER) {
    const groupItems = visible.filter((i) => groupOf(i, now) === key);
    if (!groupItems.length) continue;
    const title = el("h2", "group-title");
    const hood = el("span", "mini-hood");
    hood.innerHTML = hoodSVG(ninja);
    title.appendChild(hood);
    title.appendChild(document.createTextNode(label + " "));
    title.appendChild(el("span", "group-count", String(groupItems.length)));
    list.appendChild(title);
    for (const item of groupItems) list.appendChild(renderItem(item, now));
  }
}

function render() {
  const now = new Date();
  $("exampleBanner").hidden = !state.items.some((i) => i.isExample);
  renderHero(now);
  renderStats(now);
  renderCourseOptions();
  renderList(now);
  const defaultCourse = state.lastCourse || "计算机";
  $("quickTitle").placeholder = `作业名（课程默认 ${defaultCourse}）`;
}

/* ---------- quick add ---------- */
$("quickForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = $("quickTitle").value.trim();
  if (!title) return;
  const course = $("quickCourse").value.trim() || state.lastCourse || "计算机";
  state.items.push({
    id: uid(), kind: "homework", course, title,
    due: null, priority: "normal", submitVia: "", note: "",
    done: false, completedAt: null, isExample: false, createdAt: Date.now(),
  });
  state.lastCourse = course;
  saveState(state);
  $("quickTitle").value = "";
  const hint = $("quickHint");
  hint.textContent = `已记下「${course} · ${title}」，截止时间待定。点这条的「编辑」可以补时间和提交方式。`;
  hint.hidden = false;
  render();
});

/* ---------- clear examples ---------- */
$("clearExamplesBtn").addEventListener("click", () => {
  if (!window.confirm("清除全部示例数据？你的真实条目不会受影响。")) return;
  state.items = state.items.filter((i) => !i.isExample);
  saveState(state);
  render();
});

/* ---------- filters ---------- */
$("timeFilters").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-time]");
  if (!btn) return;
  filters.time = btn.dataset.time;
  document.querySelectorAll("#timeFilters .chip").forEach((c) => c.classList.toggle("is-active", c === btn));
  render();
});
$("kindFilters").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-kind]");
  if (!btn) return;
  filters.kind = btn.dataset.kind;
  document.querySelectorAll("#kindFilters .chip").forEach((c) => c.classList.toggle("is-active", c === btn));
  render();
});
$("courseFilter").addEventListener("change", (e) => {
  filters.course = e.target.value;
  render();
});

/* ---------- add / edit dialog ---------- */
let editingId = null;
let formKind = "homework";
let formPriority = "normal";

function setKind(kind) {
  formKind = kind;
  $("kindHomework").classList.toggle("is-active", kind === "homework");
  $("kindExam").classList.toggle("is-active", kind === "exam");
  $("fTitleLabel").textContent = kind === "exam" ? "考试名称" : "作业名称";
  $("fTitle").placeholder = kind === "exam" ? "比如：期末考试" : "比如：第三章习题 1–10";
}
$("kindHomework").addEventListener("click", () => setKind("homework"));
$("kindExam").addEventListener("click", () => setKind("exam"));

$("priorityRow").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-priority]");
  if (!btn) return;
  formPriority = btn.dataset.priority;
  document.querySelectorAll("#priorityRow .priority-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
});

function syncTbd() {
  const tbd = $("fTbd").checked;
  $("fDue").disabled = tbd;
  document.querySelectorAll("#dueChips .chip").forEach((c) => { c.disabled = tbd; c.style.opacity = tbd ? .45 : 1; });
}
$("fTbd").addEventListener("change", syncTbd);

$("dueChips").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-due]");
  if (!btn || $("fTbd").checked) return;
  const now = new Date();
  const p = shanghaiParts(now);
  const y = +p.year, m = +p.month, d = +p.day;
  let target;
  if (btn.dataset.due === "tonight") target = shanghaiWallToDate(y, m, d, 23, 59);
  else if (btn.dataset.due === "tomorrowNight") target = new Date(shanghaiWallToDate(y, m, d, 23, 59).getTime() + 86400000);
  else if (btn.dataset.due === "week") target = new Date(shanghaiWallToDate(y, m, d, 23, 59).getTime() + 7 * 86400000);
  else { // 本周日 23:59（今天是周日则下周日）
    const dow = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[p.weekday];
    const add = dow === 0 ? 7 : 7 - dow;
    target = new Date(shanghaiWallToDate(y, m, d, 23, 59).getTime() + add * 86400000);
  }
  $("fDue").value = toInputValue(target.toISOString());
});

function openDialog(item) {
  editingId = item ? item.id : null;
  $("dialogTitle").textContent = item ? "编辑作业 / 考试" : "添加作业 / 考试";
  $("formSubmit").textContent = item ? "保存修改" : "🔥 钉上看板";
  setKind(item ? item.kind : "homework");
  $("fCourse").value = item ? item.course : (state.lastCourse || "");
  $("fTitle").value = item ? item.title : "";
  $("fTbd").checked = item ? !item.due : false;
  $("fDue").value = item && item.due ? toInputValue(item.due) : toInputValue(new Date(Date.now() + 86400000).toISOString());
  formPriority = item ? item.priority : "normal";
  document.querySelectorAll("#priorityRow .priority-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.priority === formPriority));
  $("fSubmitVia").value = item ? item.submitVia || "" : "";
  $("fNote").value = item ? item.note || "" : "";
  syncTbd();
  $("dialogBackdrop").hidden = false;
  $("fTitle").focus();
}

function closeDialog() { $("dialogBackdrop").hidden = true; editingId = null; }
$("fab").addEventListener("click", () => openDialog(null));
$("dialogClose").addEventListener("click", closeDialog);
$("dialogBackdrop").addEventListener("click", (e) => { if (e.target === e.currentTarget) closeDialog(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDialog(); });

$("itemForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const course = $("fCourse").value.trim();
  const title = $("fTitle").value.trim();
  if (!course || !title) return;
  const due = $("fTbd").checked ? null : fromInputValue($("fDue").value);
  const data = {
    kind: formKind, course, title, due,
    priority: formPriority,
    submitVia: $("fSubmitVia").value.trim(),
    note: $("fNote").value.trim(),
  };
  if (editingId) {
    const item = state.items.find((i) => i.id === editingId);
    if (item) Object.assign(item, data);
  } else {
    state.items.push({
      id: uid(), ...data,
      done: false, completedAt: null, isExample: false, createdAt: Date.now(),
    });
  }
  state.lastCourse = course;
  saveState(state);
  closeDialog();
  render();
});

/* ---------- boot ---------- */
renderHoodRow();
render();
setInterval(() => renderHero(new Date()), 1000);
setInterval(render, 60000);
