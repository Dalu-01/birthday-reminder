# YCM Celebration Hub

A birthday and wedding anniversary reminder and celebration hub for the Ikeja Chapel YCM Media Team. Features an iOS 26 Liquid Design interface with a password-protected dashboard, celebration graphics generator, members directory, and a public onboarding registration portal.

## Features

- **Password-Protected Dashboard** — Access control for the media team
- **Upcoming Celebrations** — Automatic alerts for birthdays and anniversaries within 7 days
- **Graphics Card Generator** — Canvas-based celebration card builder with multiple templates (Royal Gold, Liquid Aurora, Confetti Splash, Minimalist)
- **Members Directory** — Full CRUD operations with search, sort, and filtering
- **Notifications Log** — Track onboarding registrations
- **Settings & Connections** — Hybrid Firestore connection, reminder thresholds, password management, and JSON export
- **Member Registration Portal** — Public-facing multi-step form for members to submit profiles and photos
- **Theme Support** — Light, dark, and system-automatic modes

## Tech Stack

- HTML5 + CSS3 + Vanilla JavaScript (ES Modules)
- [Vite](https://vitejs.dev/) for build tooling
- Canvas API for celebration card rendering
- [canvas-confetti](https://www.krzysztofzuraw.com/projects/canvas-confetti/) for visual effects
- [Font Awesome 6](https://fontawesome.com/) for icons
- [Firebase Firestore](https://firebase.google.com/) (optional, hybrid offline-first)

## Getting Started

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

The app runs entirely in the browser. It uses `localStorage` by default for data persistence. You can optionally connect a Firebase backend via the dashboard Settings page.

## Project Structure

```
├── index.html          # Dashboard (login, reminders, graphics, members, notifications, settings)
├── register.html       # Public member registration portal
├── package.json
├── src/
│   ├── app.js          # Dashboard controller and graphics generator
│   ├── db.js           # Unified database layer (localStorage + Firestore)
│   ├── style.css       # Dashboard styles (Liquid Design system)
│   ├── register.js     # Registration portal logic
│   └── register.css    # Registration portal styles
└── ycm-logo.png        # Organization logo
```

## Password

Default access password: `media2026` (configurable in Settings > Media Team Password).
