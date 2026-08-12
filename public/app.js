const state = {
  cards: [],
  categories: [],
  profile: null,
  inventory: {},
  activeCategory: "all",
  search: "",
  matches: [],
  dirty: false,
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const colors = { elixir: "#da4ee4", dark: "#8b35cf", builder: "#43a5ff", super: "#ff693b" };

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;",
  })[character]);
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "请求失败");
  return data;
}

function toast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove("show"), 2200);
}

function inventoryCount(category, minimum = 1) {
  return state.cards.filter(
    (card) => (!category || card.category === category) && Number(state.inventory[card.id] || 0) >= minimum,
  ).length;
}

function renderProgress() {
  const collected = inventoryCount(null, 1);
  const spare = inventoryCount(null, 2);
  $("#collectedCount").textContent = collected;
  $("#missingCount").textContent = 60 - collected;
  $("#spareCount").textContent = spare;
  $("#progressRing").style.setProperty("--progress", ((collected / 60) * 100).toFixed(2));
}

function renderCategories() {
  const items = [{ id: "all", name: "全部卡牌", shortName: "ALL", total: 60 }, ...state.categories];
  const icons = { all: "60", elixir: "E", dark: "D", builder: "B", super: "S" };
  $("#categoryRail").innerHTML = items.map((category) => {
    const count = inventoryCount(category.id === "all" ? null : category.id, 1);
    const accent = colors[category.id] || "#c8ff34";
    return `<button class="category-button ${state.activeCategory === category.id ? "is-active" : ""}" data-category="${category.id}" style="--accent:${accent}">
      <span class="category-icon">${icons[category.id]}</span>
      <span><b>${category.name}</b><small>${category.shortName}</small></span>
      <span class="category-progress">${count}/${category.total}</span>
    </button>`;
  }).join("");

  $$(".category-button").forEach((button) => button.addEventListener("click", () => {
    state.activeCategory = button.dataset.category;
    renderCategories();
    renderCards();
  }));
}

function updateCategoryProgress() {
  $$(".category-button").forEach((button) => {
    const categoryId = button.dataset.category;
    const category = state.categories.find(({ id }) => id === categoryId);
    const total = category?.total || 60;
    const count = inventoryCount(categoryId === "all" ? null : categoryId, 1);
    const progress = button.querySelector(".category-progress");
    if (progress) progress.textContent = `${count}/${total}`;
  });
}

function cardPresentation(value) {
  if (value === 1) return { status: "owned", badge: "✓", label: "已收集" };
  if (value >= 2) return { status: "spare", badge: "×2", label: "有多余，可交换" };
  return { status: "missing", badge: "＋", label: "缺少" };
}

function updateCardElement(button, card) {
  const value = Number(state.inventory[card.id] || 0);
  const presentation = cardPresentation(value);
  button.classList.remove("is-missing", "is-owned", "is-spare");
  button.classList.add(`is-${presentation.status}`, "state-pop");
  button.querySelector(".card-status").textContent = presentation.badge;
  button.setAttribute("aria-label", `${card.name}，${presentation.label}`);
  button.addEventListener("animationend", () => button.classList.remove("state-pop"), { once: true });
}

function renderCards() {
  const query = state.search.toLowerCase();
  const filtered = state.cards.filter((card) => {
    const inCategory = state.activeCategory === "all" || card.category === state.activeCategory;
    const inSearch = !query || card.name.toLowerCase().includes(query) || card.englishName.toLowerCase().includes(query);
    return inCategory && inSearch;
  });

  const category = state.categories.find(({ id }) => id === state.activeCategory);
  $("#categoryTitle").textContent = category ? `${category.name} · ${category.total} 张` : "全部 60 张卡牌";
  $("#emptyState").hidden = filtered.length > 0;
  $("#cardGrid").innerHTML = filtered.map((card, index) => {
    const value = Number(state.inventory[card.id] || 0);
    const presentation = cardPresentation(value);
    return `<button class="troop-card is-${presentation.status}" data-id="${card.id}" style="--card-accent:${colors[card.category]}; animation-delay:${Math.min(index * 18, 240)}ms" aria-label="${escapeHtml(card.name)}，${presentation.label}">
      <span class="card-status">${presentation.badge}</span>
      <span class="card-image"><img src="${card.image}" alt="" loading="lazy" /></span>
      <span class="card-copy"><b>${escapeHtml(card.name)}</b><span>${escapeHtml(card.englishName)}</span></span>
    </button>`;
  }).join("");

  $$(".troop-card").forEach((button) => {
    button.addEventListener("click", () => cycleCard(button.dataset.id, 1));
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      cycleCard(button.dataset.id, -1);
    });
  });
}

function cycleCard(cardId, direction) {
  const current = Number(state.inventory[cardId] || 0);
  state.inventory[cardId] = (current + direction + 3) % 3;
  state.dirty = true;
  const card = state.cards.find(({ id }) => id === cardId);
  const button = document.querySelector(`.troop-card[data-id="${CSS.escape(cardId)}"]`);
  if (card && button) updateCardElement(button, card);
  updateCategoryProgress();
  renderProgress();
  renderSaveState();
}

function renderSaveState() {
  $("#saveBar").classList.toggle("has-changes", state.dirty);
  $("#saveStatusTitle").textContent = state.dirty ? "有尚未保存的更改" : "卡册已同步";
  $("#saveStatusText").textContent = state.dirty ? "保存后会重新计算交换对象" : `最后同步：${new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`;
}

function updateIdentity() {
  const profile = state.profile;
  $("#headerName").textContent = profile?.playerName || "尚未登录";
  $("#headerPool").textContent = profile ? "已连接双向换卡池" : "点击进入换卡池";
}

async function saveProfile({ showMatches = true } = {}) {
  if (!state.profile) return showLogin();
  const button = $("#saveButton");
  button.disabled = true;
  button.firstChild.textContent = "正在同步… ";
  try {
    const { profile } = await request(`/api/profiles/${encodeURIComponent(state.profile.id)}`, {
      method: "PUT",
      body: JSON.stringify({ inventory: state.inventory }),
    });
    state.profile = profile;
    state.dirty = false;
    renderSaveState();
    localStorage.setItem("clash-card-player-id", profile.id);
    toast("卡册已保存，匹配池已更新");
    if (showMatches) await switchView("matches");
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
    button.firstChild.textContent = "保存并开始匹配 ";
  }
}

function relativeTime(iso) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "刚刚更新";
  if (minutes < 60) return `${minutes} 分钟前更新`;
  return `${Math.round(minutes / 60)} 小时前更新`;
}

function miniCards(cards) {
  const shown = cards.slice(0, 5);
  return `${shown.map((card) => `<img class="mini-card" src="${card.image}" alt="${escapeHtml(card.name)}" title="${escapeHtml(card.name)}" />`).join("")}${cards.length > 5 ? `<span class="mini-more">+${cards.length - 5}</span>` : ""}`;
}

function renderMatches() {
  $("#matchList").innerHTML = state.matches.map((match, index) => {
    return `<article class="match-card swap" style="animation-delay:${index * 50}ms">
      <div class="partner">
        <span class="avatar">${escapeHtml(match.partner.playerName.slice(0, 1).toUpperCase())}</span>
        <span><b>${escapeHtml(match.partner.playerName)}</b><span>匹配成功</span><small>${relativeTime(match.partner.updatedAt)}</small></span>
      </div>
      <div class="trade-side"><span>对方可以给你</span><div class="mini-cards">${miniCards(match.theyGive)}</div></div>
      <div class="swap-arrow">⇄</div>
      <div class="trade-side"><span>你可以给对方</span><div class="mini-cards">${miniCards(match.youGive)}</div></div>
      <div class="match-score"><b>${match.possibleTrades}</b><span>组可立即交换</span><strong class="match-success">双向匹配成功</strong></div>
    </article>`;
  }).join("");
  $("#noMatches").hidden = state.matches.length > 0;
}

async function loadMatches() {
  if (!state.profile) return;
  const refresh = $("#refreshMatchesButton");
  refresh.classList.add("is-loading");
  try {
    const data = await request(`/api/matches/${encodeURIComponent(state.profile.id)}`);
    state.matches = data.matches;
    $("#memberCount").textContent = `${data.memberCount} 位玩家已登记`;
    $("#allMatchCount").textContent = state.matches.length;
    $("#matchBadge").textContent = state.matches.length;
    $("#matchBadge").hidden = state.matches.length === 0;
    renderMatches();
  } catch (error) {
    toast(error.message);
  } finally {
    refresh.classList.remove("is-loading");
  }
}

async function switchView(view) {
  if (view === "matches" && state.dirty) await saveProfile({ showMatches: false });
  $$(".view-button").forEach((button) => button.classList.toggle("is-active", button.dataset.view === view));
  $$(".view-panel").forEach((panel) => panel.classList.toggle("is-active", panel.id === `${view}View`));
  if (view === "matches") await loadMatches();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showLogin() {
  const dialog = $("#loginDialog");
  if (state.profile) $("#playerName").value = state.profile.playerName;
  if (!dialog.open) dialog.showModal();
}

async function login(values) {
  const { profile } = await request("/api/login", { method: "POST", body: JSON.stringify(values) });
  state.profile = profile;
  state.inventory = { ...profile.inventory };
  state.dirty = false;
  localStorage.setItem("clash-card-player-id", profile.id);
  updateIdentity();
  renderCards();
  renderCategories();
  renderProgress();
  renderSaveState();
  $("#loginDialog").close();
  toast(`欢迎回来，${profile.playerName}`);
}

async function restoreSession() {
  const id = localStorage.getItem("clash-card-player-id");
  localStorage.removeItem("clash-card-player-tag");
  if (!id) return showLogin();
  try {
    const { profile } = await request(`/api/profiles/${encodeURIComponent(id)}`);
    state.profile = profile;
    state.inventory = { ...profile.inventory };
    updateIdentity();
    renderCards();
    renderCategories();
    renderProgress();
    renderSaveState();
    await loadMatches();
  } catch {
    localStorage.removeItem("clash-card-player-id");
    showLogin();
  }
}

function bindEvents() {
  $$(".view-button").forEach((button) => button.addEventListener("click", () => switchView(button.dataset.view)));
  $("#identityButton").addEventListener("click", showLogin);
  $("#saveButton").addEventListener("click", () => saveProfile());
  $("#viewMatchesButton").addEventListener("click", () => switchView("matches"));
  $("#backToCardsButton").addEventListener("click", () => switchView("collection"));
  $("#refreshMatchesButton").addEventListener("click", loadMatches);
  $("#cardSearch").addEventListener("input", (event) => { state.search = event.target.value.trim(); renderCards(); });
  $("#clearButton").addEventListener("click", () => {
    if (!confirm("确定清空所有卡牌状态吗？")) return;
    state.inventory = {};
    state.dirty = true;
    renderCards(); renderCategories(); renderProgress(); renderSaveState();
  });
  $("#loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try { await login(Object.fromEntries(form)); } catch (error) { toast(error.message); }
  });
  $("#closeDialog").addEventListener("click", (event) => {
    if (!state.profile) event.preventDefault();
  });
}

async function init() {
  const data = await request("/api/cards");
  state.cards = data.cards;
  state.categories = data.categories;
  bindEvents();
  renderCards();
  renderCategories();
  renderProgress();
  await restoreSession();
}

init().catch((error) => toast(error.message));
