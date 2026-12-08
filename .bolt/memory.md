# Project memory

## Product intent & audience

- Aplikasi web berisi kumpulan "tools" (utilitas interaktif) bermerek **LJE 90S**; fungsionalitas tools harus tetap utuh — perubahan bersifat presentasional.
- Project dilanjutkan dari repo GitHub yang sudah ada (vite-react); tidak dibangun dari nol.

## Brand personality & voice

- Tema **Y2K Dreamy Sky**: playful, nostalgik, dreamy; menggantikan tema lama hitam-emas.
- Identitas visual mengacu pada gambar referensi yang di-upload user (TV 3D + tulisan LJE90S + slime ungu).
- Estetika teks: semua tulisan tampak seperti awan/balon, bukan font tajam/kotak.

## Visual design & UX direction

- **Background**: gambar langit biru + awan + padang bunga kuning, fixed full-screen, dipakai di semua halaman dan semua tools.
- **Kartu tools**: glassmorphism putih transparan + blur, border putih, shadow lembut.
- **Tombol utama**: gradient ungu → biru langit, rounded-full.
- **Logo (revisi terbaru)**: TV 3D transparan (tanpa kotak/background di belakangnya, dibuat via mask asset dengan alpha terverifikasi) + tulisan **LJE90S** terpisah di atasnya — tanpa tulisan/label lain di logo maupun navbar. TV tetap beranimasi rotate Y 360° infinite pelan. Logo 3D lama (monitor + ikan mas) dan lockup lama dihapus.
- **Partikel slime**: cipratan slime ungu menempel di TV dan tulisan logo, plus lapisan partikel slime ungu berjatuhan pelan di background seluruh situs — murni dekoratif.
- **Tipografi bubble global**: semua teks UI (judul, nama tools, tombol, teks) memakai font bulat gembung tebal gaya "Baloo", putih, outline ungu, shadow biru langit lembut, efek 3D seperti balon — lewat aturan tipografi bersama di `index.html` + `index.css`. Area kode dikecualikan (tetap monospace agar editor berfungsi). Hindari font tajam/kotak.

## Decisions, constraints & rationale

- Entry point aktif bukan `/src/main.tsx` (error lama dari snapshot); asset gambar disimpan sebagai asset publik; mask dipakai untuk memisahkan TV menjadi PNG transparan.
- Gaya bubble & partikel diterapkan lewat aturan/lapisan global (bukan per-komponen) agar konsisten di seluruh halaman; perubahan hanya pada logo, font, dan partikel — layout, tombol, dan fungsi tools tidak diubah.
- Build & type-check lolos setelah setiap perubahan tema/tipografi/logo.

## Open questions & assumptions

- Asumsi slime & bunga murni dekoratif (tidak mengubah handler/logika tools).
- Belum dikonfirmasi apakah background, partikel slime/bunga, atau teks bubble perlu varian responsif/reduced-motion untuk aksesibilitas.