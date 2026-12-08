# Project memory

## Product intent & audience

- Aplikasi web kumpulan "tools" (utilitas interaktif) bermerek **LJE 90S**; fungsionalitas tools harus tetap utuh — perubahan bersifat presentasional.
- Project dilanjutkan dari repo GitHub yang sudah ada (vite-react); tidak dibangun dari nol.

## Brand personality & voice

- Tema **Y2K Dreamy Sky**: playful, nostalgik, dreamy; menggantikan tema lama hitam-emas.
- Identitas visual mengacu pada gambar referensi user (TV 3D + tulisan LJE90S + slime ungu).
- Estetika teks: semua tulisan tampak seperti awan/balon, bukan font tajam/kotak.

## Visual design & UX direction

- **Background**: gambar langit biru + awan + padang bunga kuning, fixed full-screen, di semua halaman dan tools.
- **Kartu tools**: glassmorphism putih transparan + blur, border putih, shadow lembut.
- **Tombol utama**: gradient ungu → biru langit, rounded-full.
- **Logo/TV (FINAL — JANGAN DIUBAH LAGI)**: TV 3D transparan (PNG via mask, alpha terverifikasi) + tulisan **LJE90S** terpisah di atasnya; tanpa label lain di logo/navbar. Animasi rotate Y 360° infinite pelan dipertahankan. User menegaskan logo sudah bagus dan tidak boleh disentuh sama sekali pada revisi berikutnya.
- **Partikel slime (diperkaya)**: tetesan slime jatuh dari atas, cipratan berbentuk slime, dan gelembung ungu melayang di sekitar area logo + lapisan partikel di background seluruh situs — murni dekoratif, meniru gambar referensi.
- **Tipografi bubble global**: semua teks non-kode memakai **Baloo 2** (alternatif: Fredoka One), tebal, gembung, putih, outline ungu, shadow biru langit — harus jelas dibaca. Diterapkan via aturan bersama di `index.html` + `index.css`; area kode dikecualikan (tetap monospace).

## Decisions, constraints & rationale

- Entry point aktif bukan `/src/main.tsx` (error lama dari snapshot); asset gambar disimpan sebagai asset publik; mask dipakai untuk memisahkan TV menjadi PNG transparan.
- Gaya bubble & partikel diterapkan lewat lapisan global (bukan per-komponen) agar konsisten di seluruh halaman; dekorasi slime dipisah dari komponen logo agar logo benar-benar tidak tersentuh.
- Layout, tombol, dan fungsi tools tidak diubah pada revisi tema.
- Build & type-check lolos setelah setiap perubahan tema/tipografi/partikel.

## Open questions & assumptions

- Asumsi slime & bunga murni dekoratif (tidak mengubah handler/logika tools).
- Belum dikonfirmasi apakah background, partikel slime/bunga, atau teks bubble perlu varian responsif/reduced-motion untuk aksesibilitas.