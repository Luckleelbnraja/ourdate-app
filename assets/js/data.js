/**
 * OurDate v2.1 — Static Mock Data
 * Profiles include gender ("pria" | "wanita"), OurDate IDs (OD-XXXX),
 * usernames, coordinate offsets, and VC personas.
 */
window.OurDateData = {
    defaultCoords: {
        lat: 1.4748,
        lng: 124.8421,
        label: "Manado (Default)",
        source: "fallback"
    },

    profiles: [
        {
            id: "putri",
            ourDateId: "OD-2041",
            username: "@putri.mhr",
            name: "Putri Maharani",
            gender: "wanita",
            age: 23,
            city: "Manado",
            country: "Indonesia",
            offsetLat: 0.022,
            offsetLng: 0.018,
            job: "UI/UX Designer",
            status: "online",
            statusLabel: "Online",
            matchScore: 96,
            photo: "./assets/images/putri.jpg",
            bio: "Pecinta kopi susu gula aren, pameran seni, dan sunset di tepi pantai. Cari teman ngobrol yang nyambung dan humoris.",
            interests: ["Kopi", "Seni", "Traveling", "Musik"],
            mutualMatch: true,
            vcGreeting: "Hai! Lagi santai nih, kamu lagi di mana sekarang?",
            vcMood: "Santai & Ramah",
            replies: [
                "Wah seru banget! Kapan-kapan ngopi bareng yuk ☕",
                "Haha bener banget tuh, aku juga suka banget vibes kayak gitu!",
                "Aku baru aja nemu kafe lucu nih, kamu suka tempat tenang atau rame?"
            ]
        },
        {
            id: "rina",
            ourDateId: "OD-3184",
            username: "@rina.wlnd",
            name: "Rina Wulandari",
            gender: "wanita",
            age: 25,
            city: "Bandung",
            country: "Indonesia",
            offsetLat: -0.055,
            offsetLng: 0.041,
            job: "Content Creator",
            status: "online",
            statusLabel: "Online",
            matchScore: 92,
            photo: "./assets/images/rina.jpg",
            bio: "Suka eksplorasi kuliner lokal dan street photography di akhir pekan. Always down for a weekend road trip!",
            interests: ["Fotografi", "Kuliner", "Traveling", "Film"],
            mutualMatch: true,
            vcGreeting: "Halo dari Bandung! Kamu suka jalan-jalan juga nggak?",
            vcMood: "Enerjik & Seru",
            replies: [
                "Setuju! Kalau mampir ke sini wajib coba kuliner malam lokal 😄",
                "Foto-foto kamu pasti keren deh, aku suka lihat referensi baru.",
                "Weekend ini ada rencana? Aku pengen cari spot foto baru nih!"
            ]
        },
        {
            id: "sinta",
            ourDateId: "OD-5519",
            username: "@sinta.dw",
            name: "Sinta Dewi",
            gender: "wanita",
            age: 24,
            city: "Yogyakarta",
            country: "Indonesia",
            offsetLat: 0.088,
            offsetLng: -0.032,
            job: "Arsitek",
            status: "away",
            statusLabel: "Away",
            matchScore: 89,
            photo: "./assets/images/sinta.jpg",
            bio: "Kolektor buku fiksi dan penikmat musik indie. Percaya obrolan sederhana bisa bikin hari jauh lebih berarti.",
            interests: ["Buku", "Musik", "Desain", "Kopi"],
            mutualMatch: true,
            vcGreeting: "Hai! Suka dengerin musik indie atau baca buku nggak?",
            vcMood: "Kalem & Hangat",
            replies: [
                "Kamu lagi baca buku apa sekarang? Boleh rekomendasiin satu 📚",
                "Aku paling suka dengerin playlist indie pas hujan sore-sore.",
                "Seneng deh bisa ngobrol santai kayak gini sama kamu 😊"
            ]
        },
        {
            id: "andi",
            ourDateId: "OD-6402",
            username: "@andi.spt",
            name: "Andi Saputra",
            gender: "pria",
            age: 26,
            city: "Jakarta",
            country: "Indonesia",
            offsetLat: 0.038,
            offsetLng: -0.015,
            job: "Software Engineer",
            status: "online",
            statusLabel: "Online",
            matchScore: 88,
            photo: "./assets/images/andi.jpg",
            bio: "Coding di siang hari, jogging sore hari. Suka nonton film sci-fi dan diskusi ide kreatif.",
            interests: ["Olahraga", "Teknologi", "Film", "Kopi"],
            mutualMatch: true,
            vcGreeting: "Yo! Salam kenal, lagi istirahat habis kerja nih.",
            vcMood: "Santai & Humoris",
            replies: [
                "Mantap banget! Kamu lebih sering olahraga pagi atau sore?",
                "Aku baru nonton film keren nih, nanti aku spill judulnya ya 🎬",
                "Halo! Senang banget bisa kenalan sama kamu."
            ]
        },
        {
            id: "budi",
            ourDateId: "OD-7728",
            username: "@budi.snt",
            name: "Budi Santoso",
            gender: "pria",
            age: 27,
            city: "Surabaya",
            country: "Indonesia",
            offsetLat: -0.145,
            offsetLng: 0.112,
            job: "Photographer",
            status: "busy",
            statusLabel: "Sibuk",
            matchScore: 84,
            photo: "./assets/images/budi.jpg",
            bio: "Hobi naik gunung dan menangkap momen candid. Lagi cari partner untuk petualangan berikutnya.",
            interests: ["Traveling", "Fotografi", "Alam", "Musik"],
            mutualMatch: false,
            vcGreeting: "Halo! Baru kelar motret sunset nih, gimana harimu?",
            vcMood: "Petualang",
            replies: [
                "Wah kalau suka alam kita pasti cocok banget sih ⛰️",
                "Nanti kalau lagi luang aku kirim rekomendasi destinasi hidden gem deh!",
                "Thanks udah say hi! Maaf agak slow resp kalau lagi motret ya."
            ]
        },
        {
            id: "dian",
            ourDateId: "OD-8890",
            username: "@dian.lst",
            name: "Dian Lestari",
            gender: "wanita",
            age: 22,
            city: "Bali",
            country: "Indonesia",
            offsetLat: 0.195,
            offsetLng: 0.084,
            job: "Marketing Specialist",
            status: "online",
            statusLabel: "Online",
            matchScore: 91,
            photo: "./assets/images/dian.jpg",
            bio: "Suka pantai, yoga pagi, dan mencoba resep masakan baru. Looking for genuine connection and good energy.",
            interests: ["Kuliner", "Olahraga", "Traveling", "Seni"],
            mutualMatch: true,
            vcGreeting: "Hai dari Bali! Vibes hari ini cerah banget nih ✨",
            vcMood: "Ceria & Positif",
            replies: [
                "Halo! Baru buka notif nih, gimana harimu hari ini? ✨",
                "Kalau ke Bali kabarin ya, aku punya list pantai yang masih sepi banget!",
                "Seru banget cerita kamu, lanjut ngobrol yuk!"
            ]
        }
    ],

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

    initialChats: {
        putri: [
            { sender: "them", text: "Hai Raka! Salam kenal ya, profil kamu seru banget 😊", time: "10:15", read: true },
            { sender: "me", text: "Hai Putri! Makasih banyak, kamu juga suka kopi & seni ya?", time: "10:17", read: true },
            { sender: "them", text: "Iyaa banget! Biasanya weekend aku keliling cari coffee shop baru.", time: "10:20", read: false }
        ],
        rina: [
            { sender: "them", text: "Halo! Kapan nih main kulineran bareng?", time: "09:10", read: false }
        ]
    },

    allInterests: ["Kopi", "Seni", "Traveling", "Musik", "Fotografi", "Kuliner", "Film", "Buku", "Desain", "Olahraga", "Teknologi", "Alam"]
};
