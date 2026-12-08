# Project memory

## Product intent & audience

- Aplikasi web berisi kumpulan "tools" (utilitas interaktif) bermerek **LJE 90S**; fungsionalitas tools harus tetap utuh — perubahan bersifat presentasional.
- Project dilanjutkan dari repo GitHub yang sudah ada (vite-react); tidak dibangun dari nol.

## Brand personality & voice

- Tema **Y2K Dreamy Sky**: playful, nostalgik, dreamy; menggantikan tema lama hitam-emas.
- Estetika teks mengikuti tema: semua tulisan dibuat tampak seperti awan, bukan font tajam/kotak.

## Visual design & UX direction

- **Background**: gambar langit biru + awan + padang bunga kuning, fixed full-screen, dipakai di semua halaman dan semua tools.
- **Kartu tools**: glassmorphism putih transparan + blur, border putih, shadow lembut.
- **Tombol utama**: gradient ungu → biru langit, rounded-full.
- **Logo hero**: logo LJE 90S (monitor jadul + ikan mas + cipratan ungu), animasi rotate Y 360° infinite pelan, glow ungu di belakang; logo 3D lama dihapus.
- **Tipografi bubble/ber-awan**: semua judul & teks besar (LJE 90S, nama tools, judul halaman) memakai font bulat gembung tebal, putih, outline ungu muda, shadow biru langit lembut, efek 3D seperti balon — diterapkan lewat aturan tipografi global di `index.html` + `index.css`. Teks kecil memakai font bulat lebih tipis/ringan. Area kode dikecualikan (tetap monospace). Hindari font tajam/kotak.
- **Interaksi**: klik pada tombol tools mana pun memunculkan efek bunga kuning & putih jatuh dari atas layar, berputar pelan, hilang setelah ~2 detik; konsisten di semua tombol tools.

## Decisions, constraints & rationale

- Entry point aktif bukan `/src/main.tsx` (error lama dari snapshot); asset gambar disimpan sebagai asset publik.
- Gaya bubble diterapkan lewat aturan tipografi bersama (bukan per-komponen) agar konsisten di seluruh halaman; perubahan dibatasi hanya pada font/gaya teks — layout, gambar, tombol, dan fungsi tools tidak diubah.
- Build & type-check lolos setelah perubahan tema maupun perubahan tipografi.

## Open questions & assumptions

- Asumsi efek bunga murni dekoratif (tidak mengubah handler/logika tools).
- Belum dikonfirmasi apakah background, efek bunga, atau teks bubble perlu varian responsif/reduced-motion untuk aksesibilitas.