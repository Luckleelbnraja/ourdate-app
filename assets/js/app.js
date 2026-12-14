/**
 * OurDate v2.1 — Shared Shell, Navigation, Auth/Accounts, Gender+Geo Filters,
 * In-Chat Voice/Video Call (getUserMedia + PeerJS), and Page Controllers
 */
window.OurDateApp = (function () {
    const NAV_ITEMS = [
        { id: "index",    href: "index.html",    icon: "bi-house-heart-fill",  label: "Beranda" },
        { id: "explore",  href: "explore.html",  icon: "bi-compass-fill",      label: "Explore" },
        { id: "matches",  href: "matches.html",  icon: "bi-heart-fill",        label: "Matches" },
        { id: "vc",       href: "vc.html",       icon: "bi-camera-video-fill", label: "Live VC", live: true },
        { id: "chat",     href: "chat.html",     icon: "bi-chat-dots-fill",    label: "Chat", badge: true },
        { id: "profile",  href: "profile.html",  icon: "bi-person-fill",       label: "Profil" },
        { id: "settings", href: "settings.html", icon: "bi-gear-fill",         label: "Pengaturan" }
    ];

    function getActivePage() {
        const page = document.body.dataset.page;
        if (page) return page;
        const file = window.location.pathname.split("/").pop() || "index.html";
        return file.replace(".html", "") || "index";
    }

    function applyTheme() {
        try {
            const state = OurDateStore.getState();
            const theme = (state && state.settings && state.settings.theme) || "light";
            document.documentElement.setAttribute("data-theme", theme);
        } catch (e) {
            document.documentElement.setAttribute("data-theme", "light");
        }
    }

    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    let ringtoneTimer = null;

    function stopIncomingRingtone() {
        if (ringtoneTimer) {
            clearInterval(ringtoneTimer);
            ringtoneTimer = null;
        }
        if (navigator.vibrate) {
            try { navigator.vibrate(0); } catch (e) {}
        }
    }

    function playIncomingRingtone() {
        stopIncomingRingtone();
        const beep = () => {
            try {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                const ctx = new AudioCtx();
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "sine";
                osc.frequency.setValueAtTime(660, ctx.currentTime);
                osc.frequency.setValueAtTime(880, ctx.currentTime + 0.18);
                gain.gain.setValueAtTime(0.06, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start();
                osc.stop(ctx.currentTime + 0.46);
                setTimeout(() => ctx.close().catch(() => {}), 550);
            } catch (e) {}
            if (navigator.vibrate) {
                try { navigator.vibrate([220, 120, 220]); } catch (e) {}
            }
        };
        beep();
        ringtoneTimer = setInterval(beep, 1800);
    }

    function dismissIncomingCallPopup() {
        stopIncomingRingtone();
        const old = document.getElementById("odIncomingCallBackdrop");
        if (old) old.remove();
        const oldBanner = document.getElementById("odIncomingCallBanner");
        if (oldBanner) oldBanner.remove();
    }

    function showIncomingCallPopup(inv, handlers) {
        dismissIncomingCallPopup();
        const isVideo = inv.mode === "video";
        const label = isVideo ? "Video Call (VC) masuk..." : "Telepon suara masuk...";
        const profile = findProfileById(inv.fromId) || {};
        const avatar = inv.fromPhoto || profile.photo || "./assets/images/date-logo.png";
        const displayName = inv.fromName || profile.name || inv.fromId;
        const displayUser = inv.fromUsername || profile.username || `@${inv.fromId}`;

        const backdrop = document.createElement("div");
        backdrop.id = "odIncomingCallBackdrop";
        backdrop.className = "od-incoming-backdrop";
        backdrop.innerHTML = `
            <div class="od-incoming-modal" role="dialog" aria-modal="true">
                <span class="badge rounded-pill bg-danger mb-3 px-3 py-2">
                    <i class="bi bi-${isVideo ? "camera-video-fill" : "telephone-fill"} me-1"></i> ${label}
                </span>
                <img src="${avatar}" alt="${escapeHtml(displayName)}" class="od-incoming-avatar">
                <h4 class="fw-bold mb-1">${escapeHtml(displayName)}</h4>
                <div class="small text-white-50">${escapeHtml(displayUser)}</div>
                <div class="od-incoming-actions">
                    <div class="d-flex flex-column align-items-center gap-1">
                        <button type="button" class="od-incoming-btn reject" id="odPopupRejectBtn" title="Tolak">
                            <i class="bi bi-telephone-x-fill"></i>
                        </button>
                        <small class="text-white-50">Tolak</small>
                    </div>
                    <div class="d-flex flex-column align-items-center gap-1">
                        <button type="button" class="od-incoming-btn accept" id="odPopupAcceptBtn" title="Terima">
                            <i class="bi bi-${isVideo ? "camera-video-fill" : "telephone-fill"}"></i>
                        </button>
                        <small class="text-white-50">Terima</small>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(backdrop);
        playIncomingRingtone();

        document.getElementById("odPopupAcceptBtn").onclick = () => {
            dismissIncomingCallPopup();
            if (handlers && handlers.onAccept) handlers.onAccept();
        };
        document.getElementById("odPopupRejectBtn").onclick = () => {
            dismissIncomingCallPopup();
            if (handlers && handlers.onReject) handlers.onReject();
        };
    }

    function showToast(message, type = "primary") {
        let container = document.getElementById("odToastContainer");
        if (!container) {
            container = document.createElement("div");
            container.id = "odToastContainer";
            container.className = "od-toast-container";
            document.body.appendChild(container);
        }

        const bgClass = type === "success" ? "text-bg-success" :
                        type === "danger"  ? "text-bg-danger" :
                        type === "warning" ? "text-bg-warning" :
                        "text-bg-dark";

        const toastEl = document.createElement("div");
        toastEl.className = `toast align-items-center ${bgClass} border-0 shadow mb-2`;
        toastEl.setAttribute("role", "alert");
        toastEl.innerHTML = `
            <div class="d-flex">
                <div class="toast-body fw-semibold">${escapeHtml(message)}</div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
            </div>
        `;
        container.appendChild(toastEl);

        if (window.bootstrap && bootstrap.Toast) {
            const toast = new bootstrap.Toast(toastEl, { delay: 2600 });
            toast.show();
            toastEl.addEventListener("hidden.bs.toast", () => toastEl.remove());
        } else {
            toastEl.classList.add("show");
            setTimeout(() => toastEl.remove(), 2600);
        }
    }

    function copyText(text, label = "ID berhasil disalin!") {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(
                () => showToast(label, "success"),
                () => showToast(`Salin manual: ${text}`, "warning")
            );
        } else {
            showToast(`Salin manual: ${text}`, "warning");
        }
    }

    function updateNavBadges() {
        const total = OurDateStore.getTotalChatBadge();
        document.querySelectorAll("[data-od-unread]").forEach((el) => {
            if (total > 0) {
                el.textContent = total > 99 ? "99+" : total;
                el.style.display = "inline-flex";
            } else {
                el.style.display = "none";
            }
        });
    }

    function syncUserMini() {
        const user = OurDateStore.getSession();
        if (!user) return;
        document.querySelectorAll("[data-od-user-name]").forEach((el) => {
            el.textContent = `${user.firstName} ${user.lastName}`.trim();
        });
        document.querySelectorAll("[data-od-user-id]").forEach((el) => {
            el.textContent = user.username;
        });
        document.querySelectorAll("[data-od-user-meta]").forEach((el) => {
            el.textContent = `${user.username} · ${user.city}`;
        });
        document.querySelectorAll("[data-od-user-avatar]").forEach((el) => {
            el.src = user.avatar || "./assets/images/date-logo.png";
        });
    }

    function renderNavigation() {
        const active = getActivePage();
        if (active === "login") return;

        const sidebarSlot = document.getElementById("odSidebar");
        if (sidebarSlot) {
            const linksHtml = NAV_ITEMS.map((item) => `
                <li>
                    <a href="${item.href}" class="od-nav-link ${item.id === active ? "active" : ""}">
                        <i class="bi ${item.icon}"></i>
                        <span>${item.label}</span>
                        ${item.live ? '<span class="od-live-dot" title="Live"></span>' : ""}
                        ${item.badge ? '<span class="od-nav-badge" data-od-unread style="display:none">0</span>' : ""}
                    </a>
                </li>
            `).join("");

            sidebarSlot.className = "od-sidebar";
            sidebarSlot.innerHTML = `
                <a href="index.html" class="od-brand">
                    <img src="./assets/images/date-logo.png" alt="OurDate Logo">
                    <span>OurDate</span>
                </a>
                <ul class="od-nav-list">${linksHtml}</ul>
                <a href="profile.html" class="od-user-mini mt-3">
                    <img src="./assets/images/date-logo.png" data-od-user-avatar alt="Avatar">
                    <div class="overflow-hidden">
                        <div class="od-user-mini-name text-truncate" data-od-user-name>Raka Pratama</div>
                        <div class="od-user-mini-meta text-truncate" data-od-user-meta>OD-4921 · Manado</div>
                    </div>
                </a>
            `;
        }

        const mobileHeaderSlot = document.getElementById("odMobileHeader");
        if (mobileHeaderSlot) {
            mobileHeaderSlot.className = "od-mobile-header";
            mobileHeaderSlot.innerHTML = `
                <a href="index.html" class="d-flex align-items-center gap-2 text-decoration-none">
                    <img src="./assets/images/date-logo.png" alt="OurDate" style="width:32px;height:32px;border-radius:10px;object-fit:cover;">
                    <span class="fw-bold text-od-primary fs-5">OurDate</span>
                </a>
                <div class="d-flex align-items-center gap-2">
                    <button type="button" class="btn btn-sm od-badge-neutral border-0" id="odMobileThemeBtn" title="Ganti Tema">
                        <i class="bi bi-moon-stars-fill"></i>
                    </button>
                    <a href="settings.html" class="btn btn-sm od-badge-neutral border-0" title="Pengaturan">
                        <i class="bi bi-gear-fill"></i>
                    </a>
                </div>
            `;
            const mobileThemeBtn = document.getElementById("odMobileThemeBtn");
            if (mobileThemeBtn) {
                mobileThemeBtn.addEventListener("click", () => {
                    const next = OurDateStore.toggleTheme();
                    showToast(next === "dark" ? "Mode gelap diaktifkan" : "Mode terang diaktifkan");
                    const sw = document.getElementById("darkModeSwitch");
                    if (sw) sw.checked = next === "dark";
                });
            }
        }

        const bottomNavSlot = document.getElementById("odBottomNav");
        if (bottomNavSlot) {
            const mobileItems = [
                { id: "index",   href: "index.html",   icon: "bi-house-heart-fill",  label: "Beranda" },
                { id: "explore", href: "explore.html", icon: "bi-compass-fill",      label: "Explore" },
                { id: "matches", href: "matches.html", icon: "bi-heart-fill",        label: "Matches" },
                { id: "vc",      href: "vc.html",      icon: "bi-camera-video-fill", label: "VC", live: true },
                { id: "chat",    href: "chat.html",    icon: "bi-chat-dots-fill",    label: "Chat", badge: true },
                { id: "profile", href: "profile.html", icon: "bi-person-fill",       label: "Profil" }
            ];
            bottomNavSlot.className = "od-bottom-nav";
            bottomNavSlot.innerHTML = mobileItems.map((item) => `
                <a href="${item.href}" class="od-bottom-link ${item.id === active ? "active" : ""}">
                    <i class="bi ${item.icon}"></i>
                    <span>${item.label}</span>
                    ${item.live ? '<span class="od-bottom-live-dot"></span>' : ""}
                    ${item.badge ? '<span class="od-bottom-badge" data-od-unread style="display:none">0</span>' : ""}
                </a>
            `).join("");
        }

        // Bind clean logout handler on any link to login.html
        document.querySelectorAll('a[href="login.html"]').forEach((link) => {
            link.addEventListener("click", (e) => {
                e.preventDefault();
                OurDateStore.logout();
                window.location.href = "login.html";
            });
        });

        syncUserMini();
        updateNavBadges();
    }

    const EMPTY_USERS_MSG = "Belum ada pengguna lain yang terdaftar. Buka di perangkat/tab lain dan daftar akun baru untuk menguji.";
    let liveFirebaseUsers = [];
    let livePresenceMap = {};
    const ONLINE_WINDOW_MS = 3 * 60 * 1000;

    function isUserActuallyOnline(userId) {
        const key = OurDateStore.cleanUsernameKey(userId);
        const rec = livePresenceMap[key];
        if (!rec || rec.status !== "online") return false;
        return (Date.now() - Number(rec.lastSeen || 0)) < ONLINE_WINDOW_MS;
    }

    function formatLastSeen(userId) {
        const key = OurDateStore.cleanUsernameKey(userId);
        const rec = livePresenceMap[key];
        if (!rec || !rec.lastSeen) return "Offline";
        const mins = Math.floor((Date.now() - Number(rec.lastSeen)) / 60000);
        if (mins < 3) return "Online";
        if (mins < 60) return `Aktif ${mins} mnt lalu`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `Aktif ${hrs} jam lalu`;
        return "Offline";
    }

    function shuffleArray(arr) {
        const out = [...arr];
        for (let i = out.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
    }

    function normalizeRemoteUser(u) {
        const rawUser = OurDateStore.cleanUsername(u.username || u.id || u.ourDateId || "");
        const id = OurDateStore.cleanUsernameKey(rawUser || u.id || u.ourDateId || "");
        const online = isUserActuallyOnline(id);
        return {
            id,
            ourDateId: id,
            username: rawUser ? `@${rawUser}` : `@${id}`,
            name: u.name || id,
            gender: u.gender === "wanita" ? "wanita" : "pria",
            age: Number(u.age) || 23,
            city: u.city || "Indonesia",
            job: u.job || "Member OurDate",
            bio: u.bio || "Pengguna terdaftar OurDate.",
            interests: Array.isArray(u.interests) ? u.interests : [],
            photo: u.avatar || u.photo || "./assets/images/date-logo.png",
            lat: typeof u.lat === "number" ? u.lat : null,
            lng: typeof u.lng === "number" ? u.lng : null,
            locationSource: u.locationSource || null,
            status: online ? "online" : "offline",
            statusLabel: online ? "Online" : formatLastSeen(id),
            isRemote: true
        };
    }

    function refreshLiveStatuses() {
        liveFirebaseUsers = liveFirebaseUsers.map((u) => {
            const online = isUserActuallyOnline(u.id);
            return Object.assign({}, u, {
                status: online ? "online" : "offline",
                statusLabel: online ? "Online" : formatLastSeen(u.id)
            });
        });
    }

    function getOtherRealUsers() {
        const me = OurDateStore.getSession();
        return liveFirebaseUsers.filter((u) => u.id && u.id !== me.id);
    }

    function getAllKnownProfiles() {
        const state = OurDateStore.getState();
        const me = OurDateStore.getSession();
        const map = new Map();
        liveFirebaseUsers.forEach((u) => { if (u.id && u.id !== me.id) map.set(u.id, u); });
        Object.values(state.peerContacts || {}).forEach((c) => {
            if (c && c.id && c.id !== me.id && !map.has(c.id)) map.set(c.id, normalizeRemoteUser(c));
        });
        return Array.from(map.values());
    }

    function findProfileById(id) {
        if (!id) return null;
        const key = OurDateStore.cleanUsernameKey(id);
        return getAllKnownProfiles().find((p) =>
            OurDateStore.cleanUsernameKey(p.id) === key ||
            OurDateStore.cleanUsernameKey(p.ourDateId) === key
        ) || null;
    }

    function updateGeoBadge(el, coords) {
        if (!el || !coords) return;
        const isGps = coords.source === "gps";
        el.className = `od-geo-badge ${isGps ? "gps" : ""}`;
        el.innerHTML = `<i class="bi ${isGps ? "bi-geo-alt-fill" : "bi-pin-map"}"></i> Lokasi Terkini: ${escapeHtml(coords.label)}`;
    }

    function syncGenderPills(container, activeGender) {
        if (!container) return;
        container.querySelectorAll(".od-gender-pill").forEach((btn) => {
            btn.classList.toggle("active", btn.dataset.gender === activeGender);
        });
    }

    // --------------------------------------------------------
    // Page: Index
    // --------------------------------------------------------
    function initIndexPage() {
        const container = document.getElementById("testimonialsGrid");
        if (!container) return;

        container.innerHTML = (OurDateData.testimonials || []).map((t) => `
            <div class="col-md-4">
                <div class="od-card p-4 h-100">
                    <div class="d-flex align-items-center gap-3 mb-3">
                        <img src="${t.image}" alt="${escapeHtml(t.names)}" class="od-couple-avatar">
                        <div>
                            <h6 class="fw-bold mb-0">${escapeHtml(t.names)}</h6>
                            <small class="text-od-muted">${escapeHtml(t.status)}</small>
                        </div>
                    </div>
                    <p class="mb-0 text-od-muted">"${escapeHtml(t.quote)}"</p>
                </div>
            </div>
        `).join("");

        const { user, matches, likedIds, incomingRequests } = OurDateStore.getState();
        if (!user) return;
        const welcomeEl = document.getElementById("welcomeUserName");
        if (welcomeEl) welcomeEl.textContent = user.firstName;
        const idEl = document.getElementById("indexUserId");
        if (idEl) idEl.textContent = user.username;
        const statMatches = document.getElementById("statMatches");
        if (statMatches) statMatches.textContent = matches.length;
        const statLikes = document.getElementById("statLikes");
        if (statLikes) statLikes.textContent = likedIds.length;
        const statReq = document.getElementById("statRequests");
        if (statReq) statReq.textContent = incomingRequests.length;
    }

    // --------------------------------------------------------
    // Page: Explore (Target Gender + Current Location Distance)
    // --------------------------------------------------------
    function initExplorePage() {
        const grid = document.getElementById("exploreGrid");
        if (!grid) return;

        const searchInput = document.getElementById("filterSearch");
        const interestSelect = document.getElementById("filterInterest");
        const radiusInput = document.getElementById("filterRadius");
        const radiusLabel = document.getElementById("filterRadiusLabel");
        const maxAgeInput = document.getElementById("filterMaxAge");
        const maxAgeLabel = document.getElementById("filterMaxAgeLabel");
        const onlineOnlyCheck = document.getElementById("filterOnlineOnly");
        const resetBtn = document.getElementById("filterResetBtn");
        const countEl = document.getElementById("exploreCount");
        const geoBadge = document.getElementById("exploreGeoBadge");
        const detectBtn = document.getElementById("exploreDetectBtn");
        const genderPills = document.getElementById("exploreGenderPills");

        let userCoords = OurDateGeo.getCachedOrFallback();
        const initFilters = OurDateStore.getState().filters;
        let targetGender = initFilters.targetGender || "all";
        radiusInput.value = initFilters.maxDistanceKm || 50;

        updateGeoBadge(geoBadge, userCoords);
        syncGenderPills(genderPills, targetGender);

        OurDateData.allInterests.forEach((i) => {
            interestSelect.insertAdjacentHTML("beforeend", `<option value="${i}">${i}</option>`);
        });

        function openDetailModal(profile, distKm) {
            document.getElementById("detailPhoto").src = profile.photo;
            document.getElementById("detailName").textContent = `${profile.name}, ${profile.age}`;
            document.getElementById("detailMeta").textContent = `${profile.ourDateId} · ${profile.gender === "wanita" ? "Wanita" : "Pria"} · ${profile.job} · ${OurDateGeo.formatDistance(distKm)}`;
            document.getElementById("detailBio").textContent = profile.bio;
            document.getElementById("detailInterests").innerHTML = profile.interests
                .map((tag) => `<span class="od-badge-soft">${escapeHtml(tag)}</span>`).join("");
            document.getElementById("detailChatBtn").href = `chat.html?search=${encodeURIComponent(profile.ourDateId)}`;

            const likeBtn = document.getElementById("detailLikeBtn");
            const liked = OurDateStore.getState().likedIds.includes(profile.id);
            likeBtn.innerHTML = liked ? '<i class="bi bi-heart-fill me-1"></i> Disukai' : '<i class="bi bi-heart me-1"></i> Sukai';
            likeBtn.onclick = () => {
                const res = OurDateStore.toggleLike(profile.id);
                render();
                updateNavBadges();
                likeBtn.innerHTML = res.isLiked ? '<i class="bi bi-heart-fill me-1"></i> Disukai' : '<i class="bi bi-heart me-1"></i> Sukai';
                showToast(
                    res.isNewMatch ? `It's a Match dengan ${profile.name}!` :
                    res.isLiked ? `Kamu menyukai ${profile.name}` : `Like dibatalkan`,
                    res.isNewMatch ? "success" : "primary"
                );
            };
            bootstrap.Modal.getOrCreateInstance(document.getElementById("profileDetailModal")).show();
        }

        function resetFilters() {
            searchInput.value = "";
            interestSelect.value = "";
            radiusInput.value = 2000;
            maxAgeInput.value = 60;
            onlineOnlyCheck.checked = false;
            targetGender = "all";
            OurDateStore.setFilters({ targetGender: "all", maxDistanceKm: 2000 });
            syncGenderPills(genderPills, targetGender);
            render();
        }

        function render() {
            const q = (searchInput.value || "").trim().toLowerCase();
            const interest = interestSelect.value;
            const maxRadius = Number(radiusInput.value || 100);
            const maxAge = Number(maxAgeInput.value || 40);
            const onlineOnly = onlineOnlyCheck.checked;
            const state = OurDateStore.getState();

            OurDateStore.setFilters({ targetGender, maxDistanceKm: maxRadius });
            if (radiusLabel) radiusLabel.textContent = maxRadius;
            if (maxAgeLabel) maxAgeLabel.textContent = maxAge;

            const others = getOtherRealUsers();
            const enriched = others.map((p) => ({
                profile: p,
                distKm: OurDateGeo.getProfileDistance(p, userCoords)
            })).filter(({ profile: p, distKm }) => {
                if (targetGender !== "all" && p.gender !== targetGender) return false;
                if (q && !`${p.name} ${p.ourDateId} ${p.username} ${p.job} ${p.bio}`.toLowerCase().includes(q)) return false;
                if (interest && !p.interests.includes(interest)) return false;
                if (distKm !== null && distKm > maxRadius) return false;
                if (p.age > maxAge) return false;
                if (onlineOnly && p.status !== "online") return false;
                return true;
            }).sort((a, b) => {
                if (a.distKm === null && b.distKm === null) return 0;
                if (a.distKm === null) return 1;
                if (b.distKm === null) return -1;
                return a.distKm - b.distKm;
            });

            if (countEl) countEl.textContent = `${enriched.length} profil ditemukan`;

            if (others.length === 0) {
                grid.innerHTML = `
                    <div class="col-12">
                        <div class="od-card p-5 text-center">
                            <i class="bi bi-people fs-1 text-od-muted mb-2 d-block"></i>
                            <h5 class="fw-bold">Belum Ada Pengguna Lain</h5>
                            <p class="text-od-muted mb-0">${EMPTY_USERS_MSG}</p>
                        </div>
                    </div>
                `;
                return;
            }

            if (enriched.length === 0) {
                grid.innerHTML = `
                    <div class="col-12">
                        <div class="od-card p-5 text-center">
                            <i class="bi bi-funnel fs-1 text-od-muted mb-2 d-block"></i>
                            <h5 class="fw-bold">Tidak ada profil sesuai filter</h5>
                            <p class="text-od-muted mb-3">Coba reset filter ke Semua Gender &amp; radius 100 km.</p>
                            <button class="btn od-btn-primary btn-sm" id="emptyResetBtn">Reset Filter (Semua Gender &amp; 100 km)</button>
                        </div>
                    </div>
                `;
                document.getElementById("emptyResetBtn").onclick = resetFilters;
                return;
            }

            grid.innerHTML = enriched.map(({ profile: p, distKm }) => {
                const isLiked = state.likedIds.includes(p.id);
                return `
                    <div class="col-sm-6 col-xl-4">
                        <div class="od-explore-card">
                            <div class="od-explore-img-wrap" data-detail-id="${p.id}" data-dist="${distKm}">
                                <img src="${p.photo}" alt="${escapeHtml(p.name)}">
                                <span class="position-absolute top-0 start-0 m-3 badge od-pill bg-dark bg-opacity-75 d-inline-flex align-items-center gap-1">
                                    <span class="od-status-dot status-${p.status}"></span> ${p.statusLabel}
                                </span>
                                <span class="position-absolute top-0 end-0 m-3 badge od-pill bg-od-gradient">
                                    <i class="bi bi-geo-alt-fill me-1"></i>${OurDateGeo.formatDistance(distKm)}
                                </span>
                                <div class="od-explore-overlay">
                                    <h5 class="fw-bold mb-0">${escapeHtml(p.name)}, ${p.age}</h5>
                                    <small class="opacity-75">${p.ourDateId} · ${p.gender === "wanita" ? "Wanita" : "Pria"} · ${escapeHtml(p.job)}</small>
                                </div>
                            </div>
                            <div class="p-3 d-flex flex-column flex-grow-1">
                                <div class="d-flex flex-wrap gap-1 mb-3">
                                    ${p.interests.slice(0, 3).map((tag) => `<span class="od-badge-neutral">${escapeHtml(tag)}</span>`).join("")}
                                </div>
                                <div class="d-flex justify-content-between align-items-center mt-auto pt-2 border-top">
                                    <button type="button" class="od-circle-action od-circle-like ${isLiked ? "liked" : ""}" data-like-id="${p.id}" title="Sukai">
                                        <i class="bi ${isLiked ? "bi-heart-fill" : "bi-heart"}"></i>
                                    </button>
                                    <a href="chat.html?search=${encodeURIComponent(p.ourDateId)}" class="od-circle-action od-circle-chat text-decoration-none" title="Chat / Kirim Permintaan">
                                        <i class="bi bi-chat-dots-fill"></i>
                                    </a>
                                    <button type="button" class="od-circle-action od-circle-info" data-detail-id="${p.id}" data-dist="${distKm}" title="Detail Profil">
                                        <i class="bi bi-person-lines-fill"></i>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }).join("");

            grid.querySelectorAll("[data-like-id]").forEach((btn) => {
                btn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    const id = btn.dataset.likeId;
                    const profile = findProfileById(id);
                    const res = OurDateStore.toggleLike(id);
                    render();
                    updateNavBadges();
                    showToast(
                        res.isNewMatch ? `It's a Match dengan ${profile.name}!` :
                        res.isLiked ? `Kamu menyukai ${profile.name}` : `Like dibatalkan`,
                        res.isNewMatch ? "success" : "primary"
                    );
                });
            });

            grid.querySelectorAll("[data-detail-id]").forEach((el) => {
                el.addEventListener("click", () => {
                    const profile = findProfileById(el.dataset.detailId);
                    if (profile) openDetailModal(profile, Number(el.dataset.dist));
                });
            });
        }

        if (genderPills) {
            genderPills.querySelectorAll(".od-gender-pill").forEach((btn) => {
                btn.addEventListener("click", () => {
                    targetGender = btn.dataset.gender;
                    syncGenderPills(genderPills, targetGender);
                    render();
                });
            });
        }

        if (detectBtn) {
            detectBtn.addEventListener("click", async () => {
                detectBtn.disabled = true;
                userCoords = await OurDateGeo.detectLocation();
                updateGeoBadge(geoBadge, userCoords);
                render();
                detectBtn.disabled = false;
                showToast(userCoords.source === "gps" ? "Lokasi GPS diperbarui!" : "Izin GPS ditolak, memakai lokasi default Manado.");
            });
        }

        [searchInput, interestSelect, radiusInput, maxAgeInput, onlineOnlyCheck].forEach((el) => {
            el.addEventListener("input", render);
            el.addEventListener("change", render);
        });
        resetBtn.addEventListener("click", resetFilters);
        OurDateStore.subscribePresence((map) => {
            livePresenceMap = map || {};
            refreshLiveStatuses();
            render();
        });
        OurDateStore.subscribeUsers((list) => {
            liveFirebaseUsers = list.map(normalizeRemoteUser);
            render();
        });
        render();
    }

    // --------------------------------------------------------
    // Page: Matches (Target Gender + Current Location Distance)
    // --------------------------------------------------------
    function initMatchesPage() {
        const stackEl = document.getElementById("swipeStack");
        if (!stackEl) return;

        const actionsEl = document.getElementById("swipeActions");
        const countLiked = document.getElementById("matchStatLiked");
        const countMatches = document.getElementById("matchStatTotal");
        const countSuper = document.getElementById("matchStatSuper");
        const geoBadge = document.getElementById("matchGeoBadge");
        const detectBtn = document.getElementById("matchDetectBtn");
        const radiusSlider = document.getElementById("matchRadiusSlider");
        const radiusLabel = document.getElementById("matchRadiusLabel");
        const genderPills = document.getElementById("matchGenderPills");

        let userCoords = OurDateGeo.getCachedOrFallback();
        const initFilters = OurDateStore.getState().filters;
        let targetGender = initFilters.targetGender || "all";
        if (radiusSlider) radiusSlider.value = initFilters.maxDistanceKm || 100;
        let isAnimating = false;
        let shuffledOrder = [];

        updateGeoBadge(geoBadge, userCoords);
        syncGenderPills(genderPills, targetGender);

        function getQueue() {
            const state = OurDateStore.getState();
            const activePassed = OurDateStore.getActivePassedSet();
            const maxRadius = Number(radiusSlider ? radiusSlider.value : 100);
            OurDateStore.setFilters({ targetGender, maxDistanceKm: maxRadius });
            if (radiusLabel) radiusLabel.textContent = maxRadius;

            const eligible = getOtherRealUsers()
                .map((p) => ({ profile: p, distKm: OurDateGeo.getProfileDistance(p, userCoords) }))
                .filter(({ profile: p, distKm }) => {
                    if (targetGender !== "all" && p.gender !== targetGender) return false;
                    if (distKm !== null && distKm > maxRadius) return false;
                    return !activePassed.has(OurDateStore.cleanUsernameKey(p.id)) && !state.likedIds.includes(p.id);
                });

            // Keep shuffled random order without resetting already-swiped cards
            const eligibleIds = new Set(eligible.map((e) => e.profile.id));
            shuffledOrder = shuffledOrder.filter((id) => eligibleIds.has(id));
            const missing = shuffleArray(eligible.filter((e) => !shuffledOrder.includes(e.profile.id)).map((e) => e.profile.id));
            shuffledOrder = shuffledOrder.concat(missing);

            const byId = new Map(eligible.map((e) => [e.profile.id, e]));
            return shuffledOrder.map((id) => byId.get(id)).filter(Boolean);
        }

        function updateStats() {
            const state = OurDateStore.getState();
            if (countLiked) countLiked.textContent = state.likedIds.length;
            if (countMatches) countMatches.textContent = state.matches.length;
            if (countSuper) countSuper.textContent = state.superLikedIds.length;
        }

        function showMatchModal(profile) {
            const state = OurDateStore.getState();
            document.getElementById("matchMyAvatar").src = state.user.avatar || "./assets/images/date-logo.png";
            document.getElementById("matchTheirAvatar").src = profile.photo;
            document.getElementById("matchPartnerName").textContent = profile.name;
            document.getElementById("matchChatLink").href = `chat.html?user=${profile.id}`;
            bootstrap.Modal.getOrCreateInstance(document.getElementById("matchCelebrationModal")).show();
        }

        function renderCard() {
            updateStats();
            const queue = getQueue();

            if (getOtherRealUsers().length === 0) {
                actionsEl.classList.add("d-none");
                stackEl.innerHTML = `
                    <div class="od-card p-5 text-center">
                        <div class="od-feature-icon mx-auto"><i class="bi bi-people-fill"></i></div>
                        <h4 class="fw-bold">Belum Ada Pengguna Lain</h4>
                        <p class="text-od-muted mb-0">${EMPTY_USERS_MSG}</p>
                    </div>
                `;
                return;
            }

            if (queue.length === 0) {
                actionsEl.classList.add("d-none");
                stackEl.innerHTML = `
                    <div class="od-card p-5 text-center">
                        <div class="od-feature-icon mx-auto"><i class="bi bi-funnel-fill"></i></div>
                        <h4 class="fw-bold">Tidak ada kartu sesuai filter</h4>
                        <p class="text-od-muted mb-4">Ubah filter gender/jarak atau muat ulang kartu yang sudah dilihat.</p>
                        <div class="d-flex flex-wrap gap-2 justify-content-center">
                            <button type="button" class="btn od-btn-primary" id="resetFilterStackBtn">Reset Filter (Semua Gender &amp; 100 km)</button>
                            <button type="button" class="btn od-btn-outline" id="reloadStackBtn">Muat Ulang Kartu</button>
                        </div>
                    </div>
                `;
                document.getElementById("resetFilterStackBtn").onclick = () => {
                    targetGender = "all";
                    if (radiusSlider) radiusSlider.value = 2000;
                    syncGenderPills(genderPills, targetGender);
                    OurDateStore.setFilters({ targetGender: "all", maxDistanceKm: 2000 });
                    shuffledOrder = [];
                    actionsEl.classList.remove("d-none");
                    renderCard();
                };
                document.getElementById("reloadStackBtn").onclick = () => {
                    // Only re-shuffle eligible cards; 24h passed/liked history is preserved
                    OurDateStore.resetPassed();
                    shuffledOrder = shuffleArray(shuffledOrder);
                    actionsEl.classList.remove("d-none");
                    renderCard();
                    showToast("Urutan kartu diacak ulang (riwayat swipe 24 jam tetap terjaga).");
                };
                return;
            }

            actionsEl.classList.remove("d-none");
            const { profile: p, distKm } = queue[0];
            stackEl.innerHTML = `
                <div class="od-swipe-card" id="activeSwipeCard">
                    <img src="${p.photo}" alt="${escapeHtml(p.name)}">
                    <span class="position-absolute top-0 start-0 m-3 badge od-pill bg-dark bg-opacity-75 d-inline-flex align-items-center gap-1">
                        <span class="od-status-dot status-${p.status}"></span> ${p.statusLabel}
                    </span>
                    <span class="position-absolute top-0 end-0 m-3 badge od-pill bg-od-gradient">
                        <i class="bi bi-geo-alt-fill me-1"></i>${OurDateGeo.formatDistance(distKm)}
                    </span>
                    <div class="od-swipe-info">
                        <h3 class="fw-bold mb-1">${escapeHtml(p.name)}, ${p.age}</h3>
                        <div class="small opacity-75 mb-2">
                            ${p.ourDateId} · ${p.gender === "wanita" ? "Wanita" : "Pria"} · ${escapeHtml(p.job)}
                        </div>
                        <p class="small mb-2 opacity-90">${escapeHtml(p.bio)}</p>
                        <div class="d-flex flex-wrap gap-1">
                            ${p.interests.map((tag) => `<span class="badge rounded-pill bg-white bg-opacity-25 fw-medium">${escapeHtml(tag)}</span>`).join("")}
                        </div>
                    </div>
                </div>
            `;
        }

        function triggerSwipe(action) {
            if (isAnimating) return;
            const queue = getQueue();
            if (queue.length === 0) return;

            const { profile } = queue[0];
            const card = document.getElementById("activeSwipeCard");
            isAnimating = true;

            if (action === "pass") {
                card.classList.add("swipe-left");
                OurDateStore.passProfile(profile.id);
                setTimeout(() => { isAnimating = false; renderCard(); }, 340);
            } else if (action === "like") {
                card.classList.add("swipe-right");
                const res = OurDateStore.toggleLike(profile.id);
                setTimeout(() => {
                    isAnimating = false;
                    updateNavBadges();
                    renderCard();
                    if (res.isNewMatch) showMatchModal(profile);
                    else showToast(`Kamu menyukai ${profile.name}`);
                }, 340);
            } else if (action === "super") {
                card.classList.add("swipe-up");
                OurDateStore.superLike(profile.id);
                setTimeout(() => {
                    isAnimating = false;
                    updateNavBadges();
                    renderCard();
                    showToast("Super Like terkirim!", "success");
                    showMatchModal(profile);
                }, 340);
            }
        }

        if (genderPills) {
            genderPills.querySelectorAll(".od-gender-pill").forEach((btn) => {
                btn.addEventListener("click", () => {
                    targetGender = btn.dataset.gender;
                    syncGenderPills(genderPills, targetGender);
                    renderCard();
                });
            });
        }
        if (detectBtn) {
            detectBtn.addEventListener("click", async () => {
                detectBtn.disabled = true;
                userCoords = await OurDateGeo.detectLocation();
                updateGeoBadge(geoBadge, userCoords);
                renderCard();
                detectBtn.disabled = false;
                showToast(userCoords.source === "gps" ? "Lokasi GPS aktif!" : "Memakai lokasi default Manado.");
            });
        }
        if (radiusSlider) radiusSlider.addEventListener("input", renderCard);

        document.getElementById("btnPass").addEventListener("click", () => triggerSwipe("pass"));
        document.getElementById("btnSuper").addEventListener("click", () => triggerSwipe("super"));
        document.getElementById("btnLike").addEventListener("click", () => triggerSwipe("like"));
        OurDateStore.subscribePresence((map) => {
            livePresenceMap = map || {};
            refreshLiveStatuses();
            renderCard();
        });
        OurDateStore.subscribeUsers((list) => {
            liveFirebaseUsers = list.map(normalizeRemoteUser);
            renderCard();
        });
        renderCard();
    }

    // --------------------------------------------------------
    // Page: Chat + Search/Confirm + PeerJS + In-Chat Call & VC
    // --------------------------------------------------------
    function initChatPage() {
        const listEl = document.getElementById("chatMatchList");
        if (!listEl) return;

        const msgBox = document.getElementById("chatMessages");
        const chatForm = document.getElementById("chatForm");
        const chatInput = document.getElementById("chatInput");
        const emojiToggle = document.getElementById("emojiToggleBtn");
        const emojiPicker = document.getElementById("emojiPicker");
        const activeAvatar = document.getElementById("chatActiveAvatar");
        const activeName = document.getElementById("chatActiveName");
        const activeStatus = document.getElementById("chatActiveStatus");
        const activeDot = document.getElementById("chatActiveDot");

        const myIdDisplay = document.getElementById("chatMyOurDateId");
        const copyMyIdBtn = document.getElementById("chatCopyIdBtn");
        const searchInput = document.getElementById("chatSearchInput");
        const searchResults = document.getElementById("chatSearchResults");
        const requestsList = document.getElementById("chatRequestsList");
        const reqBadge = document.getElementById("incomingReqBadge");

        const peerStatus = document.getElementById("peerStatusBadge");

        // In-Chat Call & VC elements
        const voiceCallBtn = document.getElementById("chatVoiceCallBtn");
        const videoCallBtn = document.getElementById("chatVideoCallBtn");
        const backBtn = document.getElementById("chatBackBtn");
        const replyBar = document.getElementById("chatReplyBar");
        const replyAuthorEl = document.getElementById("chatReplyAuthor");
        const replyTextEl = document.getElementById("chatReplyText");
        const cancelReplyBtn = document.getElementById("chatCancelReplyBtn");
        let activeReplyTo = null;

        function setReplyTarget(msg, profile) {
            if (!msg || !msg.text) return;
            const author = msg.sender === "me" ? "Kamu" : ((profile && profile.name) || "Partner");
            activeReplyTo = { senderName: author, text: String(msg.text).slice(0, 120) };
            if (replyAuthorEl) replyAuthorEl.textContent = author;
            if (replyTextEl) replyTextEl.textContent = activeReplyTo.text;
            if (replyBar) replyBar.classList.remove("d-none");
            if (chatInput) chatInput.focus();
        }

        function clearReplyTarget() {
            activeReplyTo = null;
            if (replyBar) replyBar.classList.add("d-none");
        }

        if (cancelReplyBtn) cancelReplyBtn.addEventListener("click", clearReplyTarget);

        function openMessageMenu(msg, idx, profile) {
            const old = document.getElementById("odMsgMenuBackdrop");
            if (old) old.remove();

            const isMe = msg.sender === "me";
            const backdrop = document.createElement("div");
            backdrop.id = "odMsgMenuBackdrop";
            backdrop.className = "od-msg-menu-backdrop";
            backdrop.innerHTML = `
                <div class="od-msg-menu" role="menu">
                    <button type="button" data-act="reply"><i class="bi bi-reply-fill"></i> Balas</button>
                    <button type="button" data-act="copy"><i class="bi bi-clipboard"></i> Salin</button>
                    ${isMe ? '<button type="button" data-act="edit"><i class="bi bi-pencil-fill"></i> Edit</button>' : ""}
                    <button type="button" class="danger" data-act="delete"><i class="bi bi-trash3-fill"></i> Hapus</button>
                </div>
            `;
            document.body.appendChild(backdrop);

            const close = () => backdrop.remove();
            backdrop.addEventListener("click", (e) => { if (e.target === backdrop) close(); });

            backdrop.querySelectorAll("[data-act]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const act = btn.dataset.act;
                    close();
                    if (act === "reply") {
                        setReplyTarget(msg, profile);
                    } else if (act === "copy") {
                        copyText(msg.text, "Pesan disalin!");
                    } else if (act === "edit") {
                        const updated = prompt("Edit pesan:", msg.text);
                        if (updated === null) return;
                        const clean = updated.trim();
                        if (!clean) return;
                        const st = OurDateStore.getState();
                        const arr = st.chats[activeId] || [];
                        if (arr[idx]) {
                            arr[idx].text = clean;
                            arr[idx].edited = true;
                        }
                        OurDateStore.saveState(st);
                        if (isFirebaseOnline && profile && profile.ourDateId && msg.fbKey) {
                            OurDateStore.editFirebaseMessage(OurDateStore.getPairId(user.id, profile.ourDateId), msg.fbKey, clean);
                        }
                        renderMessages(true);
                        renderList();
                        showToast("Pesan diperbarui.");
                    } else if (act === "delete") {
                        if (!confirm("Hapus pesan ini?")) return;
                        const st = OurDateStore.getState();
                        const arr = st.chats[activeId] || [];
                        arr.splice(idx, 1);
                        st.chats[activeId] = arr;
                        OurDateStore.saveState(st);
                        if (isFirebaseOnline && profile && profile.ourDateId && msg.fbKey) {
                            OurDateStore.deleteFirebaseMessages(OurDateStore.getPairId(user.id, profile.ourDateId), [msg.fbKey]);
                        }
                        renderMessages(true);
                        renderList();
                        showToast("Pesan dihapus.");
                    }
                });
            });
        }

        function exitSelectMode() {
            const old = document.getElementById("odMsgMenuBackdrop");
            if (old) old.remove();
        }

        function syncChatViewportHeight() {
            const vv = window.visualViewport;
            const h = vv ? vv.height : window.innerHeight;
            const top = vv ? vv.offsetTop : 0;
            document.documentElement.style.setProperty("--od-chat-vh", `${Math.round(h)}px`);
            document.documentElement.style.setProperty("--od-chat-top", `${Math.round(top)}px`);
            if (msgBox && document.body.classList.contains("chat-room-open")) {
                msgBox.scrollTop = msgBox.scrollHeight;
            }
        }

        syncChatViewportHeight();
        if (window.visualViewport) {
            window.visualViewport.addEventListener("resize", syncChatViewportHeight);
            window.visualViewport.addEventListener("scroll", syncChatViewportHeight);
        }
        window.addEventListener("resize", syncChatViewportHeight);
        if (chatInput) {
            chatInput.addEventListener("focus", () => setTimeout(syncChatViewportHeight, 120));
        }

        function openMobileChatRoom() {
            if (window.innerWidth < 992) {
                document.body.classList.add("chat-room-open");
                syncChatViewportHeight();
            }
        }

        if (backBtn) {
            backBtn.addEventListener("click", () => {
                exitSelectMode();
                clearReplyTarget();
                document.body.classList.remove("chat-room-open");
            });
        }
        const callModalEl = document.getElementById("inChatCallModal");
        const callTitle = document.getElementById("callModalTitle");
        const callStatus = document.getElementById("callStatusText");
        const callTimerEl = document.getElementById("callTimer");
        const callAudioView = document.getElementById("callAudioView");
        const callPartnerAvatar = document.getElementById("callPartnerAvatar");
        const callPartnerName = document.getElementById("callPartnerName");
        const callMediaStatus = document.getElementById("callMediaStatus");
        const callRemoteVideo = document.getElementById("callRemoteVideo");
        const callRemoteAudio = document.getElementById("callRemoteAudio");
        const callLocalVideo = document.getElementById("callLocalVideo");
        const callMicToggle = document.getElementById("callMicToggle");
        const callCamToggle = document.getElementById("callCamToggle");
        const callSwitchCamBtn = document.getElementById("callSwitchCamBtn");
        const callHangupBtn = document.getElementById("callHangupBtn");
        let callFacingMode = "user";

        const params = new URLSearchParams(window.location.search);
        const requestedUser = params.get("user");
        const requestedSearch = params.get("search");
        const autoAnswerFrom = params.get("answer");
        const autoAnswerMode = params.get("mode") || "audio";
        let activeId = null;
        let peer = null;
        const peerConns = {};
        let remoteUsers = [];
        let unsubRequests = null;
        let unsubMessages = null;
        const isFirebaseOnline = !!(window.OurDateStore && OurDateStore.getDb());

        // Subscribe to real Firebase /users and /presence in real time
        if (isFirebaseOnline) {
            OurDateStore.subscribePresence((map) => {
                livePresenceMap = map || {};
                refreshLiveStatuses();
                renderList();
                const prof = findProfileById(activeId);
                if (prof && activeStatus && activeDot) {
                    activeStatus.textContent = prof.statusLabel || "Offline";
                    activeDot.className = `od-status-dot status-${prof.status || "offline"}`;
                }
            });
            OurDateStore.subscribeUsers((list) => {
                liveFirebaseUsers = list.map(normalizeRemoteUser);
                remoteUsers = getOtherRealUsers();
                remoteUsers.forEach((ru) => OurDateStore.registerPeerContact(ru));
                if (searchInput && searchInput.value.trim()) renderSearch();
                renderList();
            });
        }

        // Active call state
        let callStream = null;
        let activeMediaCall = null;
        let lastCalleeKey = null;
        let callTimerId = null;
        let callSeconds = 0;
        let callMicOn = true;
        let callCamOn = true;

        const { user } = OurDateStore.getState();
        if (myIdDisplay && user) myIdDisplay.textContent = user.username;
        if (copyMyIdBtn && user) copyMyIdBtn.addEventListener("click", () => copyText(user.username, `Username ${user.username} disalin!`));

        function formatDuration(sec) {
            const m = String(Math.floor(sec / 60)).padStart(2, "0");
            const s = String(sec % 60).padStart(2, "0");
            return `${m}:${s}`;
        }

        function endInChatCall() {
            if (callTimerId) {
                clearInterval(callTimerId);
                callTimerId = null;
            }
            if (callStream) {
                callStream.getTracks().forEach((t) => t.stop());
                callStream = null;
            }
            if (activeMediaCall) {
                if (typeof activeMediaCall.close === "function") activeMediaCall.close(true);
                activeMediaCall = null;
            }
            const db = OurDateStore.getDb();
            if (db && user) {
                db.ref(`call_invites/${OurDateStore.cleanUsernameKey(user.id)}`).remove().catch(() => {});
                if (lastCalleeKey) {
                    db.ref(`call_invites/${lastCalleeKey}`).remove().catch(() => {});
                    lastCalleeKey = null;
                }
            }
            if (callLocalVideo) { callLocalVideo.srcObject = null; callLocalVideo.classList.add("d-none"); }
            if (callRemoteVideo) { callRemoteVideo.srcObject = null; callRemoteVideo.classList.add("d-none"); }
            if (callRemoteAudio) callRemoteAudio.srcObject = null;
            callSeconds = 0;
            if (callTimerEl) callTimerEl.textContent = "00:00";

            const modal = bootstrap.Modal.getInstance(callModalEl);
            if (modal) modal.hide();
        }

        async function startInChatCall(mode, incomingInvite) {
            const profile = incomingInvite
                ? (findProfileById(incomingInvite.fromId) || { id: incomingInvite.fromId, ourDateId: incomingInvite.fromId, name: incomingInvite.fromName || incomingInvite.fromId, photo: "./assets/images/date-logo.png" })
                : findProfileById(activeId);

            if (!profile) {
                showToast("Pilih teman chat terlebih dahulu.", "warning");
                return;
            }

            const isVideo = mode === "video";
            const isCaller = !incomingInvite;
            callMicOn = true;
            callCamOn = true;
            callMicToggle.classList.remove("muted");
            callMicToggle.innerHTML = '<i class="bi bi-mic-fill"></i>';
            callCamToggle.classList.toggle("d-none", !isVideo);
            callCamToggle.classList.remove("muted");
            callCamToggle.innerHTML = '<i class="bi bi-camera-video-fill"></i>';
            if (callSwitchCamBtn) callSwitchCamBtn.classList.toggle("d-none", !isVideo);
            callFacingMode = "user";

            callTitle.textContent = isVideo ? "Video Call (VC)" : "Voice Call";
            callStatus.textContent = incomingInvite ? "Menerima panggilan..." : "Mengakses perangkat media...";
            callPartnerAvatar.src = profile.photo || "./assets/images/date-logo.png";
            callPartnerName.textContent = profile.name;
            callAudioView.classList.remove("d-none");
            callRemoteVideo.classList.add("d-none");
            callLocalVideo.classList.add("d-none");
            callMediaStatus.textContent = isVideo ? "Meminta izin kamera & mikrofon..." : "Meminta izin mikrofon...";

            bootstrap.Modal.getOrCreateInstance(callModalEl).show();

            try {
                if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
                    callStream = await navigator.mediaDevices.getUserMedia({
                        audio: { echoCancellation: true, noiseSuppression: true },
                        video: isVideo ? { facingMode: callFacingMode } : false
                    });
                    if (isVideo) {
                        callLocalVideo.srcObject = callStream;
                        callLocalVideo.muted = true;
                        callLocalVideo.setAttribute("playsinline", "true");
                        if (window.OurDateVC && OurDateVC.setVideoMirror) {
                            OurDateVC.setVideoMirror(callLocalVideo, callFacingMode === "user");
                        }
                        callLocalVideo.play().catch(() => {});
                        callLocalVideo.classList.remove("d-none");
                    }
                    callMediaStatus.textContent = isVideo ? "Kamera & mikrofon aktif" : "Mikrofon aktif";
                    callStatus.textContent = isCaller ? "Menghubungi partner..." : "Menyambungkan media...";
                } else {
                    callMediaStatus.textContent = "Browser tidak mendukung getUserMedia.";
                    callStatus.textContent = "Media tidak tersedia";
                }
            } catch (err) {
                callMediaStatus.textContent = window.OurDateVC ? OurDateVC.describeMediaError(err) : "Izin perangkat ditolak.";
                callStatus.textContent = "Menunggu izin media";
            }

            function attachChatRemoteStream(remoteStream) {
                if (isVideo) {
                    callRemoteVideo.srcObject = remoteStream;
                    callRemoteVideo.muted = false;
                    callRemoteVideo.volume = 1;
                    callRemoteVideo.setAttribute("playsinline", "true");
                    if (window.OurDateVC && OurDateVC.setVideoMirror) {
                        OurDateVC.setVideoMirror(callRemoteVideo, false);
                    }
                    callRemoteVideo.classList.remove("d-none");
                    callAudioView.classList.add("d-none");
                    callRemoteVideo.play().catch(() => {});
                } else {
                    callRemoteAudio.srcObject = remoteStream;
                    callRemoteAudio.muted = false;
                    callRemoteAudio.volume = 1;
                    callRemoteAudio.play().catch(() => {});
                }
                callStatus.textContent = "Terhubung Live (Audio & Video)";
            }

            // Ensure any previous timer is cleared
            if (callTimerId) {
                clearInterval(callTimerId);
                callTimerId = null;
            }
            callSeconds = 0;
            if (callTimerEl) callTimerEl.textContent = "00:00";

            function startCallTimer() {
                if (callTimerId) return;
                callTimerId = setInterval(() => {
                    callSeconds += 1;
                    if (callTimerEl) callTimerEl.textContent = formatDuration(callSeconds);
                }, 1000);
            }

            const db = OurDateStore.getDb();
            if (db && window.OurDateVC && OurDateVC.createFirebaseCall && profile.ourDateId) {
                const myKey = OurDateStore.cleanUsernameKey(user.id);
                const targetKey = OurDateStore.cleanUsernameKey(profile.ourDateId);
                const pairId = OurDateStore.getPairId(myKey, targetKey);
                const signalPath = `calls/${pairId}`;

                if (isCaller) {
                    lastCalleeKey = targetKey;
                    // Send pop-up invite IMMEDIATELY (non-blocking, lightweight payload)
                    db.ref(`call_invites/${targetKey}`).set({
                        fromId: myKey,
                        fromName: user.name,
                        fromUsername: user.username,
                        mode,
                        pairId,
                        ts: Date.now()
                    }).catch(() => {});
                    callStatus.textContent = `Memanggil ${profile.name}...`;
                } else {
                    lastCalleeKey = null;
                    db.ref(`call_invites/${myKey}`).remove().catch(() => {});
                    callStatus.textContent = "Menjawab panggilan...";
                }

                if (!isCaller) {
                    startCallTimer();
                }

                try {
                    activeMediaCall = OurDateVC.createFirebaseCall({
                        db,
                        signalPath,
                        localStream: callStream,
                        isCaller,
                        onRemoteStream: (remoteStream) => {
                            attachChatRemoteStream(remoteStream);
                            startCallTimer();
                        },
                        onState: (txt) => {
                            callStatus.textContent = txt;
                            if (txt.includes("Terhubung Live")) startCallTimer();
                        }
                    });
                } catch (rtcErr) {
                    callStatus.textContent = `RTC Err: ${rtcErr && rtcErr.message ? rtcErr.message : rtcErr}`;
                }
            }
        }

        if (voiceCallBtn) voiceCallBtn.addEventListener("click", () => startInChatCall("audio"));
        if (videoCallBtn) videoCallBtn.addEventListener("click", () => startInChatCall("video"));
        if (callHangupBtn) callHangupBtn.addEventListener("click", endInChatCall);
        if (callModalEl) callModalEl.addEventListener("hidden.bs.modal", () => {
            if (callStream || callTimerId || activeMediaCall) endInChatCall();
        });
        if (callMicToggle) {
            callMicToggle.addEventListener("click", () => {
                callMicOn = !callMicOn;
                if (callStream) callStream.getAudioTracks().forEach((t) => { t.enabled = callMicOn; });
                callMicToggle.classList.toggle("muted", !callMicOn);
                callMicToggle.innerHTML = `<i class="bi bi-mic${callMicOn ? "-fill" : "-mute-fill"}"></i>`;
            });
        }
        if (callCamToggle) {
            callCamToggle.addEventListener("click", () => {
                callCamOn = !callCamOn;
                if (callStream) callStream.getVideoTracks().forEach((t) => { t.enabled = callCamOn; });
                callLocalVideo.classList.toggle("d-none", !callCamOn);
                callCamToggle.classList.toggle("muted", !callCamOn);
                callCamToggle.innerHTML = `<i class="bi bi-camera-video${callCamOn ? "-fill" : "-off-fill"}"></i>`;
            });
        }
        if (callSwitchCamBtn) {
            callSwitchCamBtn.addEventListener("click", async () => {
                if (!callStream || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
                callFacingMode = callFacingMode === "user" ? "environment" : "user";
                try {
                    const newCamStream = await navigator.mediaDevices.getUserMedia({
                        video: { facingMode: callFacingMode },
                        audio: false
                    });
                    const newTrack = newCamStream.getVideoTracks()[0];
                    if (!newTrack) return;
                    const oldTrack = callStream.getVideoTracks()[0];
                    if (oldTrack) {
                        callStream.removeTrack(oldTrack);
                        oldTrack.stop();
                    }
                    newTrack.enabled = callCamOn;
                    callStream.addTrack(newTrack);
                    callLocalVideo.srcObject = callStream;
                    if (window.OurDateVC && OurDateVC.setVideoMirror) {
                        OurDateVC.setVideoMirror(callLocalVideo, callFacingMode === "user");
                    }
                    callLocalVideo.play().catch(() => {});
                    if (activeMediaCall && activeMediaCall.pc) {
                        const sender = activeMediaCall.pc.getSenders().find((s) => s.track && s.track.kind === "video");
                        if (sender) sender.replaceTrack(newTrack).catch(() => {});
                    }
                } catch (err) {
                    showToast("Tidak bisa mengganti kamera di perangkat ini.", "warning");
                }
            });
        }
        if (callLocalVideo && window.OurDateVC && OurDateVC.makeDraggablePip) {
            OurDateVC.makeDraggablePip(callLocalVideo, {
                isEnabled: () => window.innerWidth < 768 && !callLocalVideo.classList.contains("d-none"),
                onTap: () => callLocalVideo.classList.toggle("pip-mini"),
                topInset: 72,
                bottomInset: 108
            });
        } else if (callLocalVideo) {
            callLocalVideo.addEventListener("click", () => {
                if (window.innerWidth < 768) callLocalVideo.classList.toggle("pip-mini");
            });
        }

        function getMatchProfiles() {
            const state = OurDateStore.getState();
            return state.matches.map((id) => findProfileById(id)).filter(Boolean);
        }

        function renderRequests() {
            const { incomingRequests } = OurDateStore.getState();
            if (reqBadge) {
                reqBadge.textContent = incomingRequests.length;
                reqBadge.style.display = incomingRequests.length > 0 ? "inline-flex" : "none";
            }
            if (!requestsList) return;

            if (incomingRequests.length === 0) {
                requestsList.innerHTML = `<div class="text-center text-od-muted small py-4">Tidak ada permintaan chat masuk saat ini.</div>`;
                return;
            }

            requestsList.innerHTML = incomingRequests.map((r) => `
                <div class="p-3 rounded-3 border mb-2 bg-od-surface">
                    <div class="d-flex align-items-center gap-2 mb-2">
                        <img src="${r.photo || "./assets/images/date-logo.png"}" alt="${escapeHtml(r.name)}" class="rounded-circle object-fit-cover" style="width:40px;height:40px;">
                        <div class="overflow-hidden">
                            <div class="fw-bold text-truncate">${escapeHtml(r.name)}</div>
                            <div class="small text-od-muted">${escapeHtml(r.ourDateId)} · ${escapeHtml(r.time || "Baru saja")}</div>
                        </div>
                    </div>
                    <p class="small text-od-muted mb-2">${escapeHtml(r.message || "Ingin terhubung dengan kamu di OurDate.")}</p>
                    <div class="d-flex gap-2">
                        <button type="button" class="btn btn-sm od-btn-primary flex-grow-1" data-accept-id="${r.id}">Terima</button>
                        <button type="button" class="btn btn-sm btn-outline-secondary od-pill" data-reject-id="${r.id}">Tolak</button>
                    </div>
                </div>
            `).join("");

            requestsList.querySelectorAll("[data-accept-id]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const id = btn.dataset.acceptId;
                    OurDateStore.acceptIncomingRequest(id);
                    OurDateStore.removeFirebaseRequest(user.id, id);
                    if (peerConns[id] && peerConns[id].open) peerConns[id].send({ type: "request_accepted", fromId: user.ourDateId });
                    activeId = id;
                    updateNavBadges();
                    renderRequests();
                    renderList();
                    renderMessages();
                    renderSearch();
                    showToast("Permintaan diterima! Obrolan terbuka.", "success");
                });
            });

            requestsList.querySelectorAll("[data-reject-id]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    OurDateStore.rejectIncomingRequest(btn.dataset.rejectId);
                    OurDateStore.removeFirebaseRequest(user.id, btn.dataset.rejectId);
                    updateNavBadges();
                    renderRequests();
                    renderSearch();
                    showToast("Permintaan ditolak.");
                });
            });
        }

        function matchesQuery(p, rawQuery) {
            const q = rawQuery.trim().toLowerCase();
            const qNoPrefix = q.replace(/^od-?/, "").replace(/^@/, "");
            const idLower = (p.ourDateId || "").toLowerCase();
            const idNum = idLower.replace(/^od-?/, "");
            const nameLower = (p.name || "").toLowerCase();
            const userLower = (p.username || "").toLowerCase();
            return (
                nameLower.includes(q) ||
                userLower.includes(q) ||
                idLower.includes(q) ||
                (qNoPrefix && (idNum.includes(qNoPrefix) || userLower.includes(qNoPrefix) || nameLower.includes(qNoPrefix)))
            );
        }

        function renderSearch() {
            if (!searchInput || !searchResults) return;
            const q = searchInput.value.trim();
            if (!q) { searchResults.innerHTML = ""; return; }

            const matches = getOtherRealUsers().filter((p) => matchesQuery(p, q));

            if (matches.length === 0) {
                const msg = getOtherRealUsers().length === 0
                    ? EMPTY_USERS_MSG
                    : `Tidak ditemukan pengguna dengan ID/nama "${escapeHtml(searchInput.value)}".`;
                searchResults.innerHTML = `<div class="small text-od-muted px-2 py-2">${msg}</div>`;
                return;
            }

            searchResults.innerHTML = matches.map((p) => {
                const status = OurDateStore.getRelationshipStatus(p.id);
                let actionHtml = "";
                if (status === "friend") {
                    actionHtml = `<button type="button" class="btn btn-sm od-btn-outline" data-open-chat="${p.id}">Buka Chat</button>`;
                } else if (status === "pending_out") {
                    actionHtml = `<span class="od-badge-neutral">Menunggu Konfirmasi</span><button type="button" class="btn btn-sm btn-success od-pill" data-sim-accept="${p.id}">Simulasikan Terima</button>`;
                } else if (status === "pending_in") {
                    actionHtml = `<button type="button" class="btn btn-sm od-btn-primary" data-quick-accept="${p.id}">Terima Permintaan</button>`;
                } else {
                    actionHtml = `<button type="button" class="btn btn-sm od-btn-primary" data-send-req="${p.id}">+ Kirim Permintaan Chat</button>`;
                }

                return `
                    <div class="p-2 px-3 rounded-3 border mb-2 d-flex flex-wrap align-items-center justify-content-between gap-2 bg-od-surface">
                        <div class="d-flex align-items-center gap-2">
                            <img src="${p.photo}" alt="${escapeHtml(p.name)}" class="rounded-circle object-fit-cover" style="width:38px;height:38px;">
                            <div>
                                <div class="fw-bold small">${escapeHtml(p.name)}</div>
                                <div class="text-od-muted" style="font-size:0.75rem;">${p.ourDateId} · ${p.username}</div>
                            </div>
                        </div>
                        <div class="d-flex flex-wrap align-items-center gap-1">${actionHtml}</div>
                    </div>
                `;
            }).join("");

            searchResults.querySelectorAll("[data-send-req]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const tid = btn.dataset.sendReq;
                    const targetProfile = findProfileById(tid);
                    OurDateStore.sendChatRequest(tid);
                    if (targetProfile && targetProfile.ourDateId) {
                        OurDateStore.sendFirebaseRequest(targetProfile.ourDateId, user);
                    }
                    renderSearch();
                    showToast("Permintaan chat terkirim! Menunggu konfirmasi.", "success");
                });
            });
            searchResults.querySelectorAll("[data-sim-accept]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const id = btn.dataset.simAccept;
                    OurDateStore.simulateAcceptOutgoing(id);
                    activeId = id;
                    updateNavBadges();
                    renderSearch();
                    renderList();
                    renderMessages();
                    showToast("Permintaan diterima! Kamu sekarang bisa chat.", "success");
                });
            });
            searchResults.querySelectorAll("[data-quick-accept]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const id = btn.dataset.quickAccept;
                    OurDateStore.acceptIncomingRequest(id);
                    activeId = id;
                    updateNavBadges();
                    renderRequests();
                    renderSearch();
                    renderList();
                    renderMessages();
                    showToast("Permintaan diterima!", "success");
                });
            });
            searchResults.querySelectorAll("[data-open-chat]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    activeId = btn.dataset.openChat;
                    OurDateStore.markChatRead(activeId);
                    updateNavBadges();
                    renderList();
                    renderMessages();
                    searchInput.value = "";
                    searchResults.innerHTML = "";
                });
            });
        }

        function renderList() {
            const state = OurDateStore.getState();
            const matches = getMatchProfiles();
            if (!activeId && matches.length > 0) {
                activeId = (requestedUser && matches.some((p) => p.id === requestedUser)) ? requestedUser : matches[0].id;
            }
            if (matches.length === 0) {
                listEl.innerHTML = `<div class="text-center text-od-muted small py-4">Belum ada teman. Cari OurDate ID atau swipe di Matches!</div>`;
                return;
            }
            listEl.innerHTML = matches.map((p) => {
                const thread = state.chats[p.id] || [];
                const last = thread[thread.length - 1];
                const unread = Number(state.unreadCounts[p.id] || 0);
                return `
                    <button type="button" class="od-chat-user-item ${p.id === activeId ? "active" : ""}" data-chat-id="${p.id}">
                        <div class="position-relative flex-shrink-0">
                            <img src="${p.photo || "./assets/images/date-logo.png"}" alt="${escapeHtml(p.name)}" class="rounded-circle object-fit-cover" style="width:44px;height:44px;">
                            <span class="od-status-dot status-${p.status || "online"} position-absolute bottom-0 end-0 border border-2 border-white"></span>
                        </div>
                        <div class="flex-grow-1 overflow-hidden">
                            <div class="d-flex justify-content-between align-items-center">
                                <span class="fw-bold text-truncate">${escapeHtml(p.name)}</span>
                                ${unread > 0 ? `<span class="badge rounded-pill bg-danger">${unread}</span>` : ""}
                            </div>
                            <div class="small text-od-muted text-truncate">${last ? escapeHtml(last.text) : "Mulai obrolan sekarang"}</div>
                        </div>
                    </button>
                `;
            }).join("");

            listEl.querySelectorAll("[data-chat-id]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    activeId = btn.dataset.chatId;
                    exitSelectMode();
                    OurDateStore.markChatRead(activeId);
                    updateNavBadges();
                    renderList();
                    renderMessages();
                    openMobileChatRoom();
                });
            });
        }

        function bindFirebaseMessages(profile) {
            if (unsubMessages) { unsubMessages(); unsubMessages = null; }
            if (!isFirebaseOnline || !profile || !profile.ourDateId) return;
            const pairId = OurDateStore.getPairId(user.id, profile.ourDateId);
            unsubMessages = OurDateStore.subscribeMessages(pairId, (fbMsgs) => {
                if (!fbMsgs || fbMsgs.length === 0) return;
                const mapped = fbMsgs.map((m) => ({
                    fbKey: m.fbKey || null,
                    sender: m.senderId === user.id ? "me" : "them",
                    text: m.text,
                    time: m.time || "",
                    edited: !!m.edited,
                    replyTo: m.replyTo || null,
                    read: true
                }));
                const st = OurDateStore.getState();
                st.chats[activeId] = mapped;
                OurDateStore.saveState(st);
                renderMessages(true);
                renderList();
            });
        }

        function renderMessages(skipSubscribe) {
            const profile = findProfileById(activeId);
            if (!profile) {
                activeName.textContent = "Pilih Match";
                activeStatus.textContent = "Belum ada obrolan aktif";
                msgBox.innerHTML = `<div class="text-center text-od-muted my-auto py-5">Pilih teman dari daftar atau cari berdasarkan OurDate ID.</div>`;
                return;
            }
            if (!skipSubscribe) bindFirebaseMessages(profile);
            activeAvatar.src = profile.photo || "./assets/images/date-logo.png";
            activeName.textContent = profile.name;
            activeStatus.textContent = profile.statusLabel || "Offline";
            activeDot.className = `od-status-dot status-${profile.status || "offline"}`;

            const thread = OurDateStore.getState().chats[activeId] || [];
            if (thread.length === 0) {
                msgBox.innerHTML = `
                    <div class="text-center text-od-muted my-auto py-4">
                        <img src="${profile.photo || "./assets/images/date-logo.png"}" alt="${escapeHtml(profile.name)}" class="rounded-circle object-fit-cover mb-2" style="width:68px;height:68px;">
                        <p class="mb-0">Belum ada pesan dengan <strong>${escapeHtml(profile.name)}</strong>. Sapa duluan yuk!</p>
                    </div>
                `;
                return;
            }
            msgBox.innerHTML = thread.map((m, idx) => {
                const isMe = m.sender === "me";
                const quoteHtml = m.replyTo && m.replyTo.text
                    ? `<div class="od-bubble-quote"><div class="fw-bold">${escapeHtml(m.replyTo.senderName || "")}</div><div class="text-truncate">${escapeHtml(m.replyTo.text)}</div></div>`
                    : "";
                return `
                    <div class="od-chat-bubble-row ${isMe ? "me" : "them"}" data-msg-idx="${idx}">
                        <div class="od-chat-bubble ${isMe ? "sent" : "received"}">
                            ${quoteHtml}
                            <div>${escapeHtml(m.text)}</div>
                            <span class="od-bubble-meta">${m.edited ? "diedit · " : ""}${escapeHtml(m.time)} ${isMe ? '<i class="bi bi-check2-all ms-1"></i>' : ""}</span>
                        </div>
                    </div>
                `;
            }).join("");

            // WhatsApp-style gestures: long-press (500ms) / right-click for menu, swipe-right to reply
            msgBox.querySelectorAll("[data-msg-idx]").forEach((row) => {
                const idx = Number(row.dataset.msgIdx);
                const msg = thread[idx];
                const bubble = row.querySelector(".od-chat-bubble");
                if (!msg || !bubble) return;

                let pressTimer = null;
                let startX = 0;
                let startY = 0;
                let swiped = false;

                bubble.addEventListener("contextmenu", (e) => {
                    e.preventDefault();
                    openMessageMenu(msg, idx, profile);
                });

                bubble.addEventListener("touchstart", (e) => {
                    const t = e.touches[0];
                    startX = t.clientX;
                    startY = t.clientY;
                    swiped = false;
                    pressTimer = setTimeout(() => {
                        if (!swiped) {
                            if (navigator.vibrate) try { navigator.vibrate(25); } catch (er) {}
                            openMessageMenu(msg, idx, profile);
                        }
                    }, 500);
                }, { passive: true });

                bubble.addEventListener("touchmove", (e) => {
                    const t = e.touches[0];
                    const dx = t.clientX - startX;
                    const dy = Math.abs(t.clientY - startY);
                    if (Math.abs(dx) > 10 || dy > 10) {
                        clearTimeout(pressTimer);
                    }
                    if (dx > 12 && dy < 30) {
                        swiped = true;
                        const shift = Math.min(dx, 70);
                        bubble.style.transform = `translateX(${shift}px)`;
                    }
                }, { passive: true });

                bubble.addEventListener("touchend", (e) => {
                    clearTimeout(pressTimer);
                    const endX = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0].clientX : startX;
                    bubble.style.transform = "";
                    if (swiped && (endX - startX) > 55) {
                        if (navigator.vibrate) try { navigator.vibrate(15); } catch (er) {}
                        setReplyTarget(msg, profile);
                    }
                });

                bubble.addEventListener("touchcancel", () => {
                    clearTimeout(pressTimer);
                    bubble.style.transform = "";
                });
            });
            msgBox.scrollTop = msgBox.scrollHeight;
        }

        function wirePeerConnection(conn) {
            conn.on("open", () => {
                peerConns[conn.peer] = conn;
                if (peerStatus) {
                    peerStatus.className = "od-badge-soft";
                    peerStatus.innerHTML = `<i class="bi bi-broadcast"></i> ${escapeHtml(conn.peer.replace("ourdate-", "").toUpperCase())}`;
                }
            });
            conn.on("data", (payload) => {
                if (!payload || typeof payload !== "object") return;
                if (payload.type === "chat_request") {
                    OurDateStore.registerPeerContact({
                        id: conn.peer,
                        ourDateId: payload.fromId,
                        username: payload.username || `@${payload.fromId}`,
                        name: payload.name || payload.fromId,
                        photo: "./assets/images/date-logo.png",
                        status: "online",
                        statusLabel: "Online (P2P)"
                    });
                    OurDateStore.registerIncomingRequest({
                        id: conn.peer,
                        ourDateId: payload.fromId,
                        name: payload.name || payload.fromId,
                        photo: "./assets/images/date-logo.png",
                        message: "Permintaan chat langsung via PeerJS P2P!",
                        time: "Baru saja"
                    });
                    updateNavBadges();
                    renderRequests();
                    showToast(`Permintaan chat masuk dari ${payload.name || payload.fromId}!`, "success");
                } else if (payload.type === "request_accepted") {
                    OurDateStore.addMutualMatch(conn.peer, "Koneksi P2P diterima! Kalian sekarang bisa chat live.");
                    activeId = conn.peer;
                    updateNavBadges();
                    renderList();
                    renderMessages();
                    showToast("Teman menerima permintaan P2P kamu!", "success");
                } else if (payload.type === "chat_message") {
                    OurDateStore.receiveReply(conn.peer, payload.text, activeId !== conn.peer);
                    updateNavBadges();
                    renderList();
                    if (activeId === conn.peer) renderMessages();
                }
            });
        }

        function initPeerJS() {
            if (!window.Peer || !peerStatus) return;
            try {
                peer = new Peer(`ourdate-${user.ourDateId.toLowerCase()}`, (window.OurDateVC && OurDateVC.PEER_OPTIONS) || {});
                peer.on("open", () => { peerStatus.innerHTML = `<i class="bi bi-wifi"></i> ${user.ourDateId}`; });
                peer.on("connection", wirePeerConnection);
                peer.on("call", (incoming) => {
                    const mode = incoming.metadata && incoming.metadata.mode === "video" ? "video" : "audio";
                    activeId = incoming.peer;
                    startInChatCall(mode, incoming);
                });
                peer.on("error", () => { peerStatus.innerHTML = `<i class="bi bi-wifi-off"></i> Lokal`; });
            } catch (e) {
                peerStatus.innerHTML = `<i class="bi bi-wifi-off"></i> Lokal`;
            }
        }

        const emojis = (OurDateData && OurDateData.emojis) || ["😊","😂","❤️","😍","👋","🔥","✨","☕"];
        emojiPicker.querySelector(".od-emoji-grid").innerHTML = emojis
            .map((e) => `<button type="button" class="od-emoji-btn">${e}</button>`).join("");
        emojiPicker.querySelectorAll(".od-emoji-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                chatInput.value += btn.textContent;
                chatInput.focus();
                emojiPicker.classList.remove("show");
            });
        });
        emojiToggle.addEventListener("click", (e) => { e.stopPropagation(); emojiPicker.classList.toggle("show"); });
        document.addEventListener("click", () => emojiPicker.classList.remove("show"));
        emojiPicker.addEventListener("click", (e) => e.stopPropagation());

        chatForm.addEventListener("submit", (e) => {
            e.preventDefault();
            if (!activeId) return;
            const text = chatInput.value.trim();
            if (!text) return;

            const replyCopy = activeReplyTo ? Object.assign({}, activeReplyTo) : null;
            OurDateStore.sendMessage(activeId, text, replyCopy);
            const activeProfile = findProfileById(activeId);
            if (isFirebaseOnline && activeProfile && activeProfile.ourDateId) {
                const pairId = OurDateStore.getPairId(user.id, activeProfile.ourDateId);
                OurDateStore.sendFirebaseMessage(pairId, user.id, text, replyCopy);
            }
            chatInput.value = "";
            clearReplyTarget();
            renderMessages(true);
            renderList();

            if (peerConns[activeId] && peerConns[activeId].open) {
                peerConns[activeId].send({ type: "chat_message", text });
            }
        });

        if (searchInput) {
            searchInput.addEventListener("input", renderSearch);
            if (requestedSearch) { searchInput.value = requestedSearch; renderSearch(); }
        }

        if (isFirebaseOnline) {
            unsubRequests = OurDateStore.subscribeRequests(user.id, (reqs) => {
                reqs.forEach((r) => {
                    if (r && r.id && r.id !== user.id) {
                        OurDateStore.registerPeerContact({
                            id: r.id,
                            ourDateId: r.ourDateId || r.id,
                            username: r.username || `@${r.id}`,
                            name: r.name || r.id,
                            photo: r.photo || "./assets/images/date-logo.png",
                            status: "online",
                            statusLabel: "Online (Firebase)",
                            isRemote: true
                        });
                        OurDateStore.registerIncomingRequest(r);
                    }
                });
                updateNavBadges();
                renderRequests();
            });

            // Incoming native WebRTC Call / VC pop-up listener (works on iOS Safari, Android, Desktop)
            const dbCall = OurDateStore.getDb();
            if (dbCall && user) {
                const inviteRef = dbCall.ref(`call_invites/${OurDateStore.cleanUsernameKey(user.id)}`);
                const inviteHandler = (snap) => {
                    const inv = snap.val();
                    if (!inv || !inv.fromId || inv.fromId === user.id || activeMediaCall) {
                        dismissIncomingCallPopup();
                        return;
                    }
                    showIncomingCallPopup(inv, {
                        onAccept: () => {
                            activeId = inv.fromId;
                            startInChatCall(inv.mode || "audio", inv);
                        },
                        onReject: () => {
                            inviteRef.remove().catch(() => {});
                        }
                    });
                };
                inviteRef.on("value", inviteHandler);
                window.addEventListener("beforeunload", () => {
                    dismissIncomingCallPopup();
                    inviteRef.off("value", inviteHandler);
                });
            }

            // Auto-answer if redirected from another page banner
            if (autoAnswerFrom) {
                activeId = autoAnswerFrom;
                setTimeout(() => {
                    startInChatCall(autoAnswerMode, {
                        fromId: autoAnswerFrom,
                        fromName: (findProfileById(autoAnswerFrom) || {}).name || autoAnswerFrom,
                        mode: autoAnswerMode
                    });
                }, 200);
            }
        }

        renderRequests();
        renderList();
        if (activeId) {
            OurDateStore.markChatRead(activeId);
            updateNavBadges();
            renderList();
            renderMessages();
            if (requestedUser || autoAnswerFrom) openMobileChatRoom();
        }
        initPeerJS();

        window.addEventListener("beforeunload", () => {
            if (unsubRequests) unsubRequests();
            if (unsubMessages) unsubMessages();
            endInChatCall();
            if (peer) peer.destroy();
        });
    }

    // --------------------------------------------------------
    // Page: Profile
    // --------------------------------------------------------
    function initProfilePage() {
        const form = document.getElementById("profileForm");
        if (!form) return;

        const { user } = OurDateStore.getState();
        const idText = document.getElementById("profileOurDateId");
        const usernameText = document.getElementById("profileUsername");
        const copyBtn = document.getElementById("copyOurDateIdBtn");
        const preview = document.getElementById("profileAvatarPreview");
        const photoInput = document.getElementById("profilePhotoInput");
        const firstName = document.getElementById("firstName");
        const lastName = document.getElementById("lastName");
        const age = document.getElementById("userAge");
        const city = document.getElementById("userCity");
        const job = document.getElementById("userJob");
        const bio = document.getElementById("userBio");
        const interestWrap = document.getElementById("interestChips");

        let selectedInterests = [...(user.interests || [])];
        let avatarData = user.avatar || "./assets/images/date-logo.png";

        if (idText && user) idText.textContent = user.username;
        if (usernameText && user) usernameText.textContent = `${user.gender === "wanita" ? "Wanita" : "Pria"} · ${user.city}`;
        if (copyBtn && user) copyBtn.addEventListener("click", () => copyText(user.username, `Username ${user.username} disalin!`));

        preview.src = avatarData;
        firstName.value = user.firstName;
        lastName.value = user.lastName;
        age.value = user.age;
        city.value = user.city;
        job.value = user.job || "";
        bio.value = user.bio;

        function renderInterests() {
            interestWrap.innerHTML = OurDateData.allInterests.map((tag) => {
                const active = selectedInterests.includes(tag);
                return `<button type="button" class="btn btn-sm od-pill ${active ? "od-btn-primary" : "od-badge-neutral border-0"}" data-tag="${tag}">${tag}</button>`;
            }).join("");
            interestWrap.querySelectorAll("[data-tag]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const tag = btn.dataset.tag;
                    selectedInterests = selectedInterests.includes(tag)
                        ? selectedInterests.filter((t) => t !== tag)
                        : [...selectedInterests, tag];
                    renderInterests();
                });
            });
        }

        photoInput.addEventListener("change", () => {
            const file = photoInput.files && photoInput.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => { avatarData = ev.target.result; preview.src = avatarData; };
            reader.readAsDataURL(file);
        });

        form.addEventListener("submit", (e) => {
            e.preventDefault();
            OurDateStore.updateProfile({
                firstName: firstName.value.trim() || "Raka",
                lastName: lastName.value.trim(),
                age: Number(age.value) || 24,
                city: city.value.trim() || "Manado",
                job: job.value.trim(),
                bio: bio.value.trim(),
                interests: selectedInterests,
                avatar: avatarData
            });
            syncUserMini();
            showToast("Profil berhasil diperbarui!", "success");
        });

        renderInterests();
    }

    // --------------------------------------------------------
    // Page: Settings (Dark Mode, Privacy, Notifications only)
    // --------------------------------------------------------
    function initSettingsPage() {
        const darkSwitch = document.getElementById("darkModeSwitch");
        if (!darkSwitch) return;

        const { settings } = OurDateStore.getState();
        const showOnline = document.getElementById("showOnlineStatus");
        const showDistance = document.getElementById("showDistanceSwitch");
        const notifMatch = document.getElementById("notifMatchSwitch");
        const notifMessage = document.getElementById("notifMessageSwitch");
        const saveBtn = document.getElementById("saveSettingsBtn");

        darkSwitch.checked = settings.theme === "dark";
        if (showOnline) showOnline.checked = settings.showOnline;
        if (showDistance) showDistance.checked = settings.showDistance;
        if (notifMatch) notifMatch.checked = settings.notifMatch;
        if (notifMessage) notifMessage.checked = settings.notifMessage;

        darkSwitch.addEventListener("change", () => {
            const next = darkSwitch.checked ? "dark" : "light";
            OurDateStore.updateSettings({ theme: next, darkMode: darkSwitch.checked });
            document.documentElement.setAttribute("data-theme", next);
            showToast(next === "dark" ? "Mode gelap diaktifkan" : "Mode terang diaktifkan");
        });

        if (saveBtn) {
            saveBtn.addEventListener("click", () => {
                OurDateStore.updateSettings({
                    showOnline: showOnline ? showOnline.checked : true,
                    showDistance: showDistance ? showDistance.checked : true,
                    notifMatch: notifMatch ? notifMatch.checked : true,
                    notifMessage: notifMessage ? notifMessage.checked : true
                });
                showToast("Pengaturan berhasil disimpan!", "success");
            });
        }
    }

    // --------------------------------------------------------
    // Page: Login & Register (Unique @username + Strong SHA-256 Password)
    // --------------------------------------------------------
    function initLoginPage() {
        const loginForm = document.getElementById("loginForm");
        const registerForm = document.getElementById("registerForm");
        if (!loginForm && !registerForm) return;

        const errorBox = document.getElementById("loginErrorBox");
        const loginIdentifier = document.getElementById("loginIdentifier");
        const loginPassword = document.getElementById("loginPassword");
        const savedAccountsWrap = document.getElementById("savedAccountsWrap");
        const savedAccountsList = document.getElementById("savedAccountsList");
        const regUsername = document.getElementById("regUsername");
        const usernameHint = document.getElementById("usernameStatusHint");
        const regPassword = document.getElementById("regPassword");
        const regPasswordConfirm = document.getElementById("regPasswordConfirm");
        const pwBar = document.getElementById("pwStrengthBar");
        const pwChecklist = document.getElementById("pwChecklist");

        if (loginIdentifier) loginIdentifier.value = "";
        if (loginPassword) loginPassword.value = "";

        function showErr(msg) {
            if (!errorBox) return;
            errorBox.textContent = msg;
            errorBox.classList.remove("d-none");
        }
        function clearErr() {
            if (errorBox) errorBox.classList.add("d-none");
        }

        // Toggle password visibility
        document.querySelectorAll("[data-toggle-pw]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const input = document.getElementById(btn.dataset.togglePw);
                if (!input) return;
                const show = input.type === "password";
                input.type = show ? "text" : "password";
                btn.innerHTML = `<i class="bi bi-eye${show ? "-slash" : ""}"></i>`;
            });
        });

        // Live saved username chips (prefill username ONLY — password still required!)
        function renderSavedAccounts() {
            if (!savedAccountsList || !savedAccountsWrap) return;
            const accounts = OurDateStore.getAccounts();
            if (accounts.length === 0) {
                savedAccountsWrap.classList.add("d-none");
                return;
            }
            savedAccountsWrap.classList.remove("d-none");
            savedAccountsList.innerHTML = accounts.map((a) => `
                <button type="button" class="od-account-chip" data-prefill-user="${escapeHtml(a.id)}">
                    <img src="${a.avatar || "./assets/images/date-logo.png"}" alt="${escapeHtml(a.name)}">
                    <div>
                        <div class="fw-bold lh-sm">${escapeHtml(a.username)}</div>
                        <div class="text-od-muted" style="font-size:0.72rem;">${escapeHtml(a.name)}</div>
                    </div>
                </button>
            `).join("");

            savedAccountsList.querySelectorAll("[data-prefill-user]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    loginIdentifier.value = btn.dataset.prefillUser;
                    loginPassword.value = "";
                    loginPassword.focus();
                    clearErr();
                });
            });
        }

        // Live username format & availability check
        let checkTimer = null;
        if (regUsername && usernameHint) {
            regUsername.addEventListener("input", () => {
                const raw = OurDateStore.cleanUsername(regUsername.value);
                if (!raw) {
                    usernameHint.innerHTML = '<span class="text-od-muted">3–20 karakter (huruf besar/kecil, angka, _).</span>';
                    return;
                }
                if (!OurDateStore.isValidUsername(raw)) {
                    usernameHint.innerHTML = '<span class="text-danger">Hanya huruf besar/kecil, angka, dan underscore (_), 3–20 karakter.</span>';
                    return;
                }
                usernameHint.innerHTML = '<span class="text-od-muted">Memeriksa ketersediaan...</span>';
                clearTimeout(checkTimer);
                checkTimer = setTimeout(async () => {
                    const taken = await OurDateStore.isUsernameTaken(raw);
                    if (OurDateStore.cleanUsername(regUsername.value) !== raw) return;
                    usernameHint.innerHTML = taken
                        ? `<span class="text-danger"><i class="bi bi-x-circle me-1"></i>@${raw} sudah dipakai.</span>`
                        : `<span class="text-success"><i class="bi bi-check-circle me-1"></i>@${raw} tersedia!</span>`;
                }, 350);
            });
        }

        // Live password strength indicator
        if (regPassword && pwBar && pwChecklist) {
            regPassword.addEventListener("input", () => {
                const res = OurDateStore.validatePasswordStrength(regPassword.value);
                const pct = res.score * 25;
                pwBar.style.width = `${pct}%`;
                pwBar.className = `progress-bar ${res.score <= 1 ? "bg-danger" : res.score <= 3 ? "bg-warning" : "bg-success"}`;

                Object.entries(res.checks).forEach(([key, ok]) => {
                    const el = pwChecklist.querySelector(`[data-pw="${key}"]`);
                    if (!el) return;
                    el.className = ok ? "text-success fw-semibold" : "text-od-muted";
                    el.querySelector("i").className = `bi bi-${ok ? "check-circle-fill" : "circle"} me-1`;
                });
            });
        }

        if (loginForm) {
            loginForm.addEventListener("submit", async (e) => {
                e.preventDefault();
                clearErr();
                const res = await OurDateStore.loginWithCredentialsAsync(loginIdentifier.value, loginPassword.value);
                if (!res.ok) {
                    showErr(res.error);
                    return;
                }
                window.location.href = "index.html";
            });
        }

        if (registerForm) {
            registerForm.addEventListener("submit", async (e) => {
                e.preventDefault();
                clearErr();
                if (regPassword.value !== regPasswordConfirm.value) {
                    showErr("Konfirmasi kata sandi tidak cocok!");
                    return;
                }
                const res = await OurDateStore.registerAccount({
                    name: document.getElementById("regName").value,
                    username: regUsername.value,
                    gender: document.getElementById("regGender").value,
                    age: document.getElementById("regAge").value,
                    city: document.getElementById("regCity").value,
                    password: regPassword.value
                });
                if (!res.ok) {
                    showErr(res.error);
                    return;
                }
                window.location.href = "index.html";
            });
        }

        renderSavedAccounts();
    }

    if (window.OurDateStore) applyTheme();

    document.addEventListener("DOMContentLoaded", function () {
        applyTheme();
        const page = getActivePage();

        // Auth guard: require logged-in account with password on protected pages
        if (page !== "login" && window.OurDateStore && !OurDateStore.getSession()) {
            window.location.href = "login.html";
            return;
        }

        renderNavigation();

        if (page !== "login" && window.OurDateStore) {
            const curUser = OurDateStore.getSession();
            OurDateStore.initPresence();
            OurDateStore.syncUserToFirebase(curUser);

            // Global incoming call pop-up on NON-chat pages (redirects to chat.html to answer)
            if (page !== "chat" && curUser) {
                const gDb = OurDateStore.getDb();
                if (gDb) {
                    const gInviteRef = gDb.ref(`call_invites/${OurDateStore.cleanUsernameKey(curUser.id)}`);
                    gInviteRef.on("value", (snap) => {
                        const inv = snap.val();
                        if (!inv || !inv.fromId || inv.fromId === curUser.id) {
                            dismissIncomingCallPopup();
                            return;
                        }
                        showIncomingCallPopup(inv, {
                            onAccept: () => {
                                window.location.href = `chat.html?answer=${encodeURIComponent(inv.fromId)}&mode=${encodeURIComponent(inv.mode || "audio")}`;
                            },
                            onReject: () => {
                                gInviteRef.remove().catch(() => {});
                            }
                        });
                    });
                }
            }
        }
        if (page === "index") initIndexPage();
        if (page === "explore") initExplorePage();
        if (page === "matches") initMatchesPage();
        if (page === "vc" && window.OurDateVC) OurDateVC.initPage();
        if (page === "chat") initChatPage();
        if (page === "profile") initProfilePage();
        if (page === "settings") initSettingsPage();
        if (page === "login") initLoginPage();
    });

    return {
        showToast,
        updateNavBadges,
        copyText
    };
})();
