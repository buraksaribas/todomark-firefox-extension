# TodoMark Firefox Extension

**TodoMark** is a compact, offline-ready Firefox popup utility for saving the current tab, managing links, and adding notes. Save tabs instantly or add items manually, edit titles/URLs/notes inline, filter by status or search across all fields, reorder entries with drag-and-drop, back up via JSON export/import, and choose between local storage or Firefox Sync.

## Store summary

Save tabs, notes, and links from Firefox quickly. Edit titles, URLs, and notes, filter by status or search, drag to reorder, export/import JSON backups, and optionally sync your list with Firefox.

## Features

- **Save current tab & manual add**: Add the active tab with one click (with duplicate URL detection) or create custom link/note entries manually.
- **Edit title, URL, and notes**: Edit titles inline and expand any item to update its URL (with validation) and notes.
- **Complete, delete & undo**: Mark items complete, delete items or clear completed/all with confirmation and quick Undo support.
- **Search & status filters**: Search across titles, URLs, and notes, and filter by **All**, **Active**, or **Completed**.
- **Drag-and-drop reorder**: Rearrange items smoothly without closing the popup.
- **JSON export & import**: Back up your list to a `.json` file or import items from a backup.
- **Theme-aware & offline UI**: Adapts to Firefox theme colors with a manual dark/light toggle and uses built-in inline SVG icons (no external font requests).
- **Firefox Sync support**: Switch between `browser.storage.local` and `browser.storage.sync` with quota error handling.
- **Minimal permissions**: Uses only `storage`, `activeTab`, and `theme`.

## Installation

To install the extension locally in Firefox:

1. Open Firefox and navigate to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on**.
3. Choose the `manifest.json` file from this project folder.

Install from Firefox Add-ons: https://addons.mozilla.org/en-US/firefox/addon/todo-mark/

> For development, update source files and reload the extension from the same page.

## Usage

Click the `TodoMark` toolbar icon to open the popup:

- Click **Save current tab** (`+`) to save the active tab, or **Add item manually** (pencil) to create a custom entry.
- Expand an item's chevron button to edit its **URL** and **note**.
- Use the **search** bar to filter across titles, URLs, and notes, and use the **All / Active / Completed** chips to switch views.
- Use the toolbar icons to toggle **dark/light theme**, switch **Firefox Sync**, **export/import JSON**, or clear completed/all items.
- Drag items to reorder them when viewing the full unfiltered list.

## License

This project is open-source and available under the [MIT License](LICENSE).
