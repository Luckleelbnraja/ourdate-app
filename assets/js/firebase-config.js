// assets/js/firebase-config.js
(function () {
    const firebaseConfig = {
        apiKey: "AIzaSyBn76hY82LN8A72qinUx9D3P6GnpwZFZJ4",
        authDomain: "ourdate-app.firebaseapp.com",
        databaseURL: "https://ourdate-app-default-rtdb.asia-southeast1.firebasedatabase.app",
        projectId: "ourdate-app",
        storageBucket: "ourdate-app.firebasestorage.app",
        messagingSenderId: "731649979710",
        appId: "1:731649979710:web:6173d97de67beb1f8de86f"
    };

    let db = null;
    let isOnline = false;

    try {
        if (typeof window.firebase !== "undefined" && firebaseConfig.databaseURL) {
            const app = !window.firebase.apps.length
                ? window.firebase.initializeApp(firebaseConfig)
                : window.firebase.app();
            db = app.database();
            isOnline = true;
        }
    } catch (err) {
        console.warn("Firebase RTDB fallback ke mode lokal:", err);
        isOnline = false;
    }

    window.OurDateFirebase = {
        config: firebaseConfig,
        db: db,
        isOnline: isOnline
    };
})();
