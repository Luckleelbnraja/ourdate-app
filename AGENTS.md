# AGENTS.md — Workspace Rules & File Architecture (v3.1)

## 1. Tech Stack & CDN Dependencies
- Pure static HTML5, CSS3, Vanilla JS (ES6+), Bootstrap 5.3.3 CDN, Bootstrap Icons CDN, PeerJS `1.5.4` CDN, and Firebase JS SDK `10.12.2` **Compat** (`firebase-app-compat.js` + `firebase-database-compat.js`).
- Relative paths only (`./assets/...`) so GitHub Pages subpath hosting works seamlessly.
- Preserve existing sanitized images in `./assets/images/` (`date-logo.png`, `putri.jpg`, `rina.jpg`, `sinta.jpg`, `andi.jpg`, `budi.jpg`, `dian.jpg`, `andi-couple.jpg`, `budi-couple.jpg`, `dian-couple.jpg`, `petualangan.jpg`).

## 2. Directory Structure Contract
```text
/
├── index.html          # Landing page
├── login.html          # Register / Login with auto-generated OurDate ID
├── explore.html        # Grid discovery (Gender + Current Location filter)
├── matches.html        # Leomatch-style swipe stack (Gender + Current Location filter)
├── vc.html             # OmeTV-style Firebase queue random VC + Mutual Love
├── chat.html           # Realtime chat + Name/ID search + Request confirmation + Call & VC
├── profile.html        # User profile, copyable OurDate ID, avatar upload
├── settings.html       # GPS reset, privacy, dark mode
├── PRD.md
├── AGENTS.md
├── SKILL.md
└── assets/
    ├── css/style.css   # Unified design system, VC & call modals, dark mode, mobile nav
    └── js/
        ├── firebase-config.js  # Initialized with project `ourdate-app` RTDB credentials
        ├── data.js             # Seed profiles with coordinates, gender, IDs (OD-XXXX)
        ├── geo.js              # Browser Geolocation + Haversine distance calculator
        ├── store.js            # Syncs accounts, requests, matches, and chats (Firebase + localStorage)
        ├── vc.js               # Firebase `/vc_queue` matchmaking + PeerJS WebRTC + Mutual Love
        └── app.js              # Shared navigation, auth/demo session, and page controllers

- Every HTML page (`index.html`, `login.html`, `explore.html`, `matches.html`, `vc.html`, `chat.html`, `profile.html`, `settings.html`) must load scripts in this exact order before page controllers:
  1. `firebase-app-compat.js`
  2. `firebase-database-compat.js`
  3. `peerjs.min.js`
  4. `./assets/js/firebase-config.js`
  5. `./assets/js/data.js`, `./assets/js/geo.js`, `./assets/js/store.js`, `./assets/js/vc.js`, `./assets/js/app.js` (as applicable per page).
- After editing HTML files, run a check across all `.html` files and report any file that was updated or still missing any script in the sequence.
