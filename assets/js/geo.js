/**
 * OurDate v4.0 — Real Browser Geolocation & Accurate Haversine Distance
 * Zero fake/random coordinate offsets.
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

    function hasValidCoords(obj) {
        return !!(obj && typeof obj.lat === "number" && typeof obj.lng === "number" && !Number.isNaN(obj.lat) && !Number.isNaN(obj.lng));
    }

    function getProfileDistance(profile, userCoords) {
        if (!hasValidCoords(userCoords) || !hasValidCoords(profile)) {
            return null;
        }
        const raw = haversineKm(userCoords.lat, userCoords.lng, profile.lat, profile.lng);
        return Math.round(raw * 10) / 10;
    }

    function formatDistance(km) {
        if (km === null || km === undefined || Number.isNaN(km)) return "Lokasi belum diatur";
        if (km < 1) return "< 1 km";
        return `${Math.round(km)} km`;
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
                        label: `GPS (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`,
                        source: "gps"
                    };
                    if (window.OurDateStore) {
                        OurDateStore.setLocation(coords);
                        const cur = OurDateStore.getSession();
                        if (cur) OurDateStore.syncUserToFirebase(cur);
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
                    enableHighAccuracy: true,
                    timeout: 8000,
                    maximumAge: 60000
                }
            );
        });
    }

    function getCachedOrFallback() {
        if (window.OurDateStore) {
            const loc = OurDateStore.getState().location;
            if (hasValidCoords(loc)) return loc;
        }
        return Object.assign({}, FALLBACK);
    }

    return {
        FALLBACK,
        hasValidCoords,
        haversineKm,
        getProfileDistance,
        formatDistance,
        detectLocation,
        getCachedOrFallback
    };
})();
