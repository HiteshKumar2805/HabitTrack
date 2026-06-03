# HabitTracker

HackerProd is an Electron-based desktop productivity app with a terminal-inspired interface for managing tasks, notes, habits, Pomodoro progress, launch shortcuts, and app settings.

## Key Features

- Task manager with priority, tags, due dates, recurrence, and completion tracking
- Habit tracker with daily toggles, streak counting, and history logging
- Notes section with rich note storage
- Pomodoro tracker for work sessions and daily time totals
- Launch panel for quick access to apps, folders, and files
- Dark and light themes with adjustable font size and sound controls
- Local JSON persistence for app data
- Export/import data as JSON
- Custom window controls and keyboard shortcuts for a desktop experience

## Installation

```bash
cd /home/hiteshkumar/Documents/HackerProd-production
npm install
```

## Run in Development

```bash
npm start
```

## Build

```bash
npm run build:linux
npm run build:win
npm run build:all
```

## Project Structure

- `main.js` — Electron main process, window lifecycle, IPC handlers, data persistence
- `src/index.html` — Single-page React-powered UI and app logic
- `assets/` — App icon and static assets included in the build
- `package.json` — Project metadata, build settings, and scripts

## Data Storage

App data is stored locally under the Electron `userData` directory in `hackerprod-data.json`. This includes:

- tasks
- notes
- habits
- pomodoro statistics
- launch items
- settings

## Notes

- Do not commit `node_modules/` to GitHub.
- The app uses Electron `42.x` and `electron-builder` for packaging.
- Settings and window bounds are preserved between launches.

## License

MIT
