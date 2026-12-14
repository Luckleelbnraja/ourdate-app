# SKILL.md — UI/UX & Realtime Engineering Standards (v4.0)

## 1. Visual & Navigation Standards
- Maintain OurDate's Rose Coral palette (`--od-primary: #ff4d6d`, gradient `#ff4d6d` to `#ff758f`), `16px` rounded cards, and full `[data-theme="dark"]` support across all 8 HTML files.
- Keep desktop sidebar and mobile bottom navigation consistent (`Beranda`, `Explore`, `Matches`, `Live VC`, `Chat`, `Profil`, `Pengaturan`).

## 2. Real-Time Presence, Geolocation & Match Queue
- **Zero Dummy Data:** Load all real users from Firebase `/users` and exclude the current user's own `id`.
- **Accurate Presence:** Mark a user `Online` only when `/presence/{key}` has `status === "online"` and `Date.now() - lastSeen < 180000` (3-minute window), backed by a 60s heartbeat and `.onDisconnect().remove()`.
- **Real Coordinates:** Calculate Haversine distance strictly from actual `(lat, lng)` saved per user; display `"Lokasi belum diatur"` if coordinates are missing.
- **24-Hour Shuffle (`matches.html`):** Persist `passedTimestamps` per user ID and expire entries after 24 hours; never reset already-swiped/matched cards on reload—only Fisher-Yates shuffle remaining candidates.

## 3. Live VC & In-Chat Call/VC Standards
- Use native `RTCPeerConnection` + Firebase RTDB signaling (`OurDateVC.createFirebaseCall`) with Metered.ca TURN relay servers.
- Stop all active `MediaStream` tracks (`track.stop()`) when skipping, stopping, switching cameras, hanging up, closing modals, or leaving the page.
- On mobile (`< 768px`), render full-screen `100dvh` video (`object-fit: cover`) with a swappable floating corner PiP and glassmorphism bottom controls respecting `env(safe-area-inset-bottom)`.
- On desktop (`>= 768px`), keep split-screen layout in `vc.html` (plus native Full Screen toggle) and centered call modals in `chat.html`.

## 4. WhatsApp-Style Chat UX (`chat.html`)
- Apply `.od-mirror` (`scaleX(-1)`) strictly to the front (`user`) camera `<video>` element; apply `.od-no-mirror` (`transform: none`) to back (`environment`) camera and all remote partner videos so orientation stays accurate during swaps.
- Floating PiP uses `OurDateVC.makeDraggablePip()` (Pointer Events, `touch-action: none`, `> 8px` drag threshold with viewport bounds and snap-to-corner release) so dragging never triggers an accidental swap tap.
- In `chat.html`, keep the search bar and `Obrolan / Permintaan Masuk` tabs stationary above an independently scrollable `.od-chat-list-scroll` (`flex: 1 1 0; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch;`).
- Support mobile full-screen chat rooms (`body.chat-room-open`) with a clean header (`←`, partner info, `Call`, `VC`).
- Message interactions use long-press / right-click (**Balas, Salin, Edit, Hapus**) and swipe-right to reply with quote preview.
