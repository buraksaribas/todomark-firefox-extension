document.addEventListener("DOMContentLoaded", async () => {
  setupThemeToggle();
  setupEventListeners();
  await renderTodoList();
});

async function setupThemeToggle() {
  const themeToggle = document.getElementById("toggle-theme");
  let { theme } = await browser.storage.local.get({ theme: "dark" });
  updateTheme(theme);

  themeToggle.addEventListener("click", async () => {
    const newTheme =
      document.body.getAttribute("data-theme") === "dark" ? "light" : "dark";

    updateTheme(newTheme);
    await browser.storage.local.set({ theme: newTheme });
  });
}

function updateTheme(theme) {
  document.body.setAttribute("data-theme", theme);
  document.getElementById("toggle-theme").textContent =
    theme === "dark" ? "light_mode" : "dark_mode";
}

function setupEventListeners() {
  document.getElementById("add-link").addEventListener("click", addCurrentTab);
  document
    .getElementById("search-todo")
    .addEventListener("input", (e) =>
      filterTodoList(e.target.value.toLowerCase())
    );
  document
    .getElementById("search-btn")
    .addEventListener("click", toggleSearchInput);
}

async function addCurrentTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });

  if (!tab) return;
  document.getElementById("search-todo").value = "";

  let { todoMark } = await browser.storage.local.get({ todoMark: [] });
  todoMark.push({ title: tab.title, url: tab.url, completed: false, note: "" });
  await browser.storage.local.set({ todoMark });
  await renderTodoList();
}

async function renderTodoList() {
  let { todoMark } = await browser.storage.local.get({ todoMark: [] });
  const listContainer = document.getElementById("todo-list");

  originalIndexes = todoMark.map((_, index) => index);

  listContainer.innerHTML = todoMark.length
    ? todoMark.map((todo, index) => generateTodoItem(todo, index)).join("")
    : "<p class='empty-message'>List is empty!</p>";

  setupItemEventListeners();
  setupDragAndDrop();
}

function generateTodoItem(todo, index) {
  return `
    <div class="todo-item ${
      todo.completed ? "completed" : ""
    }" draggable="true" data-index="${index}">
      <div class="item-top">
        <div class="item-content">
          <input type="text" value="${
            todo.title
          }" class="item-title" data-index="${index}"/>
          <a href="${todo.url}" target="_blank">${todo.url}</a>
        </div>
        <div class="item-edit">
          <span class="material-symbols-outlined expand-details">expand_circle_down</span>
          <span class="material-symbols-outlined mark-complete" data-index="${index}">check_circle</span>
          <span class="material-symbols-outlined delete-item" data-index="${index}">cancel</span>
        </div>
      </div>
      <div class="item-details">
        <textarea class="note-input" data-index="${index}" placeholder="Add note...">${
    todo.note || ""
  }</textarea>
      </div>
    </div>`;
}

function setupItemEventListeners() {
  document.querySelectorAll(".expand-details").forEach((icon) => {
    icon.addEventListener("click", () =>
      icon
        .closest(".todo-item")
        .querySelector(".item-details")
        .classList.toggle("hidden")
    );
  });

  document.querySelectorAll(".mark-complete").forEach((icon) => {
    icon.addEventListener("click", () =>
      updateCompletionStatus(icon.dataset.index)
    );
  });

  document.querySelectorAll(".delete-item").forEach((icon) => {
    icon.addEventListener("click", () => deleteItem(icon.dataset.index));
  });

  document.querySelectorAll(".note-input").forEach((textarea) => {
    textarea.addEventListener("input", (e) =>
      updateField(e.target.dataset.index, "note", e.target.value)
    );
  });

  document.querySelectorAll(".item-title").forEach((input) => {
    input.addEventListener("input", (e) =>
      updateField(e.target.dataset.index, "title", e.target.value)
    );
  });
}

async function updateField(index, field, value) {
  let { todoMark } = await browser.storage.local.get({ todoMark: [] });
  todoMark[index][field] = value;
  await browser.storage.local.set({ todoMark });
}

// Drag and Drop
function setupDragAndDrop() {
  const items = document.querySelectorAll(".todo-item");
  let draggedItem = null;

  items.forEach((item) => {
    item.addEventListener("dragstart", (e) => {
      draggedItem = item;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", item.dataset.index);
      item.classList.add("dragging");
    });

    item.addEventListener("dragover", (e) => {
      e.preventDefault();
      const target = e.target.closest(".todo-item");
      if (target && target !== draggedItem) {
        const list = document.getElementById("todo-list");
        const children = [...list.children];
        const draggedIndex = children.indexOf(draggedItem);
        const targetIndex = children.indexOf(target);

        if (draggedIndex < targetIndex) {
          list.insertBefore(target, draggedItem);
        } else {
          list.insertBefore(draggedItem, target);
        }
      }
    });

    item.addEventListener("drop", async (e) => {
      e.preventDefault();
      const fromIndex = e.dataTransfer.getData("text/plain");
      const toIndex = [
        ...document.getElementById("todo-list").children,
      ].indexOf(draggedItem);
      let { todoMark } = await browser.storage.local.get({ todoMark: [] });
      const movedItem = todoMark.splice(fromIndex, 1)[0];
      todoMark.splice(toIndex, 0, movedItem);
      await browser.storage.local.set({ todoMark });
      await renderTodoList();
    });

    item.addEventListener("dragend", () => {
      item.classList.remove("dragging");
    });
  });
}

// Toggle search input
function toggleSearchInput() {
  const searchInput = document.getElementById("search-todo");
  searchInput.classList.toggle("visible");
  searchInput.focus();
}

let filteredResults = [];
let originalIndexes = [];

async function filterTodoList(searchText) {
  let { todoMark } = await browser.storage.local.get({ todoMark: [] });

  filteredResults = [];
  originalIndexes = [];

  todoMark.forEach((todo, index) => {
    if (todo.title.toLowerCase().includes(searchText)) {
      filteredResults.push(todo);
      originalIndexes.push(index);
    }
  });

  document.getElementById("todo-list").innerHTML = filteredResults.length
    ? filteredResults.map((todo, i) => generateTodoItem(todo, i)).join("")
    : "<p class='empty-message'>No result!</p>";

  if (searchText == "") setupDragAndDrop();
  setupItemEventListeners();
}

async function updateCompletionStatus(filteredIndex) {
  let { todoMark } = await browser.storage.local.get({ todoMark: [] });
  const originalIndex = originalIndexes[filteredIndex];

  if (originalIndex === undefined) return;

  todoMark[originalIndex].completed = !todoMark[originalIndex].completed;
  await browser.storage.local.set({ todoMark });

  const searchText = document.getElementById("search-todo").value.toLowerCase();
  searchText ? filterTodoList(searchText) : await renderTodoList();
}

async function deleteItem(filteredIndex) {
  let { todoMark } = await browser.storage.local.get({ todoMark: [] });
  const originalIndex = originalIndexes[filteredIndex];

  if (originalIndex === undefined) return;

  todoMark.splice(originalIndex, 1);
  await browser.storage.local.set({ todoMark });

  const searchText = document.getElementById("search-todo").value.toLowerCase();
  searchText ? filterTodoList(searchText) : await renderTodoList();
}
