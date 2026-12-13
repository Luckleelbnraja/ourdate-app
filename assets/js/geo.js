/**
 * OurDate v2 — Browser Geolocation & Haversine Distance Calculator
 */
window.OurDateGeo = (function () {
    const FALLBACK = {
        lat: 1.4748,
        lng: 124.8421,
        label: "Manado (Default)",
        source: "fallback"
    };

    function toRad(deg) {
        return (deg * Math.PI) / 180;
    }

    function haversineKm(lat1, lng1, lat2, lng2) {
        const R = 6371;
        const dLat = toRad(lat2 - lat1);
        const dLng = toRad(lng2 - lng1);
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    function getProfileCoords(profile, anchorCoords) {
        const base = anchorCoords || FALLBACK;
        return {
            lat: base.lat + (Number(profile.offsetLat) || 0.02),
            lng: base.lng + (Number(profile.offsetLng) || 0.02)
        };
    }

    function getProfileDistance(profile, userCoords) {
        const anchor = userCoords || FALLBACK;
        const target = getProfileCoords(profile, anchor);
        const raw = haversineKm(anchor.lat, anchor.lng, target.lat, target.lng);
        return Math.max(1, Math.round(raw));
    }

    function formatDistance(km) {
        if (km < 1) return "< 1 km";
        return `${km} km`;
    }

    function detectLocation() {
        return new Promise((resolve) => {
            if (!("geolocation" in navigator)) {
                resolve(Object.assign({}, FALLBACK));
                return;
            }

            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    const coords = {
                        lat: pos.coords.latitude,
                        lng: pos.coords.longitude,
                        label: `Lokasi Saat Ini (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`,
                        source: "gps"
                    };
                    if (window.OurDateStore) {
                        OurDateStore.setLocation(coords);
                    }
                    resolve(coords);
                },
                () => {
                    const coords = Object.assign({}, FALLBACK);
                    if (window.OurDateStore) {
                        OurDateStore.setLocation(coords);
                    }
                    resolve(coords);
                },
                {
                    enableHighAccuracy: false,
                    timeout: 4500,
                    maximumAge: 300000
                }
            );
        });
    }

    function getCachedOrFallback() {
        if (window.OurDateStore) {
            const loc = OurDateStore.getState().location;
            if (loc && typeof loc.lat === "number" && typeof loc.lng === "number") {
                return loc;
            }
        }
        return Object.assign({}, FALLBACK);
    }

    return {
        FALLBACK,
        haversineKm,
        getProfileDistance,
        formatDistance,
        detectLocation,
        getCachedOrFallback
    };
})();
