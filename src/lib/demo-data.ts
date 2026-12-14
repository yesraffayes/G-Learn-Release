export const courses = [
  { id: "product", title: "Product Management", category: "Business", lessons: 12, progress: 72, color: "lavender", icon: "◈", duration: "4 jam 20 menit" },
  { id: "geography", title: "Advanced Geography", category: "Science", lessons: 18, progress: 48, color: "blue", icon: "◎", duration: "6 jam 10 menit" },
  { id: "communication", title: "Mass Communication", category: "Humanities", lessons: 10, progress: 86, color: "peach", icon: "◉", duration: "3 jam 45 menit" }
];

export const tasks = [
  { title: "Demo Speech", course: "Mass Communication", due: "Hari ini", type: "quiz", status: "Due soon" },
  { title: "Globalization Essay", course: "Advanced Geography", due: "Besok", type: "essay", status: "In progress" },
  { title: "Management Quiz", course: "Product Management", due: "Jumat", type: "quiz", status: "Upcoming" },
  { title: "Document Review", course: "Advanced Geography", due: "12 Des", type: "assignment", status: "Upcoming" }
];

export const quizQuestions = [
  { id: 1, question: "Apa tujuan utama dari product discovery?", options: ["Menentukan harga akhir produk", "Memahami masalah dan kebutuhan pengguna", "Membuat kampanye pemasaran", "Mengukur pendapatan tahunan"], answer: 1, explanation: "Product discovery membantu tim memahami masalah, kebutuhan, dan peluang sebelum menentukan solusi." },
  { id: 2, question: "Manakah yang termasuk contoh riset kualitatif?", options: ["Survei dengan 1.000 responden", "Analisis total penjualan", "Wawancara mendalam dengan pengguna", "Menghitung conversion rate"], answer: 2, explanation: "Wawancara mendalam menggali pengalaman dan alasan di balik perilaku pengguna." },
  { id: 3, question: "Apa yang dimaksud dengan MVP?", options: ["Produk dengan fitur sebanyak mungkin", "Versi awal untuk menguji asumsi utama", "Produk yang sudah sempurna", "Dokumen rencana pemasaran"], answer: 1, explanation: "MVP adalah versi minimum yang cukup untuk menguji asumsi penting dan memperoleh pembelajaran." },
  { id: 4, question: "Siapa yang sebaiknya dilibatkan dalam validasi solusi?", options: ["Hanya tim internal", "Hanya investor", "Calon pengguna yang relevan", "Hanya kompetitor"], answer: 2, explanation: "Validasi perlu melibatkan calon pengguna yang mengalami masalah yang ingin diselesaikan." },
  { id: 5, question: "Metrik yang baik seharusnya…", options: ["Mudah terlihat besar", "Selalu berupa jumlah total", "Terhubung dengan tujuan dan keputusan", "Tidak pernah berubah"], answer: 2, explanation: "Metrik harus membantu memahami kemajuan dan menentukan tindakan berikutnya." }
];

export const monthlyPerformance = [
  { month: "Jan", done: 7, missed: 3 }, { month: "Feb", done: 8, missed: 2 },
  { month: "Mar", done: 6, missed: 4 }, { month: "Apr", done: 9, missed: 1 },
  { month: "Mei", done: 8, missed: 2 }, { month: "Jun", done: 9, missed: 1 }
];
