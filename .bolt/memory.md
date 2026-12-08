# Project memory

## Product intent & audience

- Aplikasi web berisi kumpulan "tools" (utilitas interaktif) bermerek **LJE 90S**; fungsionalitas tools harus tetap utuh — perubahan bersifat presentasional.
- Project dilanjutkan dari repo GitHub yang sudah ada (vite-react); tidak dibangun dari nol.

## Brand personality & voice

- Tema **Y2K Dreamy Sky**: playful, nostalgik, dreamy; menggantikan tema lama hitam-emas.

## Visual design & UX direction

- **Background**: gambar langit biru + awan + padang bunga kuning, fixed full-screen, dipakai di semua halaman dan semua tools.
- **Kartu tools**: glassmorphism putih transparan + blur, border putih, shadow lembut.
- **Tombol utama**: gradient ungu → biru langit, rounded-full.
- **Logo hero**: logo LJE 90S (monitor jadul + ikan mas + cipratan ungu), animasi rotate Y 360° infinite pelan, glow ungu di belakang; logo 3D lama dihapus.
- **Tipografi judul**: font bulat khas Y2K, warna putih dengan shadow ungu.
- **Interaksi**: klik pada tombol tools mana pun memunculkan efek bunga kuning & putih (sesuai foto background) jatuh dari atas layar, berputar pelan, hilang setelah ~2 detik; diterapkan konsisten di semua tombol tools.

## Decisions, constraints & rationale

- Entry point aktif bukan `/src/main.tsx` (error lama dari snapshot); asset kedua gambar disimpan sebagai asset publik.
- Build & type-check lolos setelah perubahan tema.

## Open questions & assumptions

- Asumsi efek bunga murni dekoratif (tidak mengubah handler/logika tools).
- Belum dikonfirmasi apakah background & efek perlu varian responsif/reduced-motion untuk aksesibilitas.