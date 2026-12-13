/**
 * OurDate v3.1 — Static UI Configuration (NO dummy/seed user profiles)
 * All real users are loaded dynamically from Firebase RTDB (/users).
 */
window.OurDateData = {
    defaultCoords: {
        lat: 1.4748,
        lng: 124.8421,
        label: "Manado (Default)",
        source: "fallback"
    },

    // Intentionally empty — real users come from Firebase /users
    profiles: [],

    // Intentionally empty — real chats come from Firebase /chats/{pairId}/messages
    initialChats: {},

    testimonials: [
        {
            names: "Andi & Sari",
            status: "Menikah September 2024",
            image: "./assets/images/andi-couple.jpg",
            quote: "Berkat OurDate, kami menemukan cinta yang tulus. Sudah 2 tahun bersama dan kini siap melangkah ke jenjang pernikahan."
        },
        {
            names: "Budi & Maya",
            status: "Berpacaran 1 Tahun",
            image: "./assets/images/budi-couple.jpg",
            quote: "OurDate mencocokkan kami dengan sangat akurat. Kami memiliki minat yang sama dan sekarang telah berpacaran selama 1 tahun."
        },
        {
            names: "Dian & Roni",
            status: "Bertunangan",
            image: "./assets/images/dian-couple.jpg",
            quote: "Saya tidak pernah percaya aplikasi kencan sampai bertemu dengan Roni di OurDate. Sekarang kami sudah bertunangan!"
        }
    ],

    allInterests: ["Kopi", "Seni", "Traveling", "Musik", "Fotografi", "Kuliner", "Film", "Buku", "Desain", "Olahraga", "Teknologi", "Alam"],

    emojis: ["😊","😂","❤️","😍","🥰","😘","👋","🔥","✨","☕","🎬","🎵","📚","🌟","🎉","🙌","😄","😉"]
};
