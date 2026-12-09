# Project memory

## Product intent & audience

- Aplikasi web kumpulan "tools" (utilitas interaktif) bermerek **LJE 90S**; fungsionalitas tools harus tetap utuh — perubahan bersifat presentasional.
- Project dilanjutkan dari repo GitHub yang sudah ada (vite-react); tidak dibangun dari nol.
- Salah satu tool: **Animation Maker** — preview gerakan dari video + generate script `.lua` untuk Roblox Studio.

## Brand personality & voice

- Tema **Y2K Dreamy Sky**: playful, nostalgik, dreamy; menggantikan tema lama hitam-emas.
- Identitas visual mengacu pada gambar referensi user (TV 3D + tulisan LJE90S + slime ungu).
- Estetika teks: semua tulisan tampak seperti awan/balon, bukan font tajam/kotak.

## Visual design & UX direction

- **Background**: gambar langit biru + awan + padang bunga kuning, fixed full-screen, di semua halaman dan tools.
- **Kartu tools**: glassmorphism putih transparan + blur, border putih, shadow lembut.
- **Tombol utama**: gradient ungu → biru langit, rounded-full.
- **Logo/TV (FINAL — JANGAN DIUBAH LAGI)**: TV 3D transparan (PNG via mask) + tulisan **LJE90S** terpisah; tanpa label lain di logo/navbar. Animasi rotate Y 360° infinite pelan dipertahankan. User menegaskan logo tidak boleh disentuh sama sekali.
- **Partikel slime**: tetesan jatuh, cipratan slime, gelembung ungu di sekitar logo + lapisan partikel background situs — murni dekoratif.
- **Tipografi bubble global**: semua teks non-kode memakai **Baloo 2**, tebal, gembung, putih, outline ungu, shadow biru langit; diterapkan via aturan bersama di `index.html` + `index.css`; area kode tetap monospace.

## Decisions, constraints & rationale

- Entry point aktif bukan `/src/main.tsx` (error lama dari snapshot); asset gambar disimpan sebagai asset publik; mask dipakai untuk memisahkan TV menjadi PNG transparan.
- Gaya bubble & partikel diterapkan lewat lapisan global agar konsisten di seluruh halaman; dekorasi slime dipisah dari komponen logo.
- Build & type-check harus lolos setelah setiap perubahan.
- **Rig preview Animation Maker (FINAL — diganti total dari rig kotak)**: memakai rig **R15 Roblox asli** berbentuk membulat — kepala bola dengan wajah Roblox (2 mata + senyum), UpperTorso/LowerTorso kapsul, lengan UpperArm+LowerArm+Hand (siku bisa bengkok), kaki UpperLeg+LowerLeg+Foot (lutut bisa bengkok), bahan plastik halus, warna baju kuning-biru dan celana hijau khas Roblox. Rig lama berbasis BoxGeometry dianggap gagal ("Minecraft") oleh user.
- Script `.lua` yang di-generate harus menarget rig R15 via Motor6D **Neck, Shoulder, Elbow, Hip, Knee**, konsisten dengan data pelacakan preview.
- Rig bergerak mengikuti gerakan video (kepala, bahu, siku, pinggul, lutut, kaki); logika pelacakan tidak diubah saat rework rig.
- Editing file script Lua rawan gagal karena karakter tab/escape; fallback yang berhasil: edit via script Python atau pencocokan string literal yang tepat.
- User sangat ketat soal scope: permintaan revisi spesifik (mis. hanya rig) tidak boleh menyentuh tools lain, font, desain, menu, atau Image-to-3D.

## Open questions & assumptions

- Asumsi slime & bunga murni dekoratif (tidak mengubah handler/logika tools).
- Belum dikonfirmasi apakah background, partikel slime/bunga, atau teks bubble perlu varian responsif/reduced-motion untuk aksesibilitas.
- Belum dites apakah rig R15 membulat memuaskan user secara visual (baru satu iterasi).