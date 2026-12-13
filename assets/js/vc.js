/**
 * OurDate v3.1 — Real-User-Only Firebase /vc_queue Auto-Match + PeerJS WebRTC
 * - NO dummy fallback profiles
 * - Real getUserMedia({ video: { facingMode }, audio: true })
 * - Clean track.stop() on skip, hangup, and page exit
 * - Automatic global matchmaking via Firebase /vc_queue/{ourdateId}
 * - Mutual Love via /vc_rooms/{roomId}/likes -> auto-adds partner to Chat
 */
window.OurDateVC = (function () {
    const PEER_OPTIONS = {
        config: {
            iceServers: [
                { urls: "stun:stun.l.google.com:19302" },
                { urls: "stun:stun1.l.google.com:19302" },
                { urls: "stun:stun2.l.google.com:19302" },
                { urls: "stun:stun.services.mozilla.com" },
                {
                    urls: "turn:openrelay.metered.ca:80",
                    username: "openrelayproject",
                    credential: "openrelayproject"
                },
                {
                    urls: "turn:openrelay.metered.ca:443",
                    username: "openrelayproject",
                    credential: "openrelayproject"
                },
                {
                    urls: "turn:openrelay.metered.ca:443?transport=tcp",
                    username: "openrelayproject",
                    credential: "openrelayproject"
                }
            ]
        }
    };

    let localStream = null;
    let micEnabled = true;
    let camEnabled = true;
    let facingMode = "user";
    let currentPartner = null;
    let myLove = false;
    let partnerLove = false;
    let peer = null;
    let peerReadyPromise = null;
    let cameraReadyPromise = null;
    let myPeerId = null;
    let activeMediaCall = null;
    let activeDataConn = null;
    let activeRoomId = null;
    let queueListenerRef = null;
    let roomLikesRef = null;

    function describeMediaError(err) {
        const name = err && err.name ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
            return "Izin kamera/mikrofon ditolak browser. Aktifkan izin di address bar lalu klik Aktifkan Kamera.";
        }
        if (name === "NotFoundError" || name === "DevicesNotFoundError") {
            return "Tidak ada webcam/mikrofon yang terdeteksi di perangkat ini.";
        }
        if (name === "NotReadableError" || name === "TrackStartError") {
            return "Kamera sedang dipakai oleh aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.";
        }
        return "Kamera tidak tersedia.";
    }

    function stopStream() {
        if (localStream) {
            localStream.getTracks().forEach((t) => t.stop());
            localStream = null;
        }
    }

    function initPage() {
        const partnerImg = document.getElementById("vcPartnerImg");
        if (!partnerImg) return;

        const partnerVideo = document.getElementById("vcPartnerVideo");
        const localVideo = document.getElementById("vcLocalVideo");
        const localFallback = document.getElementById("vcLocalFallback");
        const camStatus = document.getElementById("vcCamStatus");
        const retryCamBtn = document.getElementById("vcRetryCamBtn");
        const partnerName = document.getElementById("vcPartnerName");
        const partnerMeta = document.getElementById("vcPartnerMeta");
        const partnerGreeting = document.getElementById("vcPartnerGreeting");
        const myLoveBadge = document.getElementById("vcMyLoveBadge");
        const partnerLoveBadge = document.getElementById("vcPartnerLoveBadge");
        const mutualOverlay = document.getElementById("vcMutualOverlay");
        const mutualPartnerName = document.getElementById("vcMutualPartnerName");
        const mutualChatLink = document.getElementById("vcMutualChatLink");
        const btnStart = document.getElementById("vcBtnStartQueue");
        const btnNext = document.getElementById("vcBtnNext");
        const btnMic = document.getElementById("vcBtnMic");
        const btnCam = document.getElementById("vcBtnCam");
        const btnSwitch = document.getElementById("vcBtnSwitch");
        const btnLove = document.getElementById("vcBtnLove");
        const btnContinue = document.getElementById("vcMutualContinue");
        const peerStatus = document.getElementById("vcPeerStatus");

        const user = OurDateStore.getSession();
        const db = OurDateStore.getDb();

        function updateLoveBadges() {
            myLoveBadge.className = `vc-love-pill ${myLove ? "active" : ""}`;
            myLoveBadge.innerHTML = `<i class="bi bi-heart${myLove ? "-fill" : ""} me-1"></i> Kamu ${myLove ? "❤️" : ""}`;

            partnerLoveBadge.className = `vc-love-pill ${partnerLove ? "active" : ""}`;
            partnerLoveBadge.innerHTML = `<i class="bi bi-heart${partnerLove ? "-fill" : ""} me-1"></i> Partner ${partnerLove ? "❤️" : ""}`;

            btnLove.classList.toggle("active", myLove);
        }

        function setWaitingUI(statusMsg, subMsg) {
            currentPartner = null;
            myLove = false;
            partnerLove = false;
            mutualOverlay.classList.remove("show");
            partnerImg.src = "./assets/images/date-logo.png";
            partnerImg.classList.remove("d-none");
            if (partnerVideo) {
                partnerVideo.srcObject = null;
                partnerVideo.classList.add("d-none");
            }
            partnerName.textContent = statusMsg || "Menunggu Partner Asli...";
            partnerMeta.textContent = subMsg || "Belum ada user lain di antrean /vc_queue";
            partnerGreeting.textContent = "Klik \"Mulai Cari Partner\" untuk masuk ke antrean Live VC global.";
            updateLoveBadges();
        }

        function cleanupRoomAndQueue() {
            if (queueListenerRef) { queueListenerRef.off(); queueListenerRef = null; }
            if (roomLikesRef) { roomLikesRef.off(); roomLikesRef = null; }
            if (activeMediaCall) { activeMediaCall.close(); activeMediaCall = null; }
            if (activeDataConn) { activeDataConn.close(); activeDataConn = null; }
            if (db && user.id) {
                db.ref(`vc_queue/${user.id}`).remove().catch(() => {});
            }
            activeRoomId = null;
            if (partnerVideo) {
                partnerVideo.srcObject = null;
                partnerVideo.classList.add("d-none");
            }
            partnerImg.classList.remove("d-none");
        }

        function triggerMutualLove() {
            if (!currentPartner) return;
            const targetId = currentPartner.id;

            OurDateStore.registerPeerContact({
                id: targetId,
                ourDateId: targetId,
                name: currentPartner.name || targetId,
                photo: currentPartner.photo || "./assets/images/date-logo.png",
                status: "online",
                statusLabel: "Online (VC Match)",
                isRemote: true
            });

            OurDateStore.addMutualMatch(
                targetId,
                `Mutual Love dari Live VC! Senang banget bisa terhubung, ${user.firstName} ❤️`
            );
            if (window.OurDateApp) OurDateApp.updateNavBadges();

            mutualPartnerName.textContent = currentPartner.name || targetId;
            mutualChatLink.href = `chat.html?user=${encodeURIComponent(targetId)}`;
            mutualOverlay.classList.add("show");
            if (window.OurDateApp) OurDateApp.showToast(`Mutual Love dengan ${currentPartner.name}! Terhubung di Chat.`, "success");
        }

        function attachRemoteStream(remoteStream, label) {
            if (!partnerVideo || !remoteStream) return;
            partnerVideo.srcObject = remoteStream;
            partnerVideo.muted = false;
            partnerVideo.volume = 1;
            partnerVideo.setAttribute("playsinline", "true");
            partnerVideo.classList.remove("d-none");
            partnerImg.classList.add("d-none");
            const playPromise = partnerVideo.play();
            if (playPromise && typeof playPromise.catch === "function") {
                playPromise.catch(() => {
                    if (window.OurDateApp) OurDateApp.showToast("Ketuk layar video partner untuk memutar suara.", "warning");
                });
            }
            if (label) {
                partnerName.textContent = label;
                partnerMeta.textContent = "Terhubung Live WebRTC (Video & Suara Aktif)";
            }
        }

        function monitorMediaCall(call, label) {
            if (!call) return;
            call.on("stream", (remoteStream) => {
                attachRemoteStream(remoteStream, label);
            });
            call.on("error", () => {
                if (peerStatus) peerStatus.textContent = "Koneksi media terputus";
            });
            call.on("close", () => {
                if (partnerVideo) {
                    partnerVideo.srcObject = null;
                    partnerVideo.classList.add("d-none");
                }
                partnerImg.classList.remove("d-none");
            });
            if (call.peerConnection) {
                call.peerConnection.oniceconnectionstatechange = () => {
                    const st = call.peerConnection.iceConnectionState;
                    if (st === "connected" || st === "completed") {
                        if (peerStatus) peerStatus.textContent = `Live Media (${label || "OK"})`;
                    } else if (st === "failed" || st === "disconnected") {
                        if (peerStatus) peerStatus.textContent = "Jaringan WebRTC terputus — coba Skip/Next";
                    }
                };
            }
        }

        function subscribeRoomLikes(roomId) {
            if (!db || !roomId) return;
            if (roomLikesRef) roomLikesRef.off();
            roomLikesRef = db.ref(`vc_rooms/${roomId}/likes`);
            roomLikesRef.on("value", (snap) => {
                const likes = snap.val() || {};
                if (likes[user.id]) myLove = true;
                if (currentPartner && likes[currentPartner.id]) partnerLove = true;
                updateLoveBadges();
                if (myLove && partnerLove) triggerMutualLove();
            });
        }

        async function enterMatchedRoom(roomId, partnerObj, shouldCall) {
            activeRoomId = roomId;
            myLove = false;
            partnerLove = false;
            mutualOverlay.classList.remove("show");
            currentPartner = {
                id: partnerObj.id,
                ourDateId: partnerObj.id,
                name: partnerObj.name || partnerObj.id,
                age: partnerObj.age || "",
                city: partnerObj.city || "",
                photo: partnerObj.photo || "./assets/images/date-logo.png",
                peerId: partnerObj.peerId
            };

            partnerImg.src = currentPartner.photo;
            partnerName.textContent = currentPartner.age ? `${currentPartner.name}, ${currentPartner.age}` : currentPartner.name;
            partnerMeta.textContent = `${currentPartner.id} · Menghubungkan video & suara...`;
            partnerGreeting.textContent = "Keduanya bisa menekan tombol Love ❤️ untuk membuka Chat otomatis.";
            if (peerStatus) peerStatus.textContent = `Menghubungkan: ${currentPartner.id}`;
            updateLoveBadges();
            subscribeRoomLikes(roomId);

            // Wait for local camera + peer open so stream never gets sent as undefined
            if (cameraReadyPromise) await cameraReadyPromise;
            if (!localStream) await startCamera();
            if (peerReadyPromise) await peerReadyPromise;

            if (shouldCall && peer && currentPartner.peerId && localStream) {
                activeMediaCall = peer.call(currentPartner.peerId, localStream);
                monitorMediaCall(activeMediaCall, currentPartner.name);
            }
        }

        function startFirebaseQueueSearch() {
            cleanupRoomAndQueue();

            if (!db) {
                if (peerStatus) peerStatus.textContent = "Offline";
                setWaitingUI("Firebase Tidak Terhubung", "Periksa koneksi internet untuk masuk ke antrean Live VC.");
                return;
            }

            if (peerStatus) peerStatus.textContent = "Mencari partner di /vc_queue...";
            setWaitingUI("Mencari Partner...", "Memeriksa antrean global Firebase /vc_queue");

            const myEntry = {
                id: user.id,
                name: user.name,
                age: user.age,
                city: user.city,
                photo: (user.avatar && user.avatar.length < 200000) ? user.avatar : "./assets/images/date-logo.png",
                peerId: myPeerId || `ourdate-vc-${user.id.toLowerCase()}`,
                ts: Date.now()
            };

            db.ref("vc_queue").once("value").then((snap) => {
                const waiting = snap.val() || {};
                const others = Object.values(waiting).filter((u) => u && u.id && u.id !== user.id);

                if (others.length > 0) {
                    const target = others.sort((a, b) => (a.ts || 0) - (b.ts || 0))[0];
                    const roomId = OurDateStore.getPairId(user.id, target.id);
                    db.ref(`vc_queue/${target.id}`).remove().catch(() => {});
                    db.ref(`vc_queue/${user.id}`).remove().catch(() => {});
                    db.ref(`vc_rooms/${roomId}`).set({
                        roomId,
                        users: { [user.id]: myEntry, [target.id]: target },
                        likes: {},
                        createdAt: Date.now()
                    }).catch(() => {});
                    enterMatchedRoom(roomId, target, true);
                    if (window.OurDateApp) OurDateApp.showToast(`Terhubung dengan ${target.name}!`, "success");
                } else {
                    const myRef = db.ref(`vc_queue/${user.id}`);
                    myRef.set(myEntry).catch(() => {});
                    try { myRef.onDisconnect().remove(); } catch (e) {}

                    if (peerStatus) peerStatus.textContent = `Di antrean (${user.id})`;
                    setWaitingUI("Menunggu Partner Asli...", "Buka vc.html di perangkat/tab lain dengan akun berbeda lalu klik Mulai Cari Partner.");

                    queueListenerRef = db.ref("vc_rooms").orderByChild("createdAt").startAt(Date.now() - 5000);
                    queueListenerRef.on("child_added", (roomSnap) => {
                        const room = roomSnap.val();
                        if (!room || !room.users || !room.users[user.id]) return;
                        const partnerId = Object.keys(room.users).find((id) => id !== user.id);
                        if (!partnerId) return;
                        if (queueListenerRef) { queueListenerRef.off(); queueListenerRef = null; }
                        db.ref(`vc_queue/${user.id}`).remove().catch(() => {});
                        enterMatchedRoom(room.roomId, room.users[partnerId], false);
                        if (window.OurDateApp) OurDateApp.showToast(`Partner ditemukan: ${room.users[partnerId].name}!`, "success");
                    });
                }
            }).catch(() => {
                setWaitingUI("Gagal Membaca Antrean", "Coba ulangi beberapa saat lagi.");
            });
        }

        function startCamera() {
            cameraReadyPromise = (async () => {
                stopStream();
                if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                    localVideo.classList.add("d-none");
                    localFallback.classList.remove("d-none");
                    camStatus.textContent = "Browser tidak mendukung getUserMedia.";
                    return;
                }
                try {
                    camStatus.textContent = "Meminta izin kamera & mikrofon...";
                    localStream = await navigator.mediaDevices.getUserMedia({
                        video: { facingMode },
                        audio: { echoCancellation: true, noiseSuppression: true }
                    });
                    localStream.getAudioTracks().forEach((t) => { t.enabled = micEnabled; });
                    localStream.getVideoTracks().forEach((t) => { t.enabled = camEnabled; });
                    localVideo.srcObject = localStream;
                    localVideo.muted = true;
                    localVideo.setAttribute("playsinline", "true");
                    localVideo.play().catch(() => {});
                    localVideo.classList.toggle("d-none", !camEnabled);
                    localFallback.classList.toggle("d-none", camEnabled);
                    camStatus.textContent = "Kamera & mikrofon aktif";
                    if (retryCamBtn) retryCamBtn.classList.add("d-none");
                } catch (err) {
                    localVideo.classList.add("d-none");
                    localFallback.classList.remove("d-none");
                    camStatus.textContent = describeMediaError(err);
                    if (retryCamBtn) retryCamBtn.classList.remove("d-none");
                }
            })();
            return cameraReadyPromise;
        }

        function initPeer() {
            if (!window.Peer || !peerStatus) return;
            peerReadyPromise = new Promise((resolve) => {
                try {
                    myPeerId = `ourdate-vc-${user.id.toLowerCase()}`;
                    peer = new Peer(myPeerId, PEER_OPTIONS);
                    peer.on("open", () => {
                        peerStatus.textContent = db ? `Antrean Siap (${user.username})` : "Offline";
                        resolve();
                    });
                    peer.on("connection", (conn) => {
                        activeDataConn = conn;
                        conn.on("data", (payload) => {
                            if (payload && payload.type === "vc_love") {
                                partnerLove = true;
                                updateLoveBadges();
                                if (myLove) triggerMutualLove();
                            }
                        });
                    });
                    peer.on("call", async (call) => {
                        activeMediaCall = call;
                        if (cameraReadyPromise) await cameraReadyPromise;
                        if (!localStream) await startCamera();
                        call.answer(localStream || undefined);
                        monitorMediaCall(call, currentPartner ? currentPartner.name : call.peer.replace("ourdate-vc-", ""));
                    });
                    peer.on("error", () => {
                        if (!activeRoomId) peerStatus.textContent = db ? "Antrean Siap" : "Offline";
                        resolve();
                    });
                } catch (e) {
                    peerStatus.textContent = "Offline";
                    resolve();
                }
            });
        }

        btnMic.addEventListener("click", () => {
            micEnabled = !micEnabled;
            if (localStream) localStream.getAudioTracks().forEach((t) => { t.enabled = micEnabled; });
            btnMic.classList.toggle("muted", !micEnabled);
            btnMic.innerHTML = `<i class="bi bi-mic${micEnabled ? "-fill" : "-mute-fill"}"></i>`;
            if (window.OurDateApp) OurDateApp.showToast(micEnabled ? "Mikrofon aktif" : "Mikrofon dibisukan");
        });

        btnCam.addEventListener("click", () => {
            camEnabled = !camEnabled;
            if (localStream) {
                localStream.getVideoTracks().forEach((t) => { t.enabled = camEnabled; });
                localVideo.classList.toggle("d-none", !camEnabled);
                localFallback.classList.toggle("d-none", camEnabled);
            }
            btnCam.classList.toggle("muted", !camEnabled);
            btnCam.innerHTML = `<i class="bi bi-camera-video${camEnabled ? "-fill" : "-off-fill"}"></i>`;
        });

        if (btnSwitch) {
            btnSwitch.addEventListener("click", async () => {
                facingMode = facingMode === "user" ? "environment" : "user";
                await startCamera();
                if (window.OurDateApp) OurDateApp.showToast(facingMode === "user" ? "Kamera depan aktif" : "Kamera belakang aktif");
            });
        }

        if (retryCamBtn) retryCamBtn.addEventListener("click", startCamera);
        if (btnStart) btnStart.addEventListener("click", startFirebaseQueueSearch);

        btnLove.addEventListener("click", () => {
            if (!currentPartner) {
                if (window.OurDateApp) OurDateApp.showToast("Belum ada partner terhubung. Klik Mulai Cari Partner dulu.", "warning");
                return;
            }
            if (myLove) return;
            myLove = true;
            updateLoveBadges();

            if (db && activeRoomId) {
                db.ref(`vc_rooms/${activeRoomId}/likes/${user.id}`).set(true).catch(() => {});
                return;
            }
            if (activeDataConn && activeDataConn.open) {
                activeDataConn.send({ type: "vc_love" });
                if (partnerLove) triggerMutualLove();
            }
        });

        btnNext.addEventListener("click", () => {
            startFirebaseQueueSearch();
        });

        btnContinue.addEventListener("click", startFirebaseQueueSearch);

        setWaitingUI();
        startCamera();
        initPeer();

        window.addEventListener("beforeunload", () => {
            cleanupRoomAndQueue();
            stopStream();
            if (peer) peer.destroy();
        });
    }

    return {
        PEER_OPTIONS,
        initPage,
        describeMediaError,
        stopStream
    };
})();
