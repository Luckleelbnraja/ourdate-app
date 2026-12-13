# PRD: OurDate v3.1 — Firebase Realtime VC Auto-Match, Gender & Location Filter, ID Chat & Call

## 1. Product Vision & Architecture
**OurDate v3.1** is a static-hosted Indonesian dating & social discovery web application on **GitHub Pages** powered by **Firebase Realtime Database (`ourdate-app`)** and **PeerJS (WebRTC)** for cross-device real-time interactions without a custom backend server.

## 2. Core Features & Requirements
1. **Reliable Account Registry & Login (`login.html` & `profile.html`):**
   - Users register with an auto-generated `OurDate ID` (`OD-XXXX`, with `Acak` button), Full Name, Username, Gender (`Pria` / `Wanita`), Age, City, and optional Password.
   - Accounts persist in both `localStorage` (`ourdate_accounts_v3`) and Firebase `/users/{ourdateId}`, with live online presence tracked in `/presence/{ourdateId}`.
   - Logging out (`Keluar`) returns to `login.html` with clean empty inputs (fixing duplicated ID strings), quick-login chips for locally saved accounts, and a 1-click **"Masuk Demo (Raka Pratama · OD-4921)"** button.

2. **Target Gender + Current Location Distance Filter (`matches.html` & `explore.html`):**
   - Leomatch-style card discovery keeping OurDate's visual design.
   - Combines **Browser Geolocation API** (`navigator.geolocation`) distance radius (`5 km` – `100 km`, with Manado fallback if GPS is denied) and a **Target Gender Filter (`Semua`, `Wanita`, `Pria`)**.
   - Mutual Like unlocks a match and enables chat.

3. **OmeTV-Style Random Live VC + Mutual Love (`vc.html`):**
   - Uses real browser camera & microphone streams (`navigator.mediaDevices.getUserMedia({ video: true, audio: true })`).
   - **No location filter** (global random matchmaking).
   - Clicking **"Mulai Cari Partner (Live)"** registers the user's PeerJS ID in Firebase `/vc_queue/{ourdateId}` and automatically pairs two waiting online users via WebRTC—no manual ID typing required (also retains optional manual ID call).
   - Controls: `Skip / Next`, `Mic Toggle`, `Camera Toggle`, and `Love ❤️`. When both users press `Love ❤️` in `/vc_rooms/{roomId}/likes`, both trigger a **"Mutual Love!"** celebration and automatically add each other to `chat.html`.
   - **Mobile Full-Screen VC & Floating PiP (`< 768px`):** On mobile devices, the Live VC arena expands to full-screen (`100dvh`) with the partner video in `object-fit: cover`, local camera floating as a tappable top-right PiP (`100px × 145px`, `border-radius: 14px`), top minimize/love bar, and a glassmorphism bottom control bar respecting `safe-area-inset-bottom`.

4. **Cross-Device Chat, ID/Name Search, Confirmation, Voice Call & VC (`chat.html`):**
   - Search users by **Name** or **OurDate ID** (`OD-XXXX`) across Firebase `/users` and local profiles.
   - **Friend Confirmation Flow:** Users send a *"Permintaan Chat"* (`/requests/{targetId}/{senderId}`). Messaging unlocks only after the recipient accepts in *"Permintaan Masuk"*.
   - Real-time messaging via Firebase `/chats/{pairId}/messages` with live typing indicators and working emoji picker.
   - Active chat header includes **Call** (real mic audio via `getUserMedia` + PeerJS) and **VC** (real webcam + mic video call via `getUserMedia` + PeerJS) with duration timer, mute/camera toggles, and hang-up controls.
   - **Mobile Full-Screen In-Chat VC (WhatsApp-style):** `#inChatCallModal` uses `modal-fullscreen-md-down` (`100dvh`) on mobile with `#callRemoteVideo` full-screen (`object-fit: cover`), overlay partner name & timer at top, tappable `#callLocalVideo` floating PiP (`96px × 136px`) at top-right, and floating glassmorphism controls (`Mic`, `Camera`, `Switch Camera`, `Hang Up`) at the bottom.
