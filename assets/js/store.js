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

    function normalizeAccount(acc) {
        const name = (acc.name || `${acc.firstName || ""} ${acc.lastName || ""}`.trim() || "Raka Pratama").trim();
        const parts = name.split(/\s+/);
        const rawUser = (acc.username || "").trim().replace(/^@+/, "");
        const cleanUser = rawUser || name.toLowerCase().replace(/[^a-z0-9.]/g, "") || "ourdate.user";
        return {
            id: (acc.id || acc.ourDateId || DEFAULT_DEMO_ACCOUNT.id).toUpperCase(),
            ourDateId: (acc.id || acc.ourDateId || DEFAULT_DEMO_ACCOUNT.id).toUpperCase(),
            name,
            firstName: parts[0] || "Raka",
            lastName: parts.slice(1).join(" "),
            username: `@${cleanUser}`,
            gender: acc.gender === "wanita" ? "wanita" : "pria",
            age: Number(acc.age) || 24,
            city: (acc.city || "Manado").trim(),
            job: acc.job || "Member OurDate",
            bio: acc.bio || "Baru bergabung di OurDate! Salam kenal semuanya.",
            interests: Array.isArray(acc.interests) ? acc.interests : ["Kopi", "Musik", "Traveling"],
            avatar: acc.avatar || "./assets/images/date-logo.png",
            password: acc.password || ""
        };
    }

    function generateOurDateId() {
        const accounts = getAccounts();
        for (let i = 0; i < 20; i++) {
            const candidate = `OD-${Math.floor(1000 + Math.random() * 9000)}`;
            if (!accounts.some((a) => a.id === candidate)) return candidate;
        }
        return `OD-${Date.now().toString().slice(-4)}`;
    }

    function getAccounts() {
        let list = safeRead(ACCOUNTS_KEY, null);
        if (!Array.isArray(list) || list.length === 0) {
            list = [normalizeAccount(DEFAULT_DEMO_ACCOUNT)];
            safeWrite(ACCOUNTS_KEY, list);
            return list;
        }
        const normalized = list.map(normalizeAccount);
        if (!normalized.some((a) => a.id === DEFAULT_DEMO_ACCOUNT.id)) {
            normalized.unshift(normalizeAccount(DEFAULT_DEMO_ACCOUNT));
            safeWrite(ACCOUNTS_KEY, normalized);
        }
        return normalized;
    }

    function saveAccounts(list) {
        safeWrite(ACCOUNTS_KEY, list.map(normalizeAccount));
    }

    function getSession() {
        let sess = safeRead(SESSION_KEY, null);
        if (!sess || !sess.id) {
            const demo = getAccounts().find((a) => a.id === DEFAULT_DEMO_ACCOUNT.id) || normalizeAccount(DEFAULT_DEMO_ACCOUNT);
            safeWrite(SESSION_KEY, demo);
            return demo;
        }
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
        return [String(idA || "").toUpperCase(), String(idB || "").toUpperCase()].sort().join("_");
    }

    function syncUserToFirebase(account) {
        const db = getDb();
        if (!db || !account || !account.id) return;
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
            avatar: (account.avatar && account.avatar.length < 200000) ? account.avatar : "./assets/images/date-logo.png",
            updatedAt: Date.now()
        };
        db.ref(`users/${account.id}`).set(safeUser).catch(() => {});
    }

    function initPresence(account) {
        const db = getDb();
        const user = account || getSession();
        if (!db || !user || !user.id) return;
        const ref = db.ref(`presence/${user.id}`);
        ref.set({
            id: user.id,
            name: user.name,
            peerId: `ourdate-${user.id.toLowerCase()}`,
            status: "online",
            lastSeen: Date.now()
        }).catch(() => {});
        try {
            ref.onDisconnect().remove();
        } catch (e) {}
    }

    function fetchPresenceById(accountId) {
        const db = getDb();
        if (!db || !accountId) return Promise.resolve(null);
        return db.ref(`presence/${String(accountId).toUpperCase()}`).once("value")
            .then((snap) => snap.val() || null)
            .catch(() => null);
    }

    function removePresence(accountId) {
        const db = getDb();
        if (!db || !accountId) return;
        db.ref(`presence/${String(accountId).toUpperCase()}`).remove().catch(() => {});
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
        return db.ref(`users/${String(id).toUpperCase()}`).once("value")
            .then((snap) => snap.val() || null)
            .catch(() => null);
    }

    function sendFirebaseRequest(targetOurDateId, senderUser, message) {
        const db = getDb();
        if (!db || !targetOurDateId || !senderUser) return;
        db.ref(`requests/${String(targetOurDateId).toUpperCase()}/${senderUser.id}`).set({
            id: senderUser.id,
            ourDateId: senderUser.id,
            name: senderUser.name,
            username: senderUser.username,
            photo: (senderUser.avatar && senderUser.avatar.length < 200000) ? senderUser.avatar : "./assets/images/date-logo.png",
            message: message || `Hai! ${senderUser.name} ingin terhubung dengan kamu di OurDate.`,
            time: formatTimeNow(),
            ts: Date.now()
        }).catch(() => {});
    }

    function removeFirebaseRequest(ownerId, senderId) {
        const db = getDb();
        if (!db || !ownerId || !senderId) return;
        db.ref(`requests/${String(ownerId).toUpperCase()}/${String(senderId).toUpperCase()}`).remove().catch(() => {});
    }

    function subscribeRequests(ownerId, onChange) {
        const db = getDb();
        if (!db || !ownerId) return () => {};
        const ref = db.ref(`requests/${String(ownerId).toUpperCase()}`);
        const handler = (snap) => {
            const val = snap.val() || {};
            onChange(Object.values(val));
        };
        ref.on("value", handler);
        return () => ref.off("value", handler);
    }

    function sendFirebaseMessage(pairId, senderId, text) {
        const db = getDb();
        if (!db || !pairId || !text) return;
        db.ref(`chats/${pairId}/messages`).push({
            senderId: String(senderId).toUpperCase(),
            text: text.trim(),
            time: formatTimeNow(),
            ts: Date.now()
        }).catch(() => {});
    }

    function subscribeMessages(pairId, onMessages) {
        const db = getDb();
        if (!db || !pairId) return () => {};
        const ref = db.ref(`chats/${pairId}/messages`).limitToLast(100);
        const handler = (snap) => {
            const val = snap.val() || {};
            const list = Object.values(val).sort((a, b) => (a.ts || 0) - (b.ts || 0));
            onMessages(list);
        };
        ref.on("value", handler);
        return () => ref.off("value", handler);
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

    function createDefaultState(userObj) {
        const data = window.OurDateData || { initialChats: {}, defaultCoords: null };
        const user = userObj || getSession();
        return {
            location: data.defaultCoords ? Object.assign({}, data.defaultCoords) : {
                lat: 1.4748,
                lng: 124.8421,
                label: "Manado (Default)",
                source: "fallback"
            },
            likedIds: ["putri", "rina"],
            passedIds: [],
            superLikedIds: [],
            matches: ["putri", "rina"],
            incomingRequests: [
                {
                    id: "sinta",
                    name: "Sinta Dewi",
                    ourDateId: "OD-5519",
                    photo: "./assets/images/sinta.jpg",
                    message: "Hai! Boleh kenalan? Aku lihat minat kita sama di musik & kopi 😊",
                    time: "Baru saja"
                }
            ],
            outgoingRequests: [],
            chats: JSON.parse(JSON.stringify(data.initialChats || {})),
            unreadCounts: {
                putri: 1,
                rina: 1
            },
            peerContacts: {},
            filters: {
                maxDistanceKm: 50,
                targetGender: smartTargetGender(user.gender)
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

    // ---- Accounts & Auth ----
    function registerAccount(info) {
        const accounts = getAccounts();
        const newAcc = normalizeAccount({
            id: info.id || generateOurDateId(),
            name: info.name,
            username: info.username,
            gender: info.gender || "pria",
            age: info.age,
            city: info.city,
            password: info.password || "",
            bio: info.bio || "Baru bergabung di OurDate! Salam kenal semuanya.",
            avatar: "./assets/images/date-logo.png"
        });

        const existingIdx = accounts.findIndex((a) => a.id === newAcc.id);
        if (existingIdx >= 0) accounts[existingIdx] = newAcc;
        else accounts.push(newAcc);

        saveAccounts(accounts);
        setSession(newAcc);
        syncUserToFirebase(newAcc);
        initPresence(newAcc);

        // Set smart default target gender for this new account
        const st = getAppState();
        st.filters.targetGender = smartTargetGender(newAcc.gender);
        saveAppState(st);

        return newAcc;
    }

    async function loginWithCredentialsAsync(identifier, password) {
        const localRes = loginWithCredentials(identifier, password);
        if (localRes.ok) {
            syncUserToFirebase(localRes.account);
            initPresence(localRes.account);
            return localRes;
        }
        const raw = (identifier || "").trim().toUpperCase();
        if (raw.startsWith("OD-")) {
            const remote = await fetchFirebaseUserById(raw);
            if (remote && remote.id) {
                const norm = normalizeAccount(remote);
                const accounts = getAccounts();
                if (!accounts.some((a) => a.id === norm.id)) {
                    accounts.push(norm);
                    saveAccounts(accounts);
                }
                setSession(norm);
                initPresence(norm);
                return { ok: true, account: norm };
            }
        }
        return localRes;
    }

    function loginWithCredentials(identifier, password) {
        const needle = (identifier || "").trim().toLowerCase().replace(/^@+/, "");
        if (!needle) return { ok: false, error: "Masukkan Email, Username, atau OurDate ID." };

        const accounts = getAccounts();
        const found = accounts.find((a) =>
            a.id.toLowerCase() === needle ||
            a.username.toLowerCase().replace(/^@+/, "") === needle ||
            a.name.toLowerCase() === needle
        );

        if (!found) {
            return { ok: false, error: `Akun "${identifier.trim()}" tidak ditemukan. Pilih dari Daftar Akun Tersimpan atau daftar baru.` };
        }

        if (found.password && password && found.password !== password) {
            return { ok: false, error: "Kata sandi salah untuk akun ini." };
        }

        setSession(found);
        return { ok: true, account: found };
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
        if (!st.passedIds.includes(profileId)) st.passedIds.push(profileId);
        saveAppState(st);
        return getState();
    }

    function resetPassed() {
        const st = getAppState();
        st.passedIds = [];
        st.likedIds = [];
        saveAppState(st);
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
    function sendMessage(profileId, text) {
        const st = getAppState();
        if (!st.chats[profileId]) st.chats[profileId] = [];
        const msg = { sender: "me", text: text.trim(), time: formatTimeNow(), read: true };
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
        fetchPresenceById,
        removePresence,
        fetchFirebaseUsers,
        fetchFirebaseUserById,
        sendFirebaseRequest,
        removeFirebaseRequest,
        subscribeRequests,
        sendFirebaseMessage,
        subscribeMessages,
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
