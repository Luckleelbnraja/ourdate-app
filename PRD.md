# PRD: OurDate v4.0 — Real-User Firebase Dating, Location Match, Full-Screen VC & WhatsApp-Style Chat

## 1. Product Vision & Architecture
**OurDate v4.0** is a static-hosted Indonesian dating & social discovery web application on **GitHub Pages** powered by **Firebase Realtime Database (`ourdate-app`)** and **native WebRTC** (with Metered.ca TURN relay) for real-time cross-device communication. Zero dummy/seed user profiles are used—all profiles come from real Firebase `/users`.

## 2. Core Features
1. **Unique `@username` & Strong SHA-256 Auth (`login.html`, `profile.html`):**
   - Case-preserving unique `@username` (`[a-zA-Z0-9_]{3,20}` with lowercase RTDB keys) and strong password validation (8+ chars, uppercase, lowercase, number) hashed via SHA-256.
   - Real-time online presence tracked via `/presence/{username}` with 60s heartbeat and `.onDisconnect().remove()`.

2. **Concise Landing Page (`index.html`):**
   - Clean hero greeting, live user stats, and couple success stories (redundant CTA buttons & feature grid removed since navigation lives in the sidebar/bottom bar).

3. **Explore & Matches with Collapsible Filters (`explore.html`, `matches.html`):**
   - Collapsible **Filter** panel (`Gender: Semua / Wanita / Pria`, search, interests, radius, age, online-only, reset) keeps mobile screens compact.
   - **Real Online Status:** Users show `Online` only if active in `/presence` within the last 3 minutes; otherwise `Offline` / `Aktif X mnt lalu`.
   - **Real Coordinate Distance:** Uses actual `(lat, lng)` saved per user via `navigator.geolocation` (no fake hash offsets).
   - **Matches 24-Hour Shuffle:** Swiped/passed cards stay hidden for 24 hours (`passedTimestamps`). Reloading only re-shuffles remaining eligible cards via Fisher-Yates shuffle.

4. **OmeTV-Style Live VC (`vc.html`, `vc.js`):**
   - Gender filter pills (`Semua`, `Wanita`, `Pria`) matched symmetrically in Firebase `/vc_queue`.
   - **Mulai Cari Partner → Skip** toggle + separate **Stop** button.
   - **Clean Minimal States:** OurDate icon when idle, clean loading spinner when searching (no verbose technical copy).
   - **Mobile Full-Screen (`100dvh`) + Draggable Swappable PiP:** Corner PiP can be dragged freely (Pointer Events, snap-to-corner on release) and tapped (`<= 8px` move) to swap local and partner video positions.
   - **Camera Mirror Orientation:** Mirror (`scaleX(-1)`) applies strictly to the front (`user`) camera `<video>` element; back (`environment`) camera and all remote partner videos always render un-mirrored (`transform: none`), preserved across swaps.
   - **Desktop Full Screen:** Native Fullscreen API toggle button.
   - **Mutual Love ❤️:** Synced via `/vc_rooms/{roomId}/likes`, auto-unlocking `chat.html`.

5. **WhatsApp-Style Chat & Call/VC (`chat.html`):**
   - Clean sticky search bar (only search input—no redundant username bar) + sticky `Obrolan / Permintaan Masuk` tabs with independently scrolling chat list.
   - Full-screen mobile chat room (`100dvh`) with back arrow (`←`).
   - Header has **Call** (audio) and **VC** (video) buttons launching native WebRTC calls with incoming WhatsApp-style pop-up + ringtone and `modal-fullscreen-md-down` PiP with switch camera & clean `track.stop()`.
   - **WhatsApp-Style Message Gestures:** Long-press (or right-click) opens **Balas / Salin / Edit / Hapus** menu; swipe-right automatically quotes the message for **Reply**.

6. **Streamlined Settings (`settings.html`):**
   - Dark Mode, Privacy toggles, Notifications, and Logout (removed redundant GPS/Preference/Reset Demo controls).
