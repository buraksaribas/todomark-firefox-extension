let currentStorageMode = "local";
const syncSupported = !!browser.storage?.sync;

document.addEventListener("DOMContentLoaded", async () => {
  await applyBrowserTheme();
  await initializeStorageMode();
  setupThemeToggle();
  setupDragDropProtection();
  setupEventListeners();
  await renderTodoList();
});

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

async function getStoredData(defaults) {
  return await getActiveStorage().get(defaults);
}

async function setStoredData(items) {
  return await getActiveStorage().set(items);
}

async function switchStorageMode(newMode) {
  if (!syncSupported) return;
  if (newMode === currentStorageMode) return;

  const oldStorage = getActiveStorage();
  const oldData = await oldStorage.get({ todoMark: [] });
  const newStorage =
    newMode === "sync" ? browser.storage.sync : browser.storage.local;
  const newData = await newStorage.get({ todoMark: [] });

  if (newData.todoMark.length === 0 && oldData.todoMark.length > 0) {
    await newStorage.set({ todoMark: oldData.todoMark });
  }

  currentStorageMode = newMode;
  await browser.storage.local.set({ storageMode: newMode });
  updateSyncIcon();
}

function updateSyncIcon() {
  const syncButton = document.getElementById("toggle-sync");
  if (!syncSupported) {
    syncButton.classList.add("disabled");
    syncButton.textContent = "cloud_off";
    syncButton.title = "Firefox sync not available";
    return;
  }

  syncButton.classList.remove("disabled");
  syncButton.textContent =
    currentStorageMode === "sync" ? "cloud_done" : "cloud_sync";
  syncButton.title =
    currentStorageMode === "sync"
      ? "Firefox sync enabled"
      : "Firefox sync disabled";
}

function setupDragDropProtection() {
  document.addEventListener("dragenter", (event) => event.preventDefault());
  document.addEventListener("dragover", (event) => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  });
  document.addEventListener("dragleave", (event) => event.preventDefault());
  document.addEventListener("drop", (event) => event.preventDefault());
}

async function applyBrowserTheme() {
  if (!browser.theme || !browser.theme.getCurrent) return;

  try {
    const currentTheme = await browser.theme.getCurrent();
    const colors = currentTheme?.colors;

    if (!colors) return;

    const bg =
      colors.toolbar ||
      colors.frame ||
      colors.popup ||
      colors.tab_background_text ||
      "#121212";
    const text =
      colors.toolbar_text ||
      colors.tab_background_text ||
      colors.bookmark_text ||
      "white";
    const primary = colors.accentcolor || colors.textcolor || "#4fc3f7";
    const itemBg =
      colors.toolbar_field ||
      colors.toolbar_field_border ||
      "rgba(255,255,255,0.08)";

    setThemeVars({
      "--bg-color": bg,
      "--text-color": text,
      "--primary-color": primary,
      "--item-bg": itemBg,
      "--text-area-bg": itemBg,
      "--text-area-bg-focus": colors.toolbar_field || itemBg,
    });

    document.body.setAttribute("data-theme-source", "browser");
  } catch (error) {
    console.warn("Browser theme not available:", error);
  }
}

function setThemeVars(vars) {
  Object.entries(vars).forEach(([key, value]) => {
    document.documentElement.style.setProperty(key, value);
  });
}

async function setupThemeToggle() {
  const themeToggle = document.getElementById("toggle-theme");
  let { theme } = await browser.storage.local.get({ theme: "dark" });

  if (document.body.getAttribute("data-theme-source") !== "browser") {
    updateTheme(theme);
  }

  themeToggle.addEventListener("click", async () => {
    const newTheme =
      document.body.getAttribute("data-theme") === "dark" ? "light" : "dark";

    updateTheme(newTheme);
    document.body.removeAttribute("data-theme-source");
    await browser.storage.local.set({ theme: newTheme });
  });
}

function updateTheme(theme) {
  document.body.setAttribute("data-theme", theme);
  document.getElementById("toggle-theme").textContent =
    theme === "dark" ? "light_mode" : "dark_mode";
}

function setupEventListeners() {
  document
    .getElementById("toggle-sync")
    .addEventListener("click", toggleSyncMode);
  document.getElementById("add-link").addEventListener("click", addCurrentTab);
  document
    .getElementById("clear-completed")
    .addEventListener("click", clearCompleted);
  document.getElementById("clear-all").addEventListener("click", clearAll);
  document
    .getElementById("search-todo")
    .addEventListener("input", (e) =>
      filterTodoList(e.target.value.toLowerCase()),
    );
  document
    .getElementById("search-btn")
    .addEventListener("click", toggleSearchInput);
}

async function toggleSyncMode() {
  if (!syncSupported) return;
  const newMode = currentStorageMode === "sync" ? "local" : "sync";
  await switchStorageMode(newMode);
  await renderTodoList();
}

async function addCurrentTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });

  if (!tab) return;
  document.getElementById("search-todo").value = "";

  const { todoMark } = await getStoredData({ todoMark: [] });
  const nextData = [
    ...todoMark,
    { title: tab.title, url: tab.url, completed: false, note: "" },
  ];
  await setStoredData({ todoMark: nextData });
  await renderTodoList();
}

async function renderTodoList() {
  const { todoMark } = await getStoredData({ todoMark: [] });
  const listContainer = document.getElementById("todo-list");

  originalIndexes = todoMark.map((_, index) => index);
  listContainer.textContent = "";

  if (!todoMark.length) {
    const empty = document.createElement("p");
    empty.className = "empty-message";
    empty.textContent = "No items yet. Start by adding a current tab.";
    listContainer.appendChild(empty);
  } else {
    todoMark.forEach((todo, index) => {
      listContainer.appendChild(createTodoItemElement(todo, index));
    });
  }

  setupItemEventListeners();
  setupDragAndDrop();
}

function createTodoItemElement(todo, index) {
  const item = document.createElement("div");
  item.className = `todo-item${todo.completed ? " completed" : ""}`;
  item.draggable = true;
  item.dataset.index = index;

  const itemTop = document.createElement("div");
  itemTop.className = "item-top";

  const itemContent = document.createElement("div");
  itemContent.className = "item-content";

  const titleInput = document.createElement("input");
  titleInput.type = "text";
  titleInput.value = todo.title || "";
  titleInput.className = "item-title";
  titleInput.dataset.index = index;

  const link = document.createElement("a");
  link.href = todo.url || "#";
  link.target = "_blank";
  link.textContent = todo.url || "";

  itemContent.appendChild(titleInput);
  itemContent.appendChild(link);

  const itemEdit = document.createElement("div");
  itemEdit.className = "item-edit";

  const expandIcon = document.createElement("span");
  expandIcon.className = "material-symbols-outlined expand-details";
  expandIcon.textContent = "expand_circle_down";

  const completeIcon = document.createElement("span");
  completeIcon.className = "material-symbols-outlined mark-complete";
  completeIcon.dataset.index = index;
  completeIcon.textContent = "check_circle";

  const deleteIcon = document.createElement("span");
  deleteIcon.className = "material-symbols-outlined delete-item";
  deleteIcon.dataset.index = index;
  deleteIcon.textContent = "cancel";

  itemEdit.appendChild(expandIcon);
  itemEdit.appendChild(completeIcon);
  itemEdit.appendChild(deleteIcon);

  itemTop.appendChild(itemContent);
  itemTop.appendChild(itemEdit);

  const itemDetails = document.createElement("div");
  itemDetails.className = "item-details hidden";

  const noteTextarea = document.createElement("textarea");
  noteTextarea.className = "note-input";
  noteTextarea.dataset.index = index;
  noteTextarea.placeholder = "Add note...";
  noteTextarea.value = todo.note || "";

  itemDetails.appendChild(noteTextarea);
  item.appendChild(itemTop);
  item.appendChild(itemDetails);

  return item;
}

function setupItemEventListeners() {
  document.querySelectorAll(".expand-details").forEach((icon) => {
    icon.addEventListener("click", () =>
      icon
        .closest(".todo-item")
        .querySelector(".item-details")
        .classList.toggle("hidden"),
    );
  });

  document.querySelectorAll(".mark-complete").forEach((icon) => {
    icon.addEventListener("click", () =>
      updateCompletionStatus(icon.dataset.index),
    );
  });

  document.querySelectorAll(".delete-item").forEach((icon) => {
    icon.addEventListener("click", () => deleteItem(icon.dataset.index));
  });

  document.querySelectorAll(".note-input").forEach((textarea) => {
    textarea.addEventListener("input", (e) =>
      updateField(e.target.dataset.index, "note", e.target.value),
    );
  });

  document.querySelectorAll(".item-title").forEach((input) => {
    input.addEventListener("input", (e) =>
      updateField(e.target.dataset.index, "title", e.target.value),
    );
  });
}

async function updateField(index, field, value) {
  const { todoMark } = await getStoredData({ todoMark: [] });
  todoMark[index][field] = value;
  await setStoredData({ todoMark });
}

// Drag and Drop
function setupDragAndDrop() {
  const list = document.getElementById("todo-list");
  const items = document.querySelectorAll(".todo-item");
  let draggedItem = null;

  items.forEach((item) => {
    item.addEventListener("dragstart", (e) => {
      draggedItem = item;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.dropEffect = "move";
      e.dataTransfer.setData("text/plain", item.dataset.index);
      if (e.dataTransfer.setDragImage) {
        e.dataTransfer.setDragImage(item, 0, 0);
      }
      item.classList.add("dragging");
    });

    item.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      const target = e.currentTarget;
      const children = [...list.children];
      const draggedIndex = children.indexOf(draggedItem);
      const targetIndex = children.indexOf(target);

      if (draggedItem && target && target !== draggedItem) {
        if (draggedIndex < targetIndex) {
          list.insertBefore(target, draggedItem);
        } else {
          list.insertBefore(draggedItem, target);
        }
      }
    });

    item.addEventListener("drop", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const fromIndex = e.dataTransfer.getData("text/plain");
      const toIndex = [...list.children].indexOf(draggedItem);
      const { todoMark } = await getStoredData({ todoMark: [] });
      const movedItem = todoMark.splice(fromIndex, 1)[0];
      todoMark.splice(toIndex, 0, movedItem);
      await setStoredData({ todoMark });
      await renderTodoList();
    });

    item.addEventListener("dragend", () => {
      item.classList.remove("dragging");
    });
  });

  list.addEventListener("dragover", (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
  });

  list.addEventListener("drop", async (e) => {
    e.preventDefault();
    if (!draggedItem) return;

    const { todoMark } = await getStoredData({ todoMark: [] });
    const fromIndex = Number(e.dataTransfer.getData("text/plain"));
    const toIndex = [...list.children].indexOf(draggedItem);
    const movedItem = todoMark.splice(fromIndex, 1)[0];
    todoMark.splice(toIndex, 0, movedItem);
    await setStoredData({ todoMark });
    await renderTodoList();
  });
}

// Toggle search input
function toggleSearchInput() {
  const searchInput = document.getElementById("search-todo");
  searchInput.classList.toggle("visible");
  searchInput.focus();
}

async function clearCompleted() {
  const { todoMark } = await getStoredData({ todoMark: [] });
  const filtered = todoMark.filter((todo) => !todo.completed);
  await setStoredData({ todoMark: filtered });
  await renderTodoList();
}

async function clearAll() {
  await setStoredData({ todoMark: [] });
  await renderTodoList();
}

let filteredResults = [];
let originalIndexes = [];

async function filterTodoList(searchText) {
  const { todoMark } = await getStoredData({ todoMark: [] });

  filteredResults = [];
  originalIndexes = [];

  todoMark.forEach((todo, index) => {
    if (todo.title.toLowerCase().includes(searchText)) {
      filteredResults.push(todo);
      originalIndexes.push(index);
    }
  });

  const todoList = document.getElementById("todo-list");
  todoList.textContent = "";

  if (!filteredResults.length) {
    const empty = document.createElement("p");
    empty.className = "empty-message";
    empty.textContent = "No matches found";
    todoList.appendChild(empty);
  } else {
    filteredResults.forEach((todo, i) => {
      todoList.appendChild(createTodoItemElement(todo, i));
    });
  }

  if (searchText == "") setupDragAndDrop();
  setupItemEventListeners();
}

async function updateCompletionStatus(filteredIndex) {
  const { todoMark } = await getStoredData({ todoMark: [] });
  const originalIndex = originalIndexes[filteredIndex];

  if (originalIndex === undefined) return;

  todoMark[originalIndex].completed = !todoMark[originalIndex].completed;
  await setStoredData({ todoMark });

  const searchText = document.getElementById("search-todo").value.toLowerCase();
  searchText ? filterTodoList(searchText) : await renderTodoList();
}

async function deleteItem(filteredIndex) {
  const { todoMark } = await getStoredData({ todoMark: [] });
  const originalIndex = originalIndexes[filteredIndex];

  if (originalIndex === undefined) return;

  todoMark.splice(originalIndex, 1);
  await setStoredData({ todoMark });

  const searchText = document.getElementById("search-todo").value.toLowerCase();
  searchText ? filterTodoList(searchText) : await renderTodoList();
}
