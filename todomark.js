const SVG_NS = "http://www.w3.org/2000/svg";
const THEME_VAR_KEYS = [
  "--bg-color",
  "--text-color",
  "--muted-text-color",
  "--primary-color",
  "--primary-text",
  "--item-bg",
  "--item-border",
  "--text-area-bg",
  "--text-area-bg-focus",
  "--hover-bg",
];

const syncSupported = Boolean(browser.storage?.sync);

let currentStorageMode = "local";
let currentThemeMode = "firefox";
let currentFilter = "all";
let currentSearch = "";
let draggedItemId = null;
let toastTimer = null;
let clearAllArmed = false;
let clearAllTimer = null;
let fieldSaveTimers = new Map();

document.addEventListener("DOMContentLoaded", async () => {
  await initializeTheme();
  await initializeStorageMode();
  setupDragDropProtection();
  setupEventListeners();
  await renderTodoList();
});

/* ---------------- Storage & Data Normalization ---------------- */

function generateId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeItems(rawItems) {
  let mutated = false;
  const items = Array.isArray(rawItems) ? rawItems : [];

  const normalized = items
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      let id = typeof item.id === "string" && item.id.trim() ? item.id : "";
      if (!id) {
        id = generateId();
        mutated = true;
      }
      return {
        id,
        title: typeof item.title === "string" ? item.title : "",
        url: typeof item.url === "string" ? item.url : "",
        completed: Boolean(item.completed),
        note: typeof item.note === "string" ? item.note : "",
      };
    });

  return { items: normalized, mutated };
}

async function initializeStorageMode() {
  const { storageMode } = await browser.storage.local.get({
    storageMode: syncSupported ? "sync" : "local",
  });

  currentStorageMode =
    storageMode === "sync" && syncSupported ? "sync" : "local";
  updateSyncIcon();
}

function getActiveStorage() {
  return currentStorageMode === "sync" && syncSupported
    ? browser.storage.sync
    : browser.storage.local;
}

async function loadTodoList() {
  try {
    const { todoMark } = await getActiveStorage().get({ todoMark: [] });
    const { items, mutated } = normalizeItems(todoMark);
    if (mutated) {
      await saveTodoList(items, { silent: true });
    }
    return items;
  } catch (error) {
    console.error("Failed to load items:", error);
    showToast("Could not read saved items.", { type: "error" });
    return [];
  }
}

async function saveTodoList(items, options = {}) {
  try {
    await getActiveStorage().set({ todoMark: items });
    return true;
  } catch (error) {
    console.error("Failed to save items:", error);
    if (!options.silent) {
      const msg = String(error?.message || "");
      if (msg.toLowerCase().includes("quota")) {
        showToast(
          "Sync storage limit reached. Switch to local storage or remove old items.",
          { type: "error", duration: 6000 },
        );
      } else {
        showToast("Failed to save changes.", { type: "error" });
      }
    }
    return false;
  }
}

async function switchStorageMode(newMode) {
  if (!syncSupported || newMode === currentStorageMode) return;

  try {
    const oldStorage = getActiveStorage();
    const oldRaw = await oldStorage.get({ todoMark: [] });
    const { items: oldItems } = normalizeItems(oldRaw.todoMark);

    const newStorage =
      newMode === "sync" ? browser.storage.sync : browser.storage.local;
    const newRaw = await newStorage.get({ todoMark: [] });
    const { items: newItems } = normalizeItems(newRaw.todoMark);

    if (newItems.length === 0 && oldItems.length > 0) {
      await newStorage.set({ todoMark: oldItems });
    }

    currentStorageMode = newMode;
    await browser.storage.local.set({ storageMode: newMode });
    updateSyncIcon();
    showToast(
      newMode === "sync"
        ? "Switched to Firefox Sync storage."
        : "Switched to local storage.",
    );
  } catch (error) {
    console.error("Failed to switch storage mode:", error);
    showToast(
      "Could not switch to Sync (data may exceed sync quota).",
      { type: "error", duration: 5000 },
    );
  }
}

/* ---------------- Icons & UI Helpers ---------------- */

function createSvgIcon(symbolId) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", `#${symbolId}`);
  svg.appendChild(use);
  return svg;
}

function setButtonIcon(button, symbolId) {
  const use = button?.querySelector("use");
  if (use) {
    use.setAttribute("href", `#${symbolId}`);
  }
}

function updateSyncIcon() {
  const syncButton = document.getElementById("toggle-sync");
  if (!syncButton) return;

  if (!syncSupported) {
    syncButton.disabled = true;
    syncButton.classList.add("disabled");
    syncButton.classList.remove("sync-active");
    setButtonIcon(syncButton, "icon-cloud-off");
    syncButton.title = "Firefox sync not available";
    syncButton.setAttribute("aria-label", "Firefox sync not available");
    return;
  }

  const isSync = currentStorageMode === "sync";
  syncButton.disabled = false;
  syncButton.classList.remove("disabled");
  syncButton.classList.toggle("sync-active", isSync);
  setButtonIcon(syncButton, isSync ? "icon-cloud-done" : "icon-cloud-sync");
  const label = isSync
    ? "Firefox sync enabled (click for local)"
    : "Local storage active (click for Firefox sync)";
  syncButton.title = label;
  syncButton.setAttribute("aria-label", label);
}

function showToast(message, options = {}) {
  const {
    type = "info",
    duration = 3500,
    actionLabel = "",
    onAction = null,
  } = options;

  const toast = document.getElementById("toast");
  const toastMessage = document.getElementById("toast-message");
  const toastAction = document.getElementById("toast-action");

  if (!toast || !toastMessage || !toastAction) return;

  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }

  toastMessage.textContent = message;
  toast.classList.remove("hidden", "toast-error", "toast-warning");
  if (type === "error") toast.classList.add("toast-error");
  if (type === "warning") toast.classList.add("toast-warning");

  if (actionLabel && typeof onAction === "function") {
    toastAction.textContent = actionLabel;
    toastAction.classList.remove("hidden");
    toastAction.onclick = async () => {
      hideToast();
      await onAction();
    };
  } else {
    toastAction.classList.add("hidden");
    toastAction.onclick = null;
  }

  toastTimer = setTimeout(hideToast, duration);
}

function hideToast() {
  const toast = document.getElementById("toast");
  if (toast) toast.classList.add("hidden");
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
}

/* ---------------- URL Sanitization ---------------- */

function sanitizeUrl(rawUrl) {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "";

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(candidate)) {
    if (/^[^\s]+\.[^\s]+/.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return null;
    }
  }

  try {
    const parsed = new URL(candidate);
    const allowedProtocols = ["http:", "https:", "ftp:", "file:"];
    if (!allowedProtocols.includes(parsed.protocol)) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

/* ---------------- Theme Management ---------------- */

function getSystemScheme() {
  return window.matchMedia?.("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
}

function isLightColor(cssColor) {
  if (!cssColor) return false;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;
    ctx.fillStyle = "#000000";
    ctx.fillStyle = cssColor;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.55;
  } catch {
    return false;
  }
}

async function initializeTheme() {
  const { themeMode } = await browser.storage.local.get({
    themeMode: "firefox",
  });
  currentThemeMode = ["firefox", "light", "dark"].includes(themeMode)
    ? themeMode
    : "firefox";

  await applyCurrentThemeMode();

  const themeToggle = document.getElementById("toggle-theme");
  themeToggle?.addEventListener("click", async () => {
    const order = ["firefox", "light", "dark"];
    const nextIndex = (order.indexOf(currentThemeMode) + 1) % order.length;
    currentThemeMode = order[nextIndex];
    await browser.storage.local.set({ themeMode: currentThemeMode });
    await applyCurrentThemeMode();
  });

  if (browser.theme?.onUpdated) {
    browser.theme.onUpdated.addListener(({ theme }) => {
      if (currentThemeMode === "firefox") {
        applyFirefoxTheme(theme);
      }
    });
  }

  window
    .matchMedia?.("(prefers-color-scheme: light)")
    .addEventListener("change", () => {
      if (currentThemeMode === "firefox") {
        applyCurrentThemeMode();
      }
    });
}

async function applyCurrentThemeMode() {
  if (currentThemeMode === "firefox") {
    if (browser.theme?.getCurrent) {
      try {
        const currentTheme = await browser.theme.getCurrent();
        applyFirefoxTheme(currentTheme);
      } catch (error) {
        console.warn("Browser theme not available:", error);
        applyStaticTheme(getSystemScheme());
      }
    } else {
      applyStaticTheme(getSystemScheme());
    }
  } else {
    applyStaticTheme(currentThemeMode);
  }

  updateThemeToggleButton();
}

function applyFirefoxTheme(themeObj) {
  const colors = themeObj?.colors;
  if (!colors || Object.keys(colors).length === 0) {
    applyStaticTheme(getSystemScheme());
    document.body.setAttribute("data-theme-source", "firefox-system");
    return;
  }

  const bg = colors.popup || colors.toolbar || colors.frame;
  const text =
    colors.popup_text ||
    colors.toolbar_text ||
    colors.tab_background_text ||
    colors.bookmark_text;
  const primary =
    colors.popup_highlight ||
    colors.icons_attention ||
    colors.tab_line ||
    colors.toolbar_field_border_focus ||
    colors.accentcolor;

  if (!bg && !text) {
    applyStaticTheme(getSystemScheme());
    document.body.setAttribute("data-theme-source", "firefox-system");
    return;
  }

  const baseScheme = bg ? (isLightColor(bg) ? "light" : "dark") : getSystemScheme();
  document.body.setAttribute("data-theme", baseScheme);
  document.body.setAttribute("data-theme-source", "firefox");

  const resolvedBg = bg || (baseScheme === "light" ? "#fafafa" : "#121212");
  const resolvedText = text || (baseScheme === "light" ? "#1a1a1a" : "#f5f5f5");
  const resolvedPrimary =
    primary || (baseScheme === "light" ? "#0288d1" : "#4fc3f7");
  const resolvedPrimaryText =
    colors.popup_highlight_text ||
    (isLightColor(resolvedPrimary) ? "#0d1117" : "#ffffff");

  const candidateItemBg =
    colors.toolbar_field ||
    (colors.popup && colors.toolbar && colors.toolbar !== colors.popup
      ? colors.toolbar
      : null);
  const resolvedItemBg =
    candidateItemBg && candidateItemBg !== resolvedBg
      ? candidateItemBg
      : `color-mix(in srgb, ${resolvedText} 7%, ${resolvedBg})`;

  const resolvedBorder =
    colors.popup_border ||
    colors.toolbar_field_border ||
    `color-mix(in srgb, ${resolvedText} 14%, transparent)`;

  const resolvedTextAreaBg =
    colors.toolbar_field ||
    `color-mix(in srgb, ${resolvedText} 10%, ${resolvedBg})`;
  const resolvedTextAreaFocus =
    colors.toolbar_field_focus || colors.toolbar_field || resolvedItemBg;

  setThemeVars({
    "--bg-color": resolvedBg,
    "--text-color": resolvedText,
    "--muted-text-color": `color-mix(in srgb, ${resolvedText} 72%, transparent)`,
    "--primary-color": resolvedPrimary,
    "--primary-text": resolvedPrimaryText,
    "--item-bg": resolvedItemBg,
    "--item-border": resolvedBorder,
    "--text-area-bg": resolvedTextAreaBg,
    "--text-area-bg-focus": resolvedTextAreaFocus,
    "--hover-bg": `color-mix(in srgb, ${resolvedPrimary} 16%, transparent)`,
  });
}

function applyStaticTheme(scheme) {
  clearBrowserThemeVars();
  document.body.removeAttribute("data-theme-source");
  document.body.setAttribute("data-theme", scheme);
}

function setThemeVars(vars) {
  Object.entries(vars).forEach(([key, value]) => {
    document.documentElement.style.setProperty(key, value);
  });
}

function clearBrowserThemeVars() {
  THEME_VAR_KEYS.forEach((key) => {
    document.documentElement.style.removeProperty(key);
  });
}

function updateThemeToggleButton() {
  const themeToggle = document.getElementById("toggle-theme");
  if (!themeToggle) return;

  if (currentThemeMode === "firefox") {
    setButtonIcon(themeToggle, "icon-theme-auto");
    const label = "Theme: Firefox (click for Light)";
    themeToggle.title = label;
    themeToggle.setAttribute("aria-label", label);
  } else if (currentThemeMode === "light") {
    setButtonIcon(themeToggle, "icon-sun");
    const label = "Theme: Light (click for Dark)";
    themeToggle.title = label;
    themeToggle.setAttribute("aria-label", label);
  } else {
    setButtonIcon(themeToggle, "icon-moon");
    const label = "Theme: Dark (click for Firefox theme)";
    themeToggle.title = label;
    themeToggle.setAttribute("aria-label", label);
  }
}

/* ---------------- Event Listeners ---------------- */

function setupDragDropProtection() {
  document.addEventListener("dragenter", (event) => event.preventDefault());
  document.addEventListener("dragover", (event) => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  });
  document.addEventListener("dragleave", (event) => event.preventDefault());
  document.addEventListener("drop", (event) => event.preventDefault());
}

function setupEventListeners() {
  document
    .getElementById("toggle-sync")
    .addEventListener("click", toggleSyncMode);
  document.getElementById("add-link").addEventListener("click", () => {
    addCurrentTab(false);
  });
  document
    .getElementById("toggle-manual-add")
    .addEventListener("click", toggleManualAddForm);
  document
    .getElementById("cancel-manual-add")
    .addEventListener("click", () => toggleManualAddForm(false));
  document
    .getElementById("manual-add-form")
    .addEventListener("submit", handleManualAddSubmit);

  document
    .getElementById("clear-completed")
    .addEventListener("click", clearCompleted);
  document.getElementById("clear-all").addEventListener("click", handleClearAll);

  document
    .getElementById("export-data")
    .addEventListener("click", exportTodoList);
  document.getElementById("import-data").addEventListener("click", () => {
    document.getElementById("import-file").click();
  });
  document
    .getElementById("import-file")
    .addEventListener("change", handleImportFile);

  document.getElementById("search-todo").addEventListener("input", (e) => {
    currentSearch = e.target.value.trim().toLowerCase();
    renderTodoList();
  });
  document
    .getElementById("search-btn")
    .addEventListener("click", toggleSearchInput);

  document.querySelectorAll(".filter-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      currentFilter = chip.dataset.filter || "all";
      document.querySelectorAll(".filter-chip").forEach((btn) => {
        const isActive = btn === chip;
        btn.classList.toggle("active", isActive);
        btn.setAttribute("aria-selected", String(isActive));
      });
      renderTodoList();
    });
  });

  setupListDelegation();
  setupListDragAndDrop();
}

function setupListDelegation() {
  const list = document.getElementById("todo-list");

  list.addEventListener("click", async (e) => {
    const actionBtn = e.target.closest("button[data-action]");
    if (!actionBtn) return;

    const itemEl = actionBtn.closest(".todo-item");
    const itemId = itemEl?.dataset.id;
    if (!itemId) return;

    const action = actionBtn.dataset.action;
    if (action === "expand") {
      const details = itemEl.querySelector(".item-details");
      if (!details) return;
      const isHidden = details.classList.toggle("hidden");
      actionBtn.setAttribute("aria-expanded", String(!isHidden));
    } else if (action === "complete") {
      await toggleCompletionStatus(itemId);
    } else if (action === "delete") {
      await deleteItem(itemId);
    } else if (action === "move-up") {
      await moveItemByOffset(itemId, -1);
    } else if (action === "move-down") {
      await moveItemByOffset(itemId, 1);
    }
  });

  list.addEventListener("input", (e) => {
    const target = e.target;
    const itemEl = target.closest(".todo-item");
    const itemId = itemEl?.dataset.id;
    if (!itemId) return;

    if (target.classList.contains("item-title")) {
      scheduleFieldUpdate(itemId, "title", target.value);
    } else if (target.classList.contains("note-input")) {
      scheduleFieldUpdate(itemId, "note", target.value);
    } else if (target.classList.contains("url-input")) {
      handleUrlInputChange(itemEl, itemId, target);
    }
  });

  list.addEventListener("change", (e) => {
    const target = e.target;
    const itemEl = target.closest(".todo-item");
    const itemId = itemEl?.dataset.id;
    if (!itemId) return;

    if (target.classList.contains("item-title")) {
      flushFieldUpdate(itemId, "title", target.value);
    } else if (target.classList.contains("note-input")) {
      flushFieldUpdate(itemId, "note", target.value);
    } else if (target.classList.contains("url-input")) {
      const raw = target.value.trim();
      const safeUrl = raw ? sanitizeUrl(raw) : "";
      if (safeUrl !== null) {
        flushFieldUpdate(itemId, "url", safeUrl);
      }
    }
  });
}

function setupListDragAndDrop() {
  const list = document.getElementById("todo-list");

  list.addEventListener("dragstart", (e) => {
    const item = e.target.closest(".todo-item");
    if (!item || !item.draggable) return;

    draggedItemId = item.dataset.id;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.dropEffect = "move";
    e.dataTransfer.setData("text/plain", draggedItemId);
    if (e.dataTransfer.setDragImage) {
      e.dataTransfer.setDragImage(item, 0, 0);
    }
    item.classList.add("dragging");
  });

  list.addEventListener("dragover", (e) => {
    if (!draggedItemId) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";

    const draggedEl = list.querySelector(`.todo-item[data-id="${CSS.escape(draggedItemId)}"]`);
    const target = e.target.closest(".todo-item");
    if (!draggedEl || !target || target === draggedEl) return;

    const children = [...list.children];
    const draggedIndex = children.indexOf(draggedEl);
    const targetIndex = children.indexOf(target);

    if (draggedIndex < targetIndex) {
      list.insertBefore(target, draggedEl);
    } else {
      list.insertBefore(draggedEl, target);
    }
  });

  list.addEventListener("drop", async (e) => {
    if (!draggedItemId) return;
    e.preventDefault();

    const orderedIds = [...list.querySelectorAll(".todo-item")].map(
      (el) => el.dataset.id,
    );
    draggedItemId = null;

    await persistDomOrder(orderedIds);
  });

  list.addEventListener("dragend", () => {
    draggedItemId = null;
    list.querySelectorAll(".todo-item.dragging").forEach((el) => {
      el.classList.remove("dragging");
    });
  });
}

async function persistDomOrder(orderedIds) {
  const items = await loadTodoList();
  const byId = new Map(items.map((item) => [item.id, item]));
  const reordered = [];

  orderedIds.forEach((id) => {
    const found = byId.get(id);
    if (found) {
      reordered.push(found);
      byId.delete(id);
    }
  });

  // Preserve any items not present in DOM just in case
  byId.forEach((item) => reordered.push(item));

  await saveTodoList(reordered);
  await renderTodoList();
}

async function moveItemByOffset(itemId, offset) {
  const items = await loadTodoList();
  const currentIndex = items.findIndex((item) => item.id === itemId);
  if (currentIndex === -1) return;

  const targetIndex = currentIndex + offset;
  if (targetIndex < 0 || targetIndex >= items.length) return;

  const [moved] = items.splice(currentIndex, 1);
  items.splice(targetIndex, 0, moved);

  const saved = await saveTodoList(items);
  if (saved) await renderTodoList();
}

/* ---------------- CRUD Actions ---------------- */

async function toggleSyncMode() {
  if (!syncSupported) return;
  const newMode = currentStorageMode === "sync" ? "local" : "sync";
  await switchStorageMode(newMode);
  await renderTodoList();
}

async function addCurrentTab(forceDuplicate = false) {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  const safeUrl = sanitizeUrl(tab.url || "") || "";
  const title = (tab.title || safeUrl || "Untitled tab").trim();
  const items = await loadTodoList();

  if (
    !forceDuplicate &&
    safeUrl &&
    items.some((item) => item.url === safeUrl)
  ) {
    showToast("This URL is already in your list.", {
      type: "warning",
      duration: 5000,
      actionLabel: "Add anyway",
      onAction: () => addCurrentTab(true),
    });
    return;
  }

  const nextData = [
    ...items,
    {
      id: generateId(),
      title,
      url: safeUrl,
      completed: false,
      note: "",
    },
  ];

  const saved = await saveTodoList(nextData);
  if (!saved) return;

  currentSearch = "";
  document.getElementById("search-todo").value = "";
  await renderTodoList();
  showToast("Current tab saved.");
}

function toggleManualAddForm(forceOpen) {
  const form = document.getElementById("manual-add-form");
  const toggleBtn = document.getElementById("toggle-manual-add");
  const shouldShow =
    typeof forceOpen === "boolean"
      ? forceOpen
      : form.classList.contains("hidden");

  form.classList.toggle("hidden", !shouldShow);
  toggleBtn.setAttribute("aria-expanded", String(shouldShow));

  if (shouldShow) {
    document.getElementById("manual-title").focus();
  } else {
    form.reset();
  }
}

async function handleManualAddSubmit(e) {
  e.preventDefault();
  const titleInput = document.getElementById("manual-title");
  const urlInput = document.getElementById("manual-url");

  const rawTitle = titleInput.value.trim();
  const rawUrl = urlInput.value.trim();

  if (!rawTitle && !rawUrl) {
    showToast("Enter a title or a URL.", { type: "warning" });
    titleInput.focus();
    return;
  }

  let safeUrl = "";
  if (rawUrl) {
    safeUrl = sanitizeUrl(rawUrl);
    if (!safeUrl) {
      showToast("Please enter a valid http(s) URL.", { type: "error" });
      urlInput.focus();
      return;
    }
  }

  const items = await loadTodoList();
  const nextData = [
    ...items,
    {
      id: generateId(),
      title: rawTitle || safeUrl,
      url: safeUrl,
      completed: false,
      note: "",
    },
  ];

  const saved = await saveTodoList(nextData);
  if (!saved) return;

  toggleManualAddForm(false);
  await renderTodoList();
  showToast("Item added.");
}

function scheduleFieldUpdate(itemId, field, value) {
  const key = `${itemId}:${field}`;
  if (fieldSaveTimers.has(key)) {
    clearTimeout(fieldSaveTimers.get(key));
  }
  const timer = setTimeout(async () => {
    fieldSaveTimers.delete(key);
    await updateFieldById(itemId, field, value);
  }, 200);
  fieldSaveTimers.set(key, timer);
}

function flushFieldUpdate(itemId, field, value) {
  const key = `${itemId}:${field}`;
  if (fieldSaveTimers.has(key)) {
    clearTimeout(fieldSaveTimers.get(key));
    fieldSaveTimers.delete(key);
  }
  updateFieldById(itemId, field, value);
}

function handleUrlInputChange(itemEl, itemId, inputEl) {
  const raw = inputEl.value.trim();
  const linkEl = itemEl.querySelector(".item-link");

  if (!raw) {
    inputEl.classList.remove("invalid");
    if (linkEl) {
      linkEl.removeAttribute("href");
      linkEl.textContent = "No URL";
      linkEl.classList.add("no-url");
    }
    scheduleFieldUpdate(itemId, "url", "");
    return;
  }

  const safeUrl = sanitizeUrl(raw);
  if (!safeUrl) {
    inputEl.classList.add("invalid");
    return;
  }

  inputEl.classList.remove("invalid");
  if (linkEl) {
    linkEl.href = safeUrl;
    linkEl.textContent = safeUrl;
    linkEl.classList.remove("no-url");
  }
  scheduleFieldUpdate(itemId, "url", safeUrl);
}

async function updateFieldById(itemId, field, value) {
  const items = await loadTodoList();
  const target = items.find((item) => item.id === itemId);
  if (!target) return;

  target[field] = value;
  await saveTodoList(items);
}

async function toggleCompletionStatus(itemId) {
  const items = await loadTodoList();
  const target = items.find((item) => item.id === itemId);
  if (!target) return;

  target.completed = !target.completed;
  const saved = await saveTodoList(items);
  if (saved) await renderTodoList();
}

async function deleteItem(itemId) {
  const items = await loadTodoList();
  const exists = items.some((item) => item.id === itemId);
  if (!exists) return;

  const previous = [...items];
  const next = items.filter((item) => item.id !== itemId);

  const saved = await saveTodoList(next);
  if (!saved) return;

  await renderTodoList();
  showToast("Item deleted.", {
    duration: 5000,
    actionLabel: "Undo",
    onAction: async () => {
      await saveTodoList(previous);
      await renderTodoList();
    },
  });
}

async function clearCompleted() {
  const items = await loadTodoList();
  const completedCount = items.filter((item) => item.completed).length;
  if (!completedCount) {
    showToast("No completed items to clear.");
    return;
  }

  const previous = [...items];
  const remaining = items.filter((item) => !item.completed);

  const saved = await saveTodoList(remaining);
  if (!saved) return;

  await renderTodoList();
  showToast(`Cleared ${completedCount} completed item(s).`, {
    duration: 5000,
    actionLabel: "Undo",
    onAction: async () => {
      await saveTodoList(previous);
      await renderTodoList();
    },
  });
}

async function handleClearAll() {
  const items = await loadTodoList();
  if (!items.length) {
    showToast("List is already empty.");
    return;
  }

  if (!clearAllArmed) {
    clearAllArmed = true;
    showToast("Click Delete All again within 3s to confirm.", {
      type: "warning",
      duration: 3000,
    });
    clearAllTimer = setTimeout(() => {
      clearAllArmed = false;
    }, 3000);
    return;
  }

  clearAllArmed = false;
  if (clearAllTimer) {
    clearTimeout(clearAllTimer);
    clearAllTimer = null;
  }

  const previous = [...items];
  const saved = await saveTodoList([]);
  if (!saved) return;

  await renderTodoList();
  showToast("All items deleted.", {
    duration: 5000,
    actionLabel: "Undo",
    onAction: async () => {
      await saveTodoList(previous);
      await renderTodoList();
    },
  });
}

/* ---------------- Export / Import ---------------- */

async function exportTodoList() {
  const items = await loadTodoList();
  if (!items.length) {
    showToast("Nothing to export.");
    return;
  }

  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    items,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const datePart = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `todomark-backup-${datePart}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`Exported ${items.length} item(s).`);
}

async function handleImportFile(e) {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const rawList = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.items)
        ? parsed.items
        : null;

    if (!rawList) {
      showToast("Invalid backup file format.", { type: "error" });
      return;
    }

    const existing = await loadTodoList();
    const existingIds = new Set(existing.map((i) => i.id));
    const imported = [];

    for (const entry of rawList) {
      if (!entry || typeof entry !== "object") continue;
      const safeUrl = entry.url ? sanitizeUrl(String(entry.url)) || "" : "";
      const title =
        typeof entry.title === "string" && entry.title.trim()
          ? entry.title.trim()
          : safeUrl || "Untitled";
      let id =
        typeof entry.id === "string" && entry.id.trim() && !existingIds.has(entry.id)
          ? entry.id
          : generateId();
      existingIds.add(id);

      imported.push({
        id,
        title,
        url: safeUrl,
        completed: Boolean(entry.completed),
        note: typeof entry.note === "string" ? entry.note : "",
      });
    }

    if (!imported.length) {
      showToast("No valid items found in file.", { type: "warning" });
      return;
    }

    const saved = await saveTodoList([...existing, ...imported]);
    if (!saved) return;

    await renderTodoList();
    showToast(`Imported ${imported.length} item(s).`);
  } catch (error) {
    console.error("Import failed:", error);
    showToast("Could not parse JSON file.", { type: "error" });
  }
}

/* ---------------- Search & Rendering ---------------- */

function toggleSearchInput() {
  const searchInput = document.getElementById("search-todo");
  const searchBtn = document.getElementById("search-btn");
  const isVisible = searchInput.classList.toggle("visible");
  searchBtn.setAttribute("aria-expanded", String(isVisible));

  if (isVisible) {
    searchInput.focus();
  } else if (searchInput.value) {
    searchInput.value = "";
    currentSearch = "";
    renderTodoList();
  }
}

function getFilteredItems(allItems) {
  return allItems.filter((todo) => {
    if (currentFilter === "active" && todo.completed) return false;
    if (currentFilter === "completed" && !todo.completed) return false;

    if (currentSearch) {
      const haystack = `${todo.title} ${todo.url} ${todo.note}`.toLowerCase();
      if (!haystack.includes(currentSearch)) return false;
    }

    return true;
  });
}

function updateItemCounter(allItems) {
  const counter = document.getElementById("item-count");
  if (!counter) return;

  const total = allItems.length;
  const active = allItems.filter((item) => !item.completed).length;

  if (total === 0) {
    counter.textContent = "0 items";
  } else {
    counter.textContent = `${active} active · ${total} total`;
  }
}

async function renderTodoList() {
  const allItems = await loadTodoList();
  updateItemCounter(allItems);

  const visibleItems = getFilteredItems(allItems);
  const canDrag = !currentSearch && currentFilter === "all";
  const listContainer = document.getElementById("todo-list");
  listContainer.textContent = "";

  if (!visibleItems.length) {
    const empty = document.createElement("p");
    empty.className = "empty-message";
    if (!allItems.length) {
      empty.textContent = "No items yet. Save the current tab or add one manually.";
    } else if (currentSearch) {
      empty.textContent = "No matches found.";
    } else {
      empty.textContent =
        currentFilter === "completed"
          ? "No completed items yet."
          : "All items are completed!";
    }
    listContainer.appendChild(empty);
    return;
  }

  visibleItems.forEach((todo, index) => {
    listContainer.appendChild(
      createTodoItemElement(todo, canDrag, index, visibleItems.length),
    );
  });
}

function createTodoItemElement(todo, canDrag, index, totalCount) {
  const item = document.createElement("div");
  item.className = `todo-item${todo.completed ? " completed" : ""}${canDrag ? "" : " no-drag"}`;
  item.draggable = canDrag;
  item.dataset.id = todo.id;

  const itemTop = document.createElement("div");
  itemTop.className = "item-top";

  const itemContent = document.createElement("div");
  itemContent.className = "item-content";

  const titleInput = document.createElement("input");
  titleInput.type = "text";
  titleInput.value = todo.title || "";
  titleInput.className = "item-title";
  titleInput.setAttribute("aria-label", "Item title");

  const link = document.createElement("a");
  link.className = "item-link";
  const safeUrl = sanitizeUrl(todo.url);
  if (safeUrl) {
    link.href = safeUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = safeUrl;
  } else {
    link.textContent = "No URL";
    link.classList.add("no-url");
  }

  itemContent.appendChild(titleInput);
  itemContent.appendChild(link);

  const itemEdit = document.createElement("div");
  itemEdit.className = "item-edit";

  const expandBtn = document.createElement("button");
  expandBtn.type = "button";
  expandBtn.className = "item-action-btn expand-details";
  expandBtn.dataset.action = "expand";
  expandBtn.title = "Edit URL & note";
  expandBtn.setAttribute("aria-label", "Edit URL and note");
  expandBtn.setAttribute("aria-expanded", "false");
  expandBtn.appendChild(createSvgIcon("icon-expand"));

  const completeBtn = document.createElement("button");
  completeBtn.type = "button";
  completeBtn.className = "item-action-btn mark-complete";
  completeBtn.dataset.action = "complete";
  completeBtn.title = todo.completed ? "Mark as active" : "Mark as complete";
  completeBtn.setAttribute(
    "aria-label",
    todo.completed ? "Mark as active" : "Mark as complete",
  );
  completeBtn.appendChild(createSvgIcon("icon-check"));

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "item-action-btn delete-item";
  deleteBtn.dataset.action = "delete";
  deleteBtn.title = "Delete item";
  deleteBtn.setAttribute("aria-label", "Delete item");
  deleteBtn.appendChild(createSvgIcon("icon-delete"));

  itemEdit.appendChild(expandBtn);
  itemEdit.appendChild(completeBtn);
  itemEdit.appendChild(deleteBtn);

  itemTop.appendChild(itemContent);
  itemTop.appendChild(itemEdit);

  const itemDetails = document.createElement("div");
  itemDetails.className = "item-details hidden";

  const urlInput = document.createElement("input");
  urlInput.type = "url";
  urlInput.className = "url-input";
  urlInput.placeholder = "https://example.com";
  urlInput.value = todo.url || "";
  urlInput.setAttribute("aria-label", "Item URL");

  const noteTextarea = document.createElement("textarea");
  noteTextarea.className = "note-input";
  noteTextarea.placeholder = "Add note...";
  noteTextarea.value = todo.note || "";
  noteTextarea.setAttribute("aria-label", "Item note");

  const reorderRow = document.createElement("div");
  reorderRow.className = "item-reorder-row";

  const moveUpBtn = document.createElement("button");
  moveUpBtn.type = "button";
  moveUpBtn.className = "reorder-btn";
  moveUpBtn.dataset.action = "move-up";
  moveUpBtn.disabled = !canDrag || index === 0;
  moveUpBtn.setAttribute("aria-label", "Move item up");
  moveUpBtn.appendChild(createSvgIcon("icon-arrow-up"));
  moveUpBtn.appendChild(document.createTextNode("Up"));

  const moveDownBtn = document.createElement("button");
  moveDownBtn.type = "button";
  moveDownBtn.className = "reorder-btn";
  moveDownBtn.dataset.action = "move-down";
  moveDownBtn.disabled = !canDrag || index === totalCount - 1;
  moveDownBtn.setAttribute("aria-label", "Move item down");
  moveDownBtn.appendChild(createSvgIcon("icon-arrow-down"));
  moveDownBtn.appendChild(document.createTextNode("Down"));

  reorderRow.appendChild(moveUpBtn);
  reorderRow.appendChild(moveDownBtn);

  itemDetails.appendChild(urlInput);
  itemDetails.appendChild(noteTextarea);
  itemDetails.appendChild(reorderRow);

  item.appendChild(itemTop);
  item.appendChild(itemDetails);

  return item;
}
