/**
 * OurDate v2.1 — localStorage Store
 * Keys (per AGENTS.md v2.1):
 *  - ourdate_accounts_v2 : Array of registered/demo accounts
 *  - ourdate_session_v2  : Currently active account object (cleared cleanly on logout)
 *  - ourdate_state_v2    : Likes, passes, matches, friendRequests, chats, filters, settings
 */
window.OurDateStore = (function () {
    const ACCOUNTS_KEY = "ourdate_accounts_v2";
    const SESSION_KEY = "ourdate_session_v2";
    const STATE_KEY = "ourdate_state_v2";

    const DEFAULT_DEMO_ACCOUNT = {
        id: "OD-4921",
        name: "Raka Pratama",
        username: "@raka.pratama",
        gender: "pria",
        age: 24,
        city: "Manado",
        job: "Web Developer",
        bio: "Suka fotografi, kopi susu, dan eksplorasi tempat baru. Mencari koneksi tulus dan obrolan seru.",
        interests: ["Kopi", "Fotografi", "Traveling", "Musik"],
        avatar: "./assets/images/date-logo.png",
        password: ""
    };

    function safeRead(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (err) {
            return fallback;
        }
    }

    function safeWrite(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (err) {
            console.warn("OurDateStore: gagal menyimpan", key, err);
        }
    }

    function cleanUsername(raw) {
        return String(raw || "").trim().replace(/^@+/, "");
    }

    function cleanUsernameKey(raw) {
        return cleanUsername(raw).toLowerCase();
    }

    function isValidUsername(u) {
        return /^[a-zA-Z0-9_]{3,20}$/.test(cleanUsername(u));
    }

    function validatePasswordStrength(password) {
        const pw = String(password || "");
        const checks = {
            length: pw.length >= 8,
            upper: /[A-Z]/.test(pw),
            lower: /[a-z]/.test(pw),
            number: /[0-9]/.test(pw)
        };
        const score = Object.values(checks).filter(Boolean).length;
        return {
            checks,
            score,
            ok: checks.length && checks.upper && checks.lower && checks.number
        };
    }

    async function hashPassword(username, password) {
        const data = `${cleanUsernameKey(username)}:${String(password || "")}`;
        if (window.crypto && crypto.subtle) {
            const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
            return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
        }
        // Fallback deterministic hash only if Web Crypto unavailable
        let h = 2166136261;
        for (let i = 0; i < data.length; i++) {
            h ^= data.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return `fnv_${(h >>> 0).toString(16)}`;
    }

    function normalizeAccount(acc) {
        const name = (acc.name || `${acc.firstName || ""} ${acc.lastName || ""}`.trim() || "Pengguna").trim();
        const parts = name.split(/\s+/);
        const uDisplay = cleanUsername(acc.username || acc.id || "user");
        const id = cleanUsernameKey(uDisplay) || "user";
        return {
            id,
            ourDateId: id,
            name,
            firstName: parts[0] || "Pengguna",
            lastName: parts.slice(1).join(" "),
            username: `@${uDisplay || id}`,
            gender: acc.gender === "wanita" ? "wanita" : "pria",
            age: Number(acc.age) || 23,
            city: (acc.city || "Manado").trim(),
            job: acc.job || "Member OurDate",
            bio: acc.bio || "Baru bergabung di OurDate! Salam kenal semuanya.",
            interests: Array.isArray(acc.interests) ? acc.interests : ["Kopi", "Musik", "Traveling"],
            avatar: acc.avatar || "./assets/images/date-logo.png",
            passwordHash: acc.passwordHash || ""
        };
    }

    function generateOurDateId() {
        return `user_${Math.floor(1000 + Math.random() * 9000)}`;
    }

    function getAccounts() {
        const list = safeRead(ACCOUNTS_KEY, null);
        if (!Array.isArray(list)) return [];
        return list.map(normalizeAccount).filter((a) => a.id && a.id !== "od-4921");
    }

    function saveAccounts(list) {
        safeWrite(ACCOUNTS_KEY, list.map(normalizeAccount));
    }

    function getSession() {
        const sess = safeRead(SESSION_KEY, null);
        if (!sess || !sess.id) return null;
        return normalizeAccount(sess);
    }

    function setSession(account) {
        const norm = normalizeAccount(account);
        safeWrite(SESSION_KEY, norm);
        return norm;
    }

    // ---- Firebase RTDB Helpers (graceful offline fallback) ----
    function getDb() {
        if (window.OurDateFirebase && window.OurDateFirebase.isOnline && window.OurDateFirebase.db) {
            return window.OurDateFirebase.db;
        }
        return null;
    }

    function getPairId(idA, idB) {
        return [cleanUsernameKey(idA), cleanUsernameKey(idB)].sort().join("__");
    }

    function syncUserToFirebase(account) {
        const db = getDb();
        if (!db || !account || !account.id) return;
        const st = getAppState();
        const loc = st.location || {};
        const safeUser = {
            id: account.id,
            ourDateId: account.id,
            name: account.name,
            username: account.username,
            gender: account.gender,
            age: account.age,
            city: account.city,
            job: account.job || "Member OurDate",
            bio: account.bio || "",
            interests: Array.isArray(account.interests) ? account.interests : [],
            avatar: (account.avatar && account.avatar.length < 200000) ? account.avatar : "./assets/images/date-logo.png",
            passwordHash: account.passwordHash || "",
            lat: typeof loc.lat === "number" ? loc.lat : null,
            lng: typeof loc.lng === "number" ? loc.lng : null,
            locationSource: loc.source || "fallback",
            locationLabel: loc.label || account.city || "",
            updatedAt: Date.now()
        };
        db.ref(`users/${account.id}`).set(safeUser).catch(() => {});
    }

    function initPresence(account) {
        const db = getDb();
        const user = account || getSession();
        if (!db || !user || !user.id) return;
        const ref = db.ref(`presence/${user.id}`);
        const writeOnline = () => {
            ref.set({
                id: user.id,
                name: user.name,
                peerId: `ourdate-${user.id}`,
                status: "online",
                lastSeen: Date.now()
            }).catch(() => {});
        };
        writeOnline();
        try { ref.onDisconnect().remove(); } catch (e) {}

        if (presenceHeartbeatId) clearInterval(presenceHeartbeatId);
        presenceHeartbeatId = setInterval(() => {
            if (document.visibilityState === "visible") writeOnline();
        }, 60000);
    }

    function subscribePresence(onPresence) {
        const db = getDb();
        if (!db) {
            onPresence({});
            return () => {};
        }
        const ref = db.ref("presence");
        const handler = (snap) => {
            onPresence(snap.val() || {});
        };
        ref.on("value", handler);
        return () => ref.off("value", handler);
    }

    function fetchPresenceById(accountId) {
        const db = getDb();
        if (!db || !accountId) return Promise.resolve(null);
        return db.ref(`presence/${cleanUsernameKey(accountId)}`).once("value")
            .then((snap) => snap.val() || null)
            .catch(() => null);
    }

    function removePresence(accountId) {
        const db = getDb();
        if (!db || !accountId) return;
        db.ref(`presence/${cleanUsernameKey(accountId)}`).remove().catch(() => {});
    }

    function subscribeUsers(onUsers) {
        const db = getDb();
        if (!db) {
            onUsers([]);
            return () => {};
        }
        const ref = db.ref("users");
        const handler = (snap) => {
            const val = snap.val() || {};
            onUsers(Object.values(val).filter((u) => u && u.id));
        };
        ref.on("value", handler);
        return () => ref.off("value", handler);
    }

    function fetchFirebaseUsers() {
        const db = getDb();
        if (!db) return Promise.resolve([]);
        return db.ref("users").once("value").then((snap) => {
            const val = snap.val();
            if (!val) return [];
            return Object.values(val).filter((u) => u && u.id);
        }).catch(() => []);
    }

    function fetchFirebaseUserById(id) {
        const db = getDb();
        if (!db || !id) return Promise.resolve(null);
        return db.ref(`users/${cleanUsernameKey(id)}`).once("value")
            .then((snap) => snap.val() || null)
            .catch(() => null);
    }

    async function isUsernameTaken(username) {
        const uKey = cleanUsernameKey(username);
        if (!uKey) return true;
        if (getAccounts().some((a) => a.id === uKey)) return true;
        const remote = await fetchFirebaseUserById(uKey);
        return !!remote;
    }

    function sendFirebaseRequest(targetId, senderUser, message) {
        const db = getDb();
        if (!db || !targetId || !senderUser) return;
        db.ref(`requests/${cleanUsernameKey(targetId)}/${cleanUsernameKey(senderUser.id)}`).set({
            id: cleanUsernameKey(senderUser.id),
            ourDateId: cleanUsernameKey(senderUser.id),
            name: senderUser.name,
            username: senderUser.username,
            photo: (senderUser.avatar && senderUser.avatar.length < 200000) ? senderUser.avatar : "./assets/images/date-logo.png",
            message: message || `Hai! ${senderUser.name} (${senderUser.username}) ingin terhubung di OurDate.`,
            time: formatTimeNow(),
            ts: Date.now()
        }).catch(() => {});
    }

    function removeFirebaseRequest(ownerId, senderId) {
        const db = getDb();
        if (!db || !ownerId || !senderId) return;
        db.ref(`requests/${cleanUsernameKey(ownerId)}/${cleanUsernameKey(senderId)}`).remove().catch(() => {});
    }

    function subscribeRequests(ownerId, onChange) {
        const db = getDb();
        if (!db || !ownerId) return () => {};
        const ref = db.ref(`requests/${cleanUsernameKey(ownerId)}`);
        const handler = (snap) => {
            const val = snap.val() || {};
            onChange(Object.values(val));
        };
        ref.on("value", handler);
        return () => ref.off("value", handler);
    }

    function editFirebaseMessage(pairId, fbKey, newText) {
        const db = getDb();
        if (!db || !pairId || !fbKey) return;
        db.ref(`chats/${pairId}/messages/${fbKey}`).update({
            text: String(newText || "").trim(),
            edited: true,
            editedAt: Date.now()
        }).catch(() => {});
    }

    function sendFirebaseMessage(pairId, senderId, text, replyTo) {
        const db = getDb();
        if (!db || !pairId || !text) return;
        const payload = {
            senderId: cleanUsernameKey(senderId),
            text: text.trim(),
            time: formatTimeNow(),
            ts: Date.now()
        };
        if (replyTo && replyTo.text) {
            payload.replyTo = {
                senderName: replyTo.senderName || "",
                text: String(replyTo.text).slice(0, 120)
            };
        }
        db.ref(`chats/${pairId}/messages`).push(payload).catch(() => {});
    }

    function subscribeMessages(pairId, onMessages) {
        const db = getDb();
        if (!db || !pairId) return () => {};
        const ref = db.ref(`chats/${pairId}/messages`).limitToLast(100);
        const handler = (snap) => {
            const val = snap.val() || {};
            const list = Object.entries(val)
                .map(([fbKey, msg]) => Object.assign({}, msg, { fbKey }))
                .sort((a, b) => (a.ts || 0) - (b.ts || 0));
            onMessages(list);
        };
        ref.on("value", handler);
        return () => ref.off("value", handler);
    }

    function deleteFirebaseMessages(pairId, fbKeys) {
        const db = getDb();
        if (!db || !pairId || !Array.isArray(fbKeys)) return;
        const updates = {};
        fbKeys.forEach((k) => { if (k) updates[k] = null; });
        if (Object.keys(updates).length > 0) {
            db.ref(`chats/${pairId}/messages`).update(updates).catch(() => {});
        }
    }

    function logout() {
        const cur = safeRead(SESSION_KEY, null);
        if (cur && cur.id) removePresence(cur.id);
        try {
            localStorage.removeItem(SESSION_KEY);
        } catch (err) {
            console.warn("OurDateStore: gagal logout", err);
        }
    }

    function smartTargetGender(userGender) {
        if (userGender === "pria") return "wanita";
        if (userGender === "wanita") return "pria";
        return "all";
    }

    let presenceHeartbeatId = null;
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;

    function createDefaultState(userObj) {
        const data = window.OurDateData || { initialChats: {}, defaultCoords: null };
        const user = userObj || getSession();
        const userGender = user ? user.gender : "all";
        return {
            location: data.defaultCoords ? Object.assign({}, data.defaultCoords) : {
                lat: 1.4748,
                lng: 124.8421,
                label: "Manado (Default)",
                source: "fallback"
            },
            likedIds: [],
            passedIds: [],
            passedTimestamps: {},
            superLikedIds: [],
            matches: [],
            incomingRequests: [],
            outgoingRequests: [],
            chats: {},
            unreadCounts: {},
            peerContacts: {},
            filters: {
                maxDistanceKm: 50,
                targetGender: smartTargetGender(userGender)
            },
            settings: {
                darkMode: false,
                theme: "light",
                maxDistance: 50,
                maxAge: 35,
                showOnline: true,
                showDistance: true,
                notifMatch: true,
                notifMessage: true
            }
        };
    }

    function getAppState() {
        const fallback = createDefaultState();
        const parsed = safeRead(STATE_KEY, null);
        if (!parsed) {
            safeWrite(STATE_KEY, fallback);
            return fallback;
        }
        const mergedSettings = Object.assign({}, fallback.settings, parsed.settings || {});
        if (typeof parsed.settings?.darkMode === "boolean") {
            mergedSettings.theme = parsed.settings.darkMode ? "dark" : "light";
        } else {
            mergedSettings.darkMode = mergedSettings.theme === "dark";
        }
        return {
            location: Object.assign({}, fallback.location, parsed.location || {}),
            likedIds: Array.isArray(parsed.likedIds) ? parsed.likedIds : fallback.likedIds,
            passedIds: Array.isArray(parsed.passedIds) ? parsed.passedIds : fallback.passedIds,
            passedTimestamps: parsed.passedTimestamps && typeof parsed.passedTimestamps === "object" ? parsed.passedTimestamps : {},
            superLikedIds: Array.isArray(parsed.superLikedIds) ? parsed.superLikedIds : fallback.superLikedIds,
            matches: Array.isArray(parsed.matches) ? parsed.matches : fallback.matches,
            incomingRequests: Array.isArray(parsed.incomingRequests) ? parsed.incomingRequests : fallback.incomingRequests,
            outgoingRequests: Array.isArray(parsed.outgoingRequests) ? parsed.outgoingRequests : fallback.outgoingRequests,
            chats: parsed.chats && typeof parsed.chats === "object" ? parsed.chats : fallback.chats,
            unreadCounts: parsed.unreadCounts && typeof parsed.unreadCounts === "object" ? parsed.unreadCounts : fallback.unreadCounts,
            peerContacts: parsed.peerContacts && typeof parsed.peerContacts === "object" ? parsed.peerContacts : {},
            filters: Object.assign({}, fallback.filters, parsed.filters || {}),
            settings: mergedSettings
        };
    }

    function saveAppState(appState) {
        const copy = Object.assign({}, appState);
        if (copy.settings) {
            copy.settings.darkMode = copy.settings.theme === "dark";
        }
        safeWrite(STATE_KEY, copy);
    }

    // Combined getter for UI compatibility
    function getState() {
        const user = getSession();
        const st = getAppState();
        return Object.assign({ user }, st);
    }

    function saveState(combined) {
        if (combined.user) setSession(combined.user);
        const { user: _u, ...rest } = combined;
        saveAppState(rest);
    }

    function formatTimeNow() {
        return new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    }

    // ---- Accounts & Auth (Unique Username + Strong SHA-256 Password) ----
    async function registerAccount(info) {
        const uDisplay = cleanUsername(info.username);
        const uKey = cleanUsernameKey(uDisplay);
        if (!isValidUsername(uDisplay)) {
            return { ok: false, error: "Username hanya boleh huruf besar/kecil, angka, dan underscore (_), 3–20 karakter." };
        }
        const strength = validatePasswordStrength(info.password);
        if (!strength.ok) {
            return { ok: false, error: "Password harus minimal 8 karakter, ada huruf besar, huruf kecil, dan angka." };
        }
        if (await isUsernameTaken(uKey)) {
            return { ok: false, error: `Username "@${uDisplay}" sudah dipakai orang lain. Coba username lain.` };
        }

        const passwordHash = await hashPassword(uKey, info.password);
        const accounts = getAccounts();
        const newAcc = normalizeAccount({
            id: uKey,
            name: info.name,
            username: uDisplay,
            gender: info.gender || "pria",
            age: info.age,
            city: info.city,
            passwordHash,
            bio: info.bio || "Baru bergabung di OurDate! Salam kenal semuanya.",
            avatar: "./assets/images/date-logo.png"
        });

        accounts.push(newAcc);
        saveAccounts(accounts);
        setSession(newAcc);
        syncUserToFirebase(newAcc);
        initPresence(newAcc);

        const st = getAppState();
        st.filters.targetGender = smartTargetGender(newAcc.gender);
        saveAppState(st);

        return { ok: true, account: newAcc };
    }

    async function loginWithCredentialsAsync(identifier, password) {
        const uDisplay = cleanUsername(identifier);
        const uKey = cleanUsernameKey(uDisplay);
        if (!uKey) return { ok: false, error: "Masukkan username kamu." };
        if (!password) return { ok: false, error: "Kata sandi wajib diisi untuk keamanan akun." };

        let account = getAccounts().find((a) => a.id === uKey);
        if (!account) {
            const remote = await fetchFirebaseUserById(uKey);
            if (remote && remote.id) account = normalizeAccount(remote);
        }

        if (!account) {
            return { ok: false, error: `Username "@${uDisplay}" tidak ditemukan.` };
        }

        if (!account.passwordHash) {
            return { ok: false, error: "Akun ini belum memiliki password. Silakan daftar ulang dengan username baru & password kuat." };
        }

        const enteredHash = await hashPassword(uKey, password);
        if (enteredHash !== account.passwordHash) {
            return { ok: false, error: "Kata sandi salah! Periksa kembali username dan kata sandi kamu." };
        }

        const accounts = getAccounts();
        const idx = accounts.findIndex((a) => a.id === account.id);
        if (idx >= 0) accounts[idx] = account;
        else accounts.push(account);
        saveAccounts(accounts);

        setSession(account);
        syncUserToFirebase(account);
        initPresence(account);
        return { ok: true, account };
    }

    function loginWithCredentials(identifier, password) {
        const uClean = cleanUsername(identifier);
        if (!uClean) return { ok: false, error: "Masukkan username kamu." };
        if (!password) return { ok: false, error: "Kata sandi wajib diisi." };
        return { ok: false, error: "Gunakan login async." };
    }

    function loginById(accountId) {
        const found = getAccounts().find((a) => a.id === String(accountId).toUpperCase());
        if (!found) return null;
        return setSession(found);
    }

    function loginAsGuest() {
        const demo = getAccounts().find((a) => a.id === DEFAULT_DEMO_ACCOUNT.id) || normalizeAccount(DEFAULT_DEMO_ACCOUNT);
        setSession(demo);
        const st = createDefaultState(demo);
        saveAppState(st);
        return getState();
    }

    // ---- Profile Updates (synced to session AND accounts registry) ----
    function updateProfile(partial) {
        const current = getSession();
        const updated = normalizeAccount(Object.assign({}, current, partial, {
            id: current.id,
            name: `${partial.firstName ?? current.firstName} ${partial.lastName ?? current.lastName}`.trim() || current.name
        }));
        setSession(updated);

        const accounts = getAccounts();
        const idx = accounts.findIndex((a) => a.id === updated.id);
        if (idx >= 0) accounts[idx] = updated;
        else accounts.push(updated);
        saveAccounts(accounts);
        syncUserToFirebase(updated);

        return updated;
    }

    // ---- Filters & Location ----
    function setFilters(partial) {
        const st = getAppState();
        st.filters = Object.assign({}, st.filters, partial);
        saveAppState(st);
        return st.filters;
    }

    function setLocation(coords) {
        const st = getAppState();
        st.location = Object.assign({}, st.location, coords);
        saveAppState(st);
        return st.location;
    }

    function resetLocation() {
        const fallback = (window.OurDateData && window.OurDateData.defaultCoords) || {
            lat: 1.4748, lng: 124.8421, label: "Manado (Default)", source: "fallback"
        };
        return setLocation(fallback);
    }

    // ---- Likes, Matches & VC ----
    function toggleLike(profileId) {
        const user = getSession();
        const st = getAppState();
        const idx = st.likedIds.indexOf(profileId);
        let isLiked = false;
        let isNewMatch = false;

        if (idx === -1) {
            st.likedIds.push(profileId);
            isLiked = true;
            st.passedIds = st.passedIds.filter((id) => id !== profileId);

            const profile = (window.OurDateData.profiles || []).find((p) => p.id === profileId);
            if (profile && profile.mutualMatch && !st.matches.includes(profileId)) {
                st.matches.push(profileId);
                isNewMatch = true;
                if (!st.chats[profileId]) {
                    st.chats[profileId] = [
                        { sender: "them", text: `Yay! Kita match nih, hai ${user.firstName}! 😊`, time: formatTimeNow(), read: false }
                    ];
                    st.unreadCounts[profileId] = (st.unreadCounts[profileId] || 0) + 1;
                }
            }
        } else {
            st.likedIds.splice(idx, 1);
            isLiked = false;
        }

        saveAppState(st);
        return { isLiked, isNewMatch, state: getState() };
    }

    function addMutualMatch(profileId, customGreeting) {
        const user = getSession();
        const st = getAppState();
        let isNewMatch = false;
        if (!st.likedIds.includes(profileId)) st.likedIds.push(profileId);
        if (!st.matches.includes(profileId)) {
            st.matches.push(profileId);
            isNewMatch = true;
        }
        st.incomingRequests = st.incomingRequests.filter((r) => r.id !== profileId);
        st.outgoingRequests = st.outgoingRequests.filter((id) => id !== profileId);

        if (!st.chats[profileId]) {
            st.chats[profileId] = [
                {
                    sender: "them",
                    text: customGreeting || `Mutual Love! Senang banget bisa terhubung di Chat, ${user.firstName} ❤️`,
                    time: formatTimeNow(),
                    read: false
                }
            ];
            st.unreadCounts[profileId] = (st.unreadCounts[profileId] || 0) + 1;
        }

        saveAppState(st);
        return { isNewMatch, state: getState() };
    }

    function superLike(profileId) {
        const user = getSession();
        const st = getAppState();
        if (!st.superLikedIds.includes(profileId)) st.superLikedIds.push(profileId);
        saveAppState(st);
        return addMutualMatch(profileId, `Makasih Super Like-nya, ${user.firstName}! ⭐`);
    }

    function passProfile(profileId) {
        const st = getAppState();
        const key = cleanUsernameKey(profileId);
        if (!st.passedIds.includes(key)) st.passedIds.push(key);
        st.passedTimestamps[key] = Date.now();
        saveAppState(st);
        return getState();
    }

    function getActivePassedSet() {
        const st = getAppState();
        const now = Date.now();
        const active = new Set();
        let changed = false;
        const cleanedTs = {};
        Object.entries(st.passedTimestamps || {}).forEach(([id, ts]) => {
            if (now - Number(ts) < ONE_DAY_MS) {
                active.add(cleanUsernameKey(id));
                cleanedTs[id] = ts;
            } else {
                changed = true;
            }
        });
        if (changed) {
            st.passedTimestamps = cleanedTs;
            st.passedIds = Array.from(active);
            saveAppState(st);
        }
        return active;
    }

    function resetPassed() {
        // Keep 24-hour history intact — only clear expired (>24h) entries
        getActivePassedSet();
        return getState();
    }

    // ---- Friend Requests ----
    function getRelationshipStatus(profileId) {
        const st = getAppState();
        if (st.matches.includes(profileId)) return "friend";
        if (st.outgoingRequests.includes(profileId)) return "pending_out";
        if (st.incomingRequests.some((r) => r.id === profileId)) return "pending_in";
        return "none";
    }

    function sendChatRequest(profileId) {
        const st = getAppState();
        if (st.matches.includes(profileId)) return "friend";
        if (!st.outgoingRequests.includes(profileId)) st.outgoingRequests.push(profileId);
        saveAppState(st);
        return "pending_out";
    }

    function acceptIncomingRequest(profileId, customGreeting) {
        return addMutualMatch(profileId, customGreeting || "Permintaan chat diterima! Hai, salam kenal 😊");
    }

    function rejectIncomingRequest(profileId) {
        const st = getAppState();
        st.incomingRequests = st.incomingRequests.filter((r) => r.id !== profileId);
        saveAppState(st);
        return getState();
    }

    function simulateAcceptOutgoing(profileId) {
        return addMutualMatch(profileId, "Halo! Aku sudah terima permintaan chat kamu, yuk ngobrol 😊");
    }

    function registerIncomingRequest(reqObj) {
        const st = getAppState();
        if (st.matches.includes(reqObj.id)) return getState();
        if (!st.incomingRequests.some((r) => r.id === reqObj.id)) st.incomingRequests.unshift(reqObj);
        saveAppState(st);
        return getState();
    }

    function registerPeerContact(contact) {
        const st = getAppState();
        st.peerContacts[contact.id] = contact;
        saveAppState(st);
        return getState();
    }

    // ---- Messaging ----
    function sendMessage(profileId, text, replyTo) {
        const st = getAppState();
        if (!st.chats[profileId]) st.chats[profileId] = [];
        const msg = { sender: "me", text: text.trim(), time: formatTimeNow(), read: true };
        if (replyTo && replyTo.text) msg.replyTo = replyTo;
        st.chats[profileId].push(msg);
        saveAppState(st);
        return msg;
    }

    function receiveReply(profileId, text, markUnread) {
        const st = getAppState();
        if (!st.chats[profileId]) st.chats[profileId] = [];
        const msg = { sender: "them", text, time: formatTimeNow(), read: !markUnread };
        st.chats[profileId].push(msg);
        if (markUnread) st.unreadCounts[profileId] = (st.unreadCounts[profileId] || 0) + 1;
        saveAppState(st);
        return msg;
    }

    function markChatRead(profileId) {
        const st = getAppState();
        st.unreadCounts[profileId] = 0;
        if (st.chats[profileId]) st.chats[profileId].forEach((m) => { m.read = true; });
        saveAppState(st);
        return getState();
    }

    function getUnreadCount() {
        return Object.values(getAppState().unreadCounts || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
    }

    function getPendingRequestCount() {
        return (getAppState().incomingRequests || []).length;
    }

    function getTotalChatBadge() {
        return getUnreadCount() + getPendingRequestCount();
    }

    // ---- Settings & Theme ----
    function updateSettings(partial) {
        const st = getAppState();
        st.settings = Object.assign({}, st.settings, partial);
        if (typeof partial.darkMode === "boolean") st.settings.theme = partial.darkMode ? "dark" : "light";
        else if (partial.theme) st.settings.darkMode = partial.theme === "dark";
        saveAppState(st);
        return st.settings;
    }

    function toggleTheme() {
        const st = getAppState();
        const next = st.settings.theme === "dark" ? "light" : "dark";
        st.settings.theme = next;
        st.settings.darkMode = next === "dark";
        saveAppState(st);
        document.documentElement.setAttribute("data-theme", next);
        return next;
    }

    return {
        ACCOUNTS_KEY,
        SESSION_KEY,
        STATE_KEY,
        cleanUsername,
        cleanUsernameKey,
        isValidUsername,
        validatePasswordStrength,
        hashPassword,
        isUsernameTaken,
        generateOurDateId,
        getAccounts,
        getSession,
        setSession,
        logout,
        registerAccount,
        loginWithCredentials,
        loginWithCredentialsAsync,
        loginById,
        loginAsGuest,
        getDb,
        getPairId,
        syncUserToFirebase,
        initPresence,
        subscribePresence,
        fetchPresenceById,
        removePresence,
        getActivePassedSet,
        editFirebaseMessage,
        fetchFirebaseUsers,
        subscribeUsers,
        fetchFirebaseUserById,
        sendFirebaseRequest,
        removeFirebaseRequest,
        subscribeRequests,
        sendFirebaseMessage,
        subscribeMessages,
        deleteFirebaseMessages,
        getState,
        saveState,
        setFilters,
        setLocation,
        resetLocation,
        toggleLike,
        addMutualMatch,
        superLike,
        passProfile,
        resetPassed,
        getRelationshipStatus,
        sendChatRequest,
        acceptIncomingRequest,
        rejectIncomingRequest,
        simulateAcceptOutgoing,
        registerIncomingRequest,
        registerPeerContact,
        sendMessage,
        receiveReply,
        markChatRead,
        getUnreadCount,
        getPendingRequestCount,
        getTotalChatBadge,
        updateProfile,
        updateSettings,
        toggleTheme
    };
})();
