
---

### 3. `SKILL.md` (Versi Final v3.1)
```markdown
# SKILL.md — UI/UX & Realtime Engineering Standards (v3.1)

## 1. Visual & Navigation Standards
- Keep OurDate's Rose Coral palette (`--od-primary: #ff4d6d`, gradient `#ff4d6d` to `#ff758f`), `16px` rounded cards, and full `[data-theme="dark"]` support across all 8 HTML files.
- Navigation includes: `Beranda`, `Explore`, `Matches`, `Live VC` (with pulsing live badge), `Chat` (with unread + pending request counter badge), `Profil`, and `Pengaturan`.

## 2. Firebase Queue & Deterministic WebRTC Pairing (`vc.js`)
- Register `.onDisconnect().remove()` on `/vc_queue/{ourdateId}` and `/presence/{ourdateId}` so closed tabs never leave ghost users in the queue.
- Prevent self-matching (`candidate.id !== currentUser.id`) and use deterministic pairing (lexicographically smaller `ourdateId` initiates `peer.call()`, while the partner answers via `peer.on('call')`) to avoid WebRTC race conditions.
- Safely wrap `navigator.mediaDevices.getUserMedia` in `try/catch` to handle `NotAllowedError` or `NotFoundError` with clear Indonesian user guidance.

## 3. Gender + Distance Filter & In-Chat Call/VC
- In `matches.html` and `explore.html`, filter profiles by BOTH `targetGender` (`all` | `pria` | `wanita`) and `distanceKm <= maxDistanceKm`, providing a 1-click reset button when 0 results match.
- In `chat.html`, render `Call` (`bi-telephone-fill`) and `VC` (`bi-camera-video-fill`) buttons in the active chat header that initiate real `getUserMedia` + WebRTC audio or video calls with live timer, mute/cam/switch-camera toggles, and clean hang-up cleanup.

## 4. Mobile Full-Screen VC & WhatsApp-Style PiP (`< 768px`)
- Scope all full-screen VC rules inside `@media (max-width: 767.98px)` so desktop split-screen (`vc.html`) and centered call modals (`chat.html`) remain unaffected.
- Use `100dvh` with `100vh` fallback and `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)` padding so controls clear mobile notches and home bars.
- Partner video uses `object-fit: cover` filling the entire viewport; local camera renders as a tappable floating PiP (`100px × 145px` on `vc.html`, `96px × 136px` on `chat.html`, toggleable to compact `.pip-mini`) in the top-right corner.
- Always stop active `MediaStream` tracks (`track.stop()`) when skipping, switching cameras, hanging up, closing modals, or leaving the page.
