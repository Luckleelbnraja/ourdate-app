/**
 * OurDate v3.2 — Native WebRTC + Firebase RTDB Signaling (Zero PeerJS Dependency!)
 * - Exports OurDateVC.createFirebaseCall() for BOTH Live VC (vc.html) and In-Chat Call/VC (chat.html)
 * - Uses native RTCPeerConnection + STUN/TURN ICE servers + Firebase RTDB SDP/ICE exchange
 * - Real getUserMedia({ video: { facingMode }, audio: { echoCancellation, noiseSuppression } })
 * - Clean track.stop() on skip, hangup, modal close, and page unload
 * - Mutual Love via /vc_rooms/{roomId}/likes -> auto-adds partner to Chat
 */
window.OurDateVC = (function () {
    const PEER_OPTIONS = {
        config: {
            iceServers: [
                { urls: "stun:stun.relay.metered.ca:80" },
                { urls: "stun:stun.l.google.com:19302" },
                {
                    urls: "turn:global.relay.metered.ca:80",
                    username: "e8de3f7f2871653a617a2099",
                    credential: "KL+1rRDikujNj667"
                },
                {
                    urls: "turn:global.relay.metered.ca:80?transport=tcp",
                    username: "e8de3f7f2871653a617a2099",
                    credential: "KL+1rRDikujNj667"
                },
                {
                    urls: "turn:global.relay.metered.ca:443",
                    username: "e8de3f7f2871653a617a2099",
                    credential: "KL+1rRDikujNj667"
                },
                {
                    urls: "turns:global.relay.metered.ca:443?transport=tcp",
                    username: "e8de3f7f2871653a617a2099",
                    credential: "KL+1rRDikujNj667"
                }
            ]
        }
    };

    /**
     * Native WebRTC session signaled directly via Firebase Realtime Database.
     */
    function createFirebaseCall({ db, signalPath, localStream, isCaller, onRemoteStream, onState, onClose }) {
        if (!db || !signalPath || !window.RTCPeerConnection) {
            if (onState) onState("WebRTC/Firebase tidak tersedia");
            return { close: () => {} };
        }

        const rootRef = db.ref(signalPath);
        const offerRef = rootRef.child("offer");
        const answerRef = rootRef.child("answer");
        const myCandRef = rootRef.child(isCaller ? "callerCandidates" : "calleeCandidates");
        const remoteCandRef = rootRef.child(isCaller ? "calleeCandidates" : "callerCandidates");

        let closed = false;
        const pc = new RTCPeerConnection(PEER_OPTIONS.config);
        const remoteStream = new MediaStream();
        const pendingCandidates = [];

        if (localStream) {
            localStream.getTracks().forEach((track) => {
                pc.addTrack(track, localStream);
            });
        }

        pc.ontrack = (event) => {
            if (event.streams && event.streams[0]) {
                event.streams[0].getTracks().forEach((t) => {
                    if (!remoteStream.getTracks().some((ex) => ex.id === t.id)) {
                        remoteStream.addTrack(t);
                    }
                });
            } else if (event.track) {
                if (!remoteStream.getTracks().some((ex) => ex.id === event.track.id)) {
                    remoteStream.addTrack(event.track);
                }
            }
            if (onRemoteStream) onRemoteStream(remoteStream);
        };

        pc.onicecandidate = (event) => {
            if (event.candidate && !closed) {
                myCandRef.push(event.candidate.toJSON()).catch(() => {});
            }
        };

        pc.oniceconnectionstatechange = () => {
            const st = pc.iceConnectionState;
            if (st === "connected" || st === "completed") {
                if (onState) onState("Terhubung Live (Video & Suara Aktif)");
            } else if (st === "checking") {
                if (onState) onState("Menyambungkan jaringan...");
            } else if (st === "disconnected") {
                if (onState) onState("Koneksi sempat terputus...");
            } else if (st === "failed") {
                if (onState) onState("Koneksi gagal (jaringan NAT ketat). Coba ulangi.");
            }
        };

        async function flushPendingCandidates() {
            while (pendingCandidates.length > 0) {
                const c = pendingCandidates.shift();
                try {
                    await pc.addIceCandidate(new RTCIceCandidate(c));
                } catch (e) {}
            }
        }

        const candHandler = (snap) => {
            const c = snap.val();
            if (!c || closed) return;
            if (pc.remoteDescription && pc.remoteDescription.type) {
                pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
            } else {
                pendingCandidates.push(c);
            }
        };

        remoteCandRef.on("child_added", candHandler);

        let offerHandler = null;
        let answerHandler = null;

        async function start() {
            try {
                if (isCaller) {
                    if (onState) onState("Membuat koneksi WebRTC...");
                    // Clear stale answer & candidates only (non-blocking) before overwriting offer
                    answerRef.remove().catch(() => {});
                    rootRef.child("callerCandidates").remove().catch(() => {});
                    rootRef.child("calleeCandidates").remove().catch(() => {});
                    const offer = await pc.createOffer({
                        offerToReceiveAudio: true,
                        offerToReceiveVideo: true
                    });
                    await pc.setLocalDescription(offer);
                    await offerRef.set({ type: offer.type, sdp: offer.sdp, ts: Date.now() });
                    if (onState) onState("Menunggu partner menjawab...");

                    answerHandler = async (snap) => {
                        const ans = snap.val();
                        if (!ans || closed || pc.currentRemoteDescription) return;
                        try {
                            await pc.setRemoteDescription(new RTCSessionDescription(ans));
                            await flushPendingCandidates();
                        } catch (e) {}
                    };
                    answerRef.on("value", answerHandler);
                } else {
                    if (onState) onState("Menunggu sinyal dari partner...");
                    offerHandler = async (snap) => {
                        const offer = snap.val();
                        if (!offer || closed || pc.currentRemoteDescription) return;
                        try {
                            if (onState) onState("Offer diterima, membuat jawaban...");
                            await pc.setRemoteDescription(new RTCSessionDescription(offer));
                            await flushPendingCandidates();
                            const answer = await pc.createAnswer();
                            await pc.setLocalDescription(answer);
                            await answerRef.set({ type: answer.type, sdp: answer.sdp, ts: Date.now() });
                            if (onState) onState("Menyambungkan media...");
                        } catch (e) {
                            if (onState) onState(`Gagal jawab: ${e && e.message ? e.message : e}`);
                        }
                    };
                    offerRef.on("value", offerHandler);
                }
            } catch (err) {
                if (onState) onState("Gagal memulai WebRTC");
            }
        }

        start();

        function close(cleanRemote) {
            if (closed) return;
            closed = true;
            try { remoteCandRef.off("child_added", candHandler); } catch (e) {}
            try { if (offerHandler) offerRef.off("value", offerHandler); } catch (e) {}
            try { if (answerHandler) answerRef.off("value", answerHandler); } catch (e) {}
            try { pc.close(); } catch (e) {}
            if (cleanRemote) {
                rootRef.remove().catch(() => {});
            }
            if (onClose) onClose();
        }

        return { pc, close };
    }

    // ---- Live VC Page (vc.html) ----
    let localStream = null;
    let micEnabled = true;
    let camEnabled = true;
    let facingMode = "user";
    let currentPartner = null;
    let myLove = false;
    let partnerLove = false;
    let cameraReadyPromise = null;
    let activeRtcSession = null;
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

    function setVideoMirror(videoEl, mirrored) {
        if (!videoEl) return;
        videoEl.classList.toggle("od-mirror", !!mirrored);
        videoEl.classList.toggle("od-no-mirror", !mirrored);
    }

    /**
     * Makes a floating PiP element draggable with Pointer Events & snap-to-corner.
     * Distinguishes drag (> 8px) from tap (<= 8px).
     */
    function makeDraggablePip(el, options) {
        if (!el) return { reset: () => {} };
        const opts = options || {};
        const DRAG_THRESHOLD = 8;
        const margin = opts.margin || 12;

        el.classList.add("od-pip-draggable");

        let dragging = false;
        let moved = false;
        let startX = 0;
        let startY = 0;
        let originLeft = 0;
        let originTop = 0;
        let pointerId = null;

        function getBounds() {
            const w = el.offsetWidth || 100;
            const h = el.offsetHeight || 140;
            const topInset = typeof opts.topInset === "number" ? opts.topInset : 64;
            const bottomInset = typeof opts.bottomInset === "number" ? opts.bottomInset : 112;
            const minX = margin;
            const maxX = Math.max(minX, window.innerWidth - w - margin);
            const minY = topInset;
            const maxY = Math.max(minY, window.innerHeight - h - bottomInset);
            return { minX, maxX, minY, maxY, w, h };
        }

        function reset() {
            el.classList.remove("od-pip-snap");
            el.style.left = "";
            el.style.top = "";
            el.style.right = "";
            el.style.bottom = "";
        }

        el.addEventListener("pointerdown", (e) => {
            if (opts.isEnabled && !opts.isEnabled()) return;
            pointerId = e.pointerId;
            dragging = true;
            moved = false;
            startX = e.clientX;
            startY = e.clientY;
            const rect = el.getBoundingClientRect();
            originLeft = rect.left;
            originTop = rect.top;
            el.classList.remove("od-pip-snap");
            try { el.setPointerCapture(pointerId); } catch (er) {}
        });

        el.addEventListener("pointermove", (e) => {
            if (!dragging || e.pointerId !== pointerId) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (!moved && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
                moved = true;
            }
            if (!moved) return;
            const b = getBounds();
            const nextLeft = Math.min(b.maxX, Math.max(b.minX, originLeft + dx));
            const nextTop = Math.min(b.maxY, Math.max(b.minY, originTop + dy));
            el.style.right = "auto";
            el.style.bottom = "auto";
            el.style.left = `${nextLeft}px`;
            el.style.top = `${nextTop}px`;
        });

        function finishPointer(e) {
            if (!dragging || (pointerId !== null && e.pointerId !== pointerId)) return;
            dragging = false;
            try { if (pointerId !== null) el.releasePointerCapture(pointerId); } catch (er) {}
            pointerId = null;

            if (!moved) {
                if (typeof opts.onTap === "function") opts.onTap();
                return;
            }

            // Snap to nearest corner
            const rect = el.getBoundingClientRect();
            const b = getBounds();
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            const snapLeft = centerX < window.innerWidth / 2 ? b.minX : b.maxX;
            const snapTop = centerY < window.innerHeight / 2 ? b.minY : b.maxY;

            el.classList.add("od-pip-snap");
            el.style.right = "auto";
            el.style.bottom = "auto";
            el.style.left = `${snapLeft}px`;
            el.style.top = `${snapTop}px`;
        }

        el.addEventListener("pointerup", finishPointer);
        el.addEventListener("pointercancel", finishPointer);

        return { reset };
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
        const partnerInfoOverlay = document.getElementById("vcPartnerInfoOverlay");
        const idleView = document.getElementById("vcIdleView");
        const searchingView = document.getElementById("vcSearchingView");
        const myLoveBadge = document.getElementById("vcMyLoveBadge");
        const partnerLoveBadge = document.getElementById("vcPartnerLoveBadge");
        const myLoveBadgeMobile = document.getElementById("vcMyLoveBadgeMobile");
        const partnerLoveBadgeMobile = document.getElementById("vcPartnerLoveBadgeMobile");
        const enterFsBtn = document.getElementById("vcEnterFullscreenBtn");
        const exitFsBtn = document.getElementById("vcExitFullscreenBtn");
        const desktopFsBtn = document.getElementById("vcDesktopFsBtn");
        const stageWrapper = document.getElementById("vcStageWrapper");
        const localPipPane = document.getElementById("vcLocalPipPane");
        const partnerPane = document.getElementById("vcPartnerPane");
        const mutualOverlay = document.getElementById("vcMutualOverlay");
        const mutualPartnerName = document.getElementById("vcMutualPartnerName");
        const mutualChatLink = document.getElementById("vcMutualChatLink");
        const btnStartSkip = document.getElementById("vcBtnStartSkip");
        const btnStop = document.getElementById("vcBtnStop");
        const btnMic = document.getElementById("vcBtnMic");
        const btnCam = document.getElementById("vcBtnCam");
        const btnSwitch = document.getElementById("vcBtnSwitch");
        const btnLove = document.getElementById("vcBtnLove");
        const btnContinue = document.getElementById("vcMutualContinue");
        const peerStatus = document.getElementById("vcPeerStatus");
        const statusPill = document.getElementById("vcStatusPill");
        const genderPillsDesktop = document.getElementById("vcGenderPills");
        const genderPillsMobile = document.getElementById("vcGenderPillsMobile");

        const user = OurDateStore.getSession();
        const db = OurDateStore.getDb();
        let targetGender = "all";
        let isSearching = false;

        function syncVcGenderPills() {
            [genderPillsDesktop, genderPillsMobile].forEach((wrap) => {
                if (!wrap) return;
                wrap.querySelectorAll(".od-gender-pill").forEach((btn) => {
                    btn.classList.toggle("active", btn.dataset.gender === targetGender);
                });
            });
        }

        [genderPillsDesktop, genderPillsMobile].forEach((wrap) => {
            if (!wrap) return;
            wrap.querySelectorAll(".od-gender-pill").forEach((btn) => {
                btn.addEventListener("click", () => {
                    targetGender = btn.dataset.gender;
                    syncVcGenderPills();
                });
            });
        });

        function updateActionButtons() {
            const active = isSearching || !!currentPartner;
            if (btnStartSkip) {
                btnStartSkip.innerHTML = active
                    ? '<i class="bi bi-skip-forward-fill"></i> Skip'
                    : '<i class="bi bi-broadcast"></i> Mulai Cari Partner';
            }
            if (btnStop) {
                btnStop.classList.toggle("d-none", !active);
                btnStop.classList.toggle("d-inline-flex", active);
            }
        }

        function setStatusText(txt) {
            if (!peerStatus) return;
            peerStatus.textContent = txt || "";
            if (statusPill) statusPill.classList.toggle("d-none", !txt);
        }

        if (peerStatus) setStatusText("");

        function updateLoveBadges() {
            myLoveBadge.className = `vc-love-pill ${myLove ? "active" : ""}`;
            myLoveBadge.innerHTML = `<i class="bi bi-heart${myLove ? "-fill" : ""} me-1"></i> Kamu ${myLove ? "❤️" : ""}`;

            partnerLoveBadge.className = `vc-love-pill ${partnerLove ? "active" : ""}`;
            partnerLoveBadge.innerHTML = `<i class="bi bi-heart${partnerLove ? "-fill" : ""} me-1"></i> Partner ${partnerLove ? "❤️" : ""}`;

            if (myLoveBadgeMobile) {
                myLoveBadgeMobile.className = `vc-love-pill ${myLove ? "active" : ""}`;
                myLoveBadgeMobile.innerHTML = `<i class="bi bi-heart${myLove ? "-fill" : ""}"></i>`;
            }
            if (partnerLoveBadgeMobile) {
                partnerLoveBadgeMobile.className = `vc-love-pill ${partnerLove ? "active" : ""}`;
                partnerLoveBadgeMobile.innerHTML = `<i class="bi bi-heart${partnerLove ? "-fill" : ""}"></i>`;
            }

            btnLove.classList.toggle("active", myLove);
        }

        function setMobileFullscreen(on) {
            if (window.innerWidth < 768) {
                document.body.classList.toggle("vc-fullscreen-active", !!on);
            } else {
                document.body.classList.remove("vc-fullscreen-active");
            }
        }

        let localPipDrag = null;
        let partnerPipDrag = null;

        function ensureVideosPlaying() {
            if (localVideo && localVideo.srcObject) localVideo.play().catch(() => {});
            if (partnerVideo && partnerVideo.srcObject) partnerVideo.play().catch(() => {});
        }

        function toggleMobileSwap() {
            if (window.innerWidth < 768) {
                document.body.classList.toggle("vc-swapped");
                if (localPipDrag) localPipDrag.reset();
                if (partnerPipDrag) partnerPipDrag.reset();
                setTimeout(ensureVideosPlaying, 50);
            }
        }

        if (enterFsBtn) enterFsBtn.addEventListener("click", () => setMobileFullscreen(true));
        if (exitFsBtn) exitFsBtn.addEventListener("click", () => {
            document.body.classList.remove("vc-swapped");
            if (localPipDrag) localPipDrag.reset();
            if (partnerPipDrag) partnerPipDrag.reset();
            setMobileFullscreen(false);
        });

        localPipDrag = makeDraggablePip(localPipPane, {
            isEnabled: () => window.innerWidth < 768 && document.body.classList.contains("vc-fullscreen-active") && !document.body.classList.contains("vc-swapped"),
            onTap: toggleMobileSwap,
            topInset: 64,
            bottomInset: 112
        });

        partnerPipDrag = makeDraggablePip(partnerPane, {
            isEnabled: () => window.innerWidth < 768 && document.body.classList.contains("vc-fullscreen-active") && document.body.classList.contains("vc-swapped"),
            onTap: toggleMobileSwap,
            topInset: 64,
            bottomInset: 112
        });
        if (desktopFsBtn && stageWrapper) {
            desktopFsBtn.addEventListener("click", () => {
                if (document.fullscreenElement) {
                    document.exitFullscreen().catch(() => {});
                } else if (stageWrapper.requestFullscreen) {
                    stageWrapper.requestFullscreen().catch(() => {});
                }
            });
        }

        function setIdleUI() {
            currentPartner = null;
            isSearching = false;
            myLove = false;
            partnerLove = false;
            mutualOverlay.classList.remove("show");
            document.body.classList.remove("vc-swapped");
            if (idleView) idleView.classList.remove("d-none");
            if (searchingView) searchingView.classList.add("d-none");
            if (partnerInfoOverlay) partnerInfoOverlay.classList.add("d-none");
            partnerImg.classList.add("d-none");
            if (partnerVideo) { partnerVideo.srcObject = null; partnerVideo.classList.add("d-none"); }
            setStatusText("");
            updateLoveBadges();
            updateActionButtons();
        }

        function setSearchingUI() {
            currentPartner = null;
            isSearching = true;
            myLove = false;
            partnerLove = false;
            mutualOverlay.classList.remove("show");
            if (idleView) idleView.classList.add("d-none");
            if (searchingView) searchingView.classList.remove("d-none");
            if (partnerInfoOverlay) partnerInfoOverlay.classList.add("d-none");
            partnerImg.classList.add("d-none");
            if (partnerVideo) { partnerVideo.srcObject = null; partnerVideo.classList.add("d-none"); }
            setStatusText("");
            updateLoveBadges();
            updateActionButtons();
        }

        function cleanupRoomAndQueue() {
            if (queueListenerRef) { queueListenerRef.off(); queueListenerRef = null; }
            if (roomLikesRef) { roomLikesRef.off(); roomLikesRef = null; }
            if (activeRtcSession) { activeRtcSession.close(true); activeRtcSession = null; }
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
                username: currentPartner.username || `@${targetId}`,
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

        function attachRemoteStream(remoteStream) {
            if (!partnerVideo || !remoteStream) return;
            if (idleView) idleView.classList.add("d-none");
            if (searchingView) searchingView.classList.add("d-none");
            partnerVideo.srcObject = remoteStream;
            partnerVideo.muted = false;
            partnerVideo.volume = 1;
            partnerVideo.setAttribute("playsinline", "true");
            // Remote video is NEVER mirrored
            setVideoMirror(partnerVideo, false);
            partnerVideo.classList.remove("d-none");
            partnerImg.classList.add("d-none");
            const p = partnerVideo.play();
            if (p && typeof p.catch === "function") {
                p.catch(() => {
                    if (window.OurDateApp) OurDateApp.showToast("Ketuk layar video untuk memutar suara.", "warning");
                });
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

        async function enterMatchedRoom(roomId, partnerObj, isCaller) {
            activeRoomId = roomId;
            isSearching = false;
            myLove = false;
            partnerLove = false;
            mutualOverlay.classList.remove("show");
            if (idleView) idleView.classList.add("d-none");
            if (searchingView) searchingView.classList.add("d-none");
            if (partnerInfoOverlay) partnerInfoOverlay.classList.remove("d-none");

            currentPartner = {
                id: partnerObj.id,
                ourDateId: partnerObj.id,
                username: partnerObj.username || `@${partnerObj.id}`,
                name: partnerObj.name || partnerObj.id,
                age: partnerObj.age || "",
                city: partnerObj.city || "",
                photo: partnerObj.photo || "./assets/images/date-logo.png"
            };

            partnerImg.src = currentPartner.photo;
            partnerImg.classList.remove("d-none");
            partnerName.textContent = currentPartner.age ? `${currentPartner.name}, ${currentPartner.age}` : currentPartner.name;
            partnerMeta.textContent = currentPartner.username;
            updateLoveBadges();
            updateActionButtons();
            subscribeRoomLikes(roomId);

            if (cameraReadyPromise) await cameraReadyPromise;
            if (!localStream) await startCamera();

            activeRtcSession = createFirebaseCall({
                db,
                signalPath: `vc_rooms/${roomId}/signal`,
                localStream,
                isCaller,
                onRemoteStream: (stream) => {
                    attachRemoteStream(stream);
                    partnerMeta.textContent = currentPartner.username;
                },
                onState: (txt) => {
                    if (txt.includes("Terhubung Live")) setStatusText("Live");
                    else if (txt.includes("gagal")) setStatusText(txt);
                }
            });
        }

        function isGenderCompatible(candidate) {
            if (!candidate) return false;
            const myTarget = targetGender;
            const theirTarget = candidate.targetGender || "all";
            const myGender = user.gender || "pria";
            const theirGender = candidate.gender || "pria";
            const iLikeThem = myTarget === "all" || theirGender === myTarget;
            const theyLikeMe = theirTarget === "all" || myGender === theirTarget;
            return iLikeThem && theyLikeMe;
        }

        function startFirebaseQueueSearch() {
            cleanupRoomAndQueue();
            setMobileFullscreen(true);

            if (!db) {
                setIdleUI();
                if (window.OurDateApp) OurDateApp.showToast("Tidak terhubung ke server.", "warning");
                return;
            }

            setSearchingUI();

            const myEntry = {
                id: user.id,
                username: user.username,
                name: user.name,
                gender: user.gender || "pria",
                targetGender,
                age: user.age,
                city: user.city,
                photo: (user.avatar && user.avatar.length < 200000) ? user.avatar : "./assets/images/date-logo.png",
                ts: Date.now()
            };

            db.ref("vc_queue").once("value").then((snap) => {
                const waiting = snap.val() || {};
                const others = Object.values(waiting)
                    .filter((u) => u && u.id && u.id !== user.id && isGenderCompatible(u));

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
                } else {
                    const myRef = db.ref(`vc_queue/${user.id}`);
                    myRef.set(myEntry).catch(() => {});
                    try { myRef.onDisconnect().remove(); } catch (e) {}

                    queueListenerRef = db.ref("vc_rooms").orderByChild("createdAt").startAt(Date.now() - 5000);
                    queueListenerRef.on("child_added", (roomSnap) => {
                        const room = roomSnap.val();
                        if (!room || !room.users || !room.users[user.id]) return;
                        const partnerId = Object.keys(room.users).find((id) => id !== user.id);
                        if (!partnerId) return;
                        if (queueListenerRef) { queueListenerRef.off(); queueListenerRef = null; }
                        db.ref(`vc_queue/${user.id}`).remove().catch(() => {});
                        enterMatchedRoom(room.roomId, room.users[partnerId], false);
                    });
                }
            }).catch(() => {
                setIdleUI();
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
                    // Mirror ONLY for front (user) camera; back (environment) camera is natural
                    setVideoMirror(localVideo, facingMode === "user");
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
        if (btnStartSkip) btnStartSkip.addEventListener("click", startFirebaseQueueSearch);
        if (btnStop) btnStop.addEventListener("click", () => {
            cleanupRoomAndQueue();
            setIdleUI();
        });

        btnLove.addEventListener("click", () => {
            if (!currentPartner) return;
            if (myLove) return;
            myLove = true;
            updateLoveBadges();

            if (db && activeRoomId) {
                db.ref(`vc_rooms/${activeRoomId}/likes/${user.id}`).set(true).catch(() => {});
            }
        });

        btnContinue.addEventListener("click", startFirebaseQueueSearch);

        setIdleUI();
        setMobileFullscreen(true);
        startCamera();

        window.addEventListener("beforeunload", () => {
            cleanupRoomAndQueue();
            stopStream();
        });
    }

    return {
        PEER_OPTIONS,
        createFirebaseCall,
        setVideoMirror,
        makeDraggablePip,
        initPage,
        describeMediaError,
        stopStream
    };
})();
