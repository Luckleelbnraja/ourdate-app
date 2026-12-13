/**
 * OurDate v3.1 — Firebase /vc_queue Auto-Match + PeerJS WebRTC + Mutual Love
 * Features:
 * - Real getUserMedia({ video: { facingMode }, audio: true })
 * - Graceful NotAllowedError / NotFoundError / NotReadableError handling
 * - Switch Camera (front/back) & clean track.stop() on skip/close/unload
 * - Automatic global matchmaking via Firebase /vc_queue/{ourdateId}
 * - Real-time Mutual Love via /vc_rooms/{roomId}/likes -> auto-unlocks chat.html
 * - Safe fallback to local demo partners when offline or solo testing
 */
window.OurDateVC = (function () {
    let localStream = null;
    let micEnabled = true;
    let camEnabled = true;
    let facingMode = "user";
    let currentPartner = null;
    let myLove = false;
    let partnerLove = false;
    let loveTimer = null;
    let peer = null;
    let myPeerId = null;
    let activeMediaCall = null;
    let activeDataConn = null;
    let activeRoomId = null;
    let queueListenerRef = null;
    let roomLikesRef = null;
    let usedIds = [];
    let isRealMatch = false;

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
        return "Kamera tidak tersedia. Menggunakan tampilan avatar sementara.";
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

        function cleanupRoomAndQueue() {
            if (loveTimer) { clearTimeout(loveTimer); loveTimer = null; }
            if (queueListenerRef) { queueListenerRef.off(); queueListenerRef = null; }
            if (roomLikesRef) { roomLikesRef.off(); roomLikesRef = null; }
            if (activeMediaCall) { activeMediaCall.close(); activeMediaCall = null; }
            if (activeDataConn) { activeDataConn.close(); activeDataConn = null; }
            if (db && user.id) {
                db.ref(`vc_queue/${user.id}`).remove().catch(() => {});
            }
            activeRoomId = null;
            isRealMatch = false;
            if (partnerVideo) {
                partnerVideo.srcObject = null;
                partnerVideo.classList.add("d-none");
            }
            partnerImg.classList.remove("d-none");
        }

        function triggerMutualLove() {
            if (!currentPartner) return;
            const targetId = currentPartner.id || currentPartner.ourDateId;

            if (isRealMatch) {
                OurDateStore.registerPeerContact({
                    id: targetId,
                    ourDateId: currentPartner.ourDateId || targetId,
                    name: currentPartner.name || targetId,
                    photo: currentPartner.photo || "./assets/images/date-logo.png",
                    status: "online",
                    statusLabel: "Online (VC Match)"
                });
            }

            OurDateStore.addMutualMatch(
                targetId,
                `Mutual Love dari Live VC! Seru banget tadi ngobrol bareng kamu, ${user.firstName} ❤️`
            );
            if (window.OurDateApp) OurDateApp.updateNavBadges();

            mutualPartnerName.textContent = currentPartner.name || targetId;
            mutualChatLink.href = `chat.html?user=${encodeURIComponent(targetId)}`;
            mutualOverlay.classList.add("show");
            if (window.OurDateApp) OurDateApp.showToast(`Mutual Love dengan ${currentPartner.name}! Terhubung di Chat.`, "success");
        }

        function attachRemoteStream(remoteStream, label) {
            if (!partnerVideo) return;
            partnerVideo.srcObject = remoteStream;
            partnerVideo.classList.remove("d-none");
            partnerImg.classList.add("d-none");
            if (label) {
                partnerName.textContent = label;
                partnerMeta.textContent = "Terhubung Live WebRTC";
            }
        }

        function subscribeRoomLikes(roomId) {
            if (!db || !roomId) return;
            if (roomLikesRef) roomLikesRef.off();
            roomLikesRef = db.ref(`vc_rooms/${roomId}/likes`);
            roomLikesRef.on("value", (snap) => {
                const likes = snap.val() || {};
                const partnerKey = currentPartner && (currentPartner.ourDateId || currentPartner.id);
                if (likes[user.id]) myLove = true;
                if (partnerKey && likes[partnerKey]) partnerLove = true;
                updateLoveBadges();
                if (myLove && partnerLove) triggerMutualLove();
            });
        }

        function pickDemoPartner() {
            myLove = false;
            partnerLove = false;
            isRealMatch = false;
            mutualOverlay.classList.remove("show");

            const pool = OurDateData.profiles || [];
            if (pool.length === 0) return;

            let candidates = pool.filter((p) => !usedIds.includes(p.id));
            if (candidates.length === 0) { usedIds = []; candidates = pool; }
            currentPartner = candidates[Math.floor(Math.random() * candidates.length)];
            usedIds.push(currentPartner.id);

            partnerImg.src = currentPartner.photo;
            partnerName.textContent = `${currentPartner.name}, ${currentPartner.age}`;
            partnerMeta.textContent = `${currentPartner.city}, ${currentPartner.country} · ${currentPartner.vcMood || "Online"}`;
            partnerGreeting.textContent = `"${currentPartner.vcGreeting || "Hai! Salam kenal ya!"}"`;
            updateLoveBadges();
        }

        function enterMatchedRoom(roomId, partnerObj, shouldCall) {
            activeRoomId = roomId;
            isRealMatch = true;
            myLove = false;
            partnerLove = false;
            mutualOverlay.classList.remove("show");
            currentPartner = {
                id: partnerObj.id,
                ourDateId: partnerObj.id,
                name: partnerObj.name || partnerObj.id,
                age: partnerObj.age || "",
                city: partnerObj.city || "Indonesia",
                photo: partnerObj.photo || "./assets/images/date-logo.png",
                peerId: partnerObj.peerId
            };

            partnerImg.src = currentPartner.photo;
            partnerName.textContent = currentPartner.age ? `${currentPartner.name}, ${currentPartner.age}` : currentPartner.name;
            partnerMeta.textContent = `${currentPartner.id} · Terhubung via Firebase Queue`;
            partnerGreeting.textContent = `"Terhubung secara langsung dengan ${currentPartner.name}!"`;
            if (peerStatus) peerStatus.textContent = `Match! (${currentPartner.id})`;
            updateLoveBadges();
            subscribeRoomLikes(roomId);

            if (shouldCall && peer && currentPartner.peerId) {
                activeMediaCall = peer.call(currentPartner.peerId, localStream || undefined);
                if (activeMediaCall) {
                    activeMediaCall.on("stream", (remoteStream) => {
                        attachRemoteStream(remoteStream, currentPartner.name);
                    });
                }
            }
        }

        function startFirebaseQueueSearch() {
            cleanupRoomAndQueue();
            myLove = false;
            partnerLove = false;
            mutualOverlay.classList.remove("show");
            updateLoveBadges();

            if (!db) {
                if (peerStatus) peerStatus.textContent = "Offline — Mode Demo";
                pickDemoPartner();
                return;
            }

            if (peerStatus) peerStatus.textContent = "Mencari partner global...";
            const myEntry = {
                id: user.id,
                name: user.name,
                age: user.age,
                city: user.city,
                photo: (user.avatar && user.avatar.length < 200000) ? user.avatar : "./assets/images/date-logo.png",
                peerId: myPeerId || `ourdate-vc-${user.id.toLowerCase()}`,
                ts: Date.now()
            };

            const queueRef = db.ref("vc_queue");
            queueRef.once("value").then((snap) => {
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
                    if (peerStatus) peerStatus.textContent = `Menunggu di antrean (${user.id})...`;
                    partnerMeta.textContent = "Menunggu partner lain membuka Live VC...";
                    partnerGreeting.textContent = `"Kamu sudah masuk antrean global. Tunggu sebentar atau klik Skip untuk demo."`;

                    // Listen for someone creating a room with us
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
                pickDemoPartner();
            });
        }

        async function startCamera() {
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
                    audio: true
                });
                localStream.getAudioTracks().forEach((t) => { t.enabled = micEnabled; });
                localStream.getVideoTracks().forEach((t) => { t.enabled = camEnabled; });
                localVideo.srcObject = localStream;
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
        }

        function initPeer() {
            if (!window.Peer || !peerStatus) return;
            try {
                myPeerId = `ourdate-vc-${user.id.toLowerCase()}`;
                peer = new Peer(myPeerId);
                peer.on("open", () => {
                    peerStatus.textContent = db ? `Antrean Online Siap (${user.id})` : `P2P Siap (${user.id})`;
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
                peer.on("call", (call) => {
                    activeMediaCall = call;
                    call.answer(localStream || undefined);
                    call.on("stream", (remoteStream) => {
                        attachRemoteStream(remoteStream, currentPartner ? currentPartner.name : call.peer.replace("ourdate-vc-", "").toUpperCase());
                    });
                });
                peer.on("error", () => {
                    if (!activeRoomId) peerStatus.textContent = db ? "Firebase Queue Siap" : "Mode Demo Lokal";
                });
            } catch (e) {
                peerStatus.textContent = "Mode Demo Lokal";
            }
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

        if (btnStart) {
            btnStart.addEventListener("click", startFirebaseQueueSearch);
        }

        btnLove.addEventListener("click", () => {
            if (!currentPartner || myLove) return;
            myLove = true;
            updateLoveBadges();

            if (isRealMatch && db && activeRoomId) {
                db.ref(`vc_rooms/${activeRoomId}/likes/${user.id}`).set(true).catch(() => {});
                return;
            }
            if (activeDataConn && activeDataConn.open) {
                activeDataConn.send({ type: "vc_love" });
                if (partnerLove) triggerMutualLove();
                return;
            }

            loveTimer = setTimeout(() => {
                partnerLove = true;
                updateLoveBadges();
                triggerMutualLove();
            }, 1300);
        });

        btnNext.addEventListener("click", () => {
            cleanupRoomAndQueue();
            pickDemoPartner();
            if (window.OurDateApp) OurDateApp.showToast("Partner berikutnya ditampilkan.");
        });

        btnContinue.addEventListener("click", startFirebaseQueueSearch);

        startCamera();
        pickDemoPartner();
        initPeer();

        window.addEventListener("beforeunload", () => {
            cleanupRoomAndQueue();
            stopStream();
            if (peer) peer.destroy();
        });
    }

    return {
        initPage,
        describeMediaError,
        stopStream
    };
})();
