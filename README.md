# TodoMark Firefox Extension

**TodoMark** is a compact Firefox popup utility for saving the current tab, managing links, and adding notes. Save tabs instantly, edit titles/URLs/notes, mark items complete, reorder entries with drag-and-drop, filter with search, and choose between local storage or Firefox sync. The UI also adapts to browser theme colors when available.

## Store summary

Save tabs, notes and links from Firefox quickly. Edit titles, URLs and notes, mark items complete, drag to reorder, filter with search, and optionally sync your list with Firefox.

## Features

- **Save current tab**: Add the active tab to your list with one click.
- **Edit title, URL and notes**: Change item details inline and add a note.
- **Expand item details**: Open a note panel for each entry.
- **Complete and delete**: Mark entries complete, remove individual items, or clear completed/all.
- **Search & filter**: Find items by title instantly.
- **Drag-and-drop reorder**: Rearrange items without closing the popup.
- **Theme-aware UI**: Supports browser theme colors plus manual dark/light toggle.
- **Firefox sync support**: Switch between local storage and `browser.storage.sync` when available.

## Usage

- Add the current tab's URL to your list by clicking the Add URL button.
- Edit the title and URL of any item by clicking the corresponding fields.
- Mark an item as complete or delete it using the action buttons.
- Use the search bar to filter your list.
- Toggle dark/light theme using the theme button.
- Drag items to reorder them without closing the popup.

## Installation

To install the extension locally in Firefox:

1. Open Firefox and navigate to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on**.
3. Choose the `manifest.json` file from this project folder.

Install from Firefox Add-ons: https://addons.mozilla.org/en-US/firefox/addon/todo-mark/

> For development, update source files and reload the extension from the same page.

## Usage

Click the `TodoMark` toolbar icon to open the popup.

- Click the **add** button to save the current tab.
- Use the **search** field to filter items.
- Toggle the **theme** button for dark/light mode.
- Use the **sync** button to switch between local and Firefox sync storage.
- Drag items to reorder them without closing the popup.
- Clear completed or clear all items from the top control bar.

## Development

If you want to test changes faster, use Firefox's debugging page to reload the extension whenever you update code.

## License

This project is open-source and available under the [MIT License](LICENSE).
