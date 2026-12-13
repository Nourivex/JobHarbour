# Applicant Portal V2 - Rencana dan Catatan Implementasi

Fase 2 dari redesign Portal Pelamar JobHarbour. Acuan desain: prototipe V2 (https://claude.ai/artifact/817kAiJzZuzXUDr91UEwNA) dan laporan audit Fase 1. Dokumen ini diperbarui di setiap milestone.

## 1. Kondisi awal (hasil inspeksi, 7 Des 2026)

- Branch kerja: `fahren/applicant-portal-v2` dari `origin/main` (`4d39bac`).
- Test baseline: 63 lulus (569 assertion) dengan MySQL lokal (`DB_CONNECTION=mysql DB_DATABASE=jobharbour_test DB_URL=`). PHP lokal tidak punya `pdo_sqlite`, jadi konfigurasi bawaan `phpunit.xml` (SQLite in-memory) tidak bisa dipakai di mesin ini; CI tetap memakai konfigurasinya sendiri.
- Halaman pelamar (`catalog`, `job-detail`, `apply`, `my-dock`, `profile`) dan landing `home` memakai `layouts/app.blade.php`. Portal recruiter dan admin memakai layout dan `workspace.css` sendiri.
- Styling: Tailwind v4, banyak warna hex langsung di Blade, mode gelap lewat kelas `.dark` pada `<html>` (kunci `jh_theme`).
- Data yang tidak ada di backend dan karena itu tidak ditampilkan: kategori/bidang lowongan, daftar tanggung jawab terpisah. Deskripsi lowongan ditampilkan apa adanya.
- `POST /api/applications` menghitung skor dari `candidate_skills` kiriman klien. Kontrak dipertahankan; alur lamar baru menyimpan skill tambahan ke profil dulu sehingga skor konsisten dengan profil.
- Pencegahan lamaran ganda sudah ada di server (409); frontend menambah pencegahan klik ganda.
- Bug pipeline: `PipelineController::updateStatus` mengubah tahap aktif `in_progress` menjadi `passed` saat kandidat ditolak.

## 2. Keputusan desain (dari Fase 1)

- Tiga menu pelamar: Lowongan (`/catalog`), Lamaran (`/my-dock`), Profil (`/profile`).
- Login pelamar diarahkan ke `/catalog`; recruiter `/recruiter`, admin `/admin` tetap.
- `/my-dock` dipertahankan karena tautan notifikasi tersimpan di database.
- Tombol utama `#C94D1C` (teks putih 4,6:1); `#D9531E` sebagai aksen merek.
- Skor kecocokan memakai skala biru laut; hijau/kuning/merah hanya untuk status rekrutmen.
- Plus Jakarta Sans untuk halaman portal pelamar.
- Logo produksi tidak diganti (konsep Haluan menunggu persetujuan).

## 3. Urutan milestone dan rencana commit

| Commit | Isi |
|---|---|
| 1 | Fondasi design system pelamar, navigasi tiga menu, active state, redirect login pelamar, halaman Lamaran baru, perbaikan pipeline + test |
| 2 | Lowongan: katalog, detail lowongan, alur lamar, saved jobs (tabel + API + test) |
| 3 | Profil profesional (pengalaman, pendidikan, tautan, prestasi, dokumen CV, kelengkapan profil, pengaturan akun) dan CV ATS (pratinjau, ekspor, pakai CV profil saat melamar); tabel + API + test + OpenAPI + Postman |
| 4 | Notifikasi, polesan, dan QA akhir (regresi, responsif) |

Rencana awal memisahkan profil dan CV ATS menjadi dua commit. Keduanya digabung karena CV ATS membaca tabel dan API yang sama dengan profil.

Migration baru tidak dijalankan otomatis; daftar migration ada di bagian 5.

## 4. Catatan per milestone

### M1 Fondasi dan navigasi

- `resources/css/applicant.css`: token `--ap-*` (terang dan gelap) dan komponen `.ap-*`. Hanya aktif bila `<body class="ap">`, yaitu halaman yang memakai `<x-layouts.app :portal="true">`. Recruiter, admin, dan landing tidak berubah.
- Tombol utama `#C94D1C` (putih di atasnya sekitar 4.6:1, lolos AA untuk teks normal). `#D9531E` tetap dipakai sebagai aksen merek, bukan latar teks.
- Navigasi pelamar: Lowongan, Lamaran, Profil. Lowongan aktif juga di `/jobs/{id}` dan `/apply`. "Cara Kerja" hanya untuk tamu. Pengaturan Akun lewat menu profil (`/profile#akun`).
- Setelah login, pelamar diarahkan ke `/catalog` (`homeFor` di `api.js`). Rute `/my-dock` tetap, karena link notifikasi lama menyimpan alamat ini.
- Toast dan dialog konfirmasi memakai kelas `jh-toast` / `jh-dialog` agar ikut tema terang dan gelap.

### M2 Lamaran dan perbaikan pipeline

- Halaman `/my-dock` ditulis ulang: tab Berjalan/Selesai dengan jumlah, cari dan urutkan (fitur PR #16 dipertahankan), kartu dengan tahap n dari 4, langkah berikutnya, dan agenda wawancara terdekat.
- Detail lamaran di panel samping (bottom sheet di ponsel): linimasa dari `pipeline_timeline`, jadwal, alasan recruiter, saran skill yang kurang dan lowongan lain yang cocok (dihitung dari endpoint matchmaking yang ada), berkas, dan pembatalan hanya di tahap Seleksi berkas.
- Tautan langsung `?lamaran=ID` membuka panel; link notifikasi perpindahan tahap sekarang memakai format ini.
- Bug pipeline: saat kandidat ditolak, tahap yang sedang berjalan sebelumnya ditandai `passed`. Sekarang ditandai `rejected`. Data lama di database dev: 1 lamaran ditolak, 0 yang terdampak. Production belum diperiksa. Tampilan juga menangani data lama (tahap terakhir sebelum entri `rejected` ditampilkan sebagai berhenti).
- Test: `PipelineStageIntegrityTest` (4), `ApplicantNavigationTest` (4), `tests/js/home-for.test.mjs` (4, `npm run test:js`). Total PHP 71 lulus.

### M3 Lowongan dan lowongan tersimpan

- `/catalog` ditulis ulang: tab Semua/Tersimpan (pelamar), cari, urutkan (paling cocok, terbaru, gaji), chip cepat tingkat kecocokan dan tipe kerja, panel filter lokasi dan gaji (bottom sheet di ponsel), jumlah hasil, kartu dengan skor, skill yang cocok ditandai, dan tombol simpan.
- Filter kategori tidak dibuat karena tabel `job_vacancies` tidak punya kolom kategori.
- Lowongan tersimpan pindah dari localStorage ke akun: tabel `saved_jobs`, model `SavedJob`, `SavedJobController`, rute `GET/POST /api/saved-jobs` dan `DELETE /api/saved-jobs/{jobId}` (`jwt.auth:applicant`, query selalu dibatasi `user_id` pemilik token). Simpanan lama di localStorage dipindahkan ke akun sekali saat halaman dibuka, lalu kuncinya dihapus.
- Lowongan yang sudah tidak publik tetap muncul di tab Tersimpan dengan label "Tidak tersedia lagi" dan bisa dihapus.
- Aturan "boleh dilihat publik" dipindah ke `JobVacancy::isPubliclyVisible()` dan dipakai bersama oleh detail lowongan dan saved jobs.
- `GET /api/jobs`, `GET /api/jobs/{id}`, dan `GET /api/saved-jobs` menambah kolom `company_logo_url`: logo perusahaan milik recruiter pengunggah (`posted_by`), atau `null` bila tidak ada. Kolom ini hanya tambahan; kolom lama tidak berubah. Katalog dan detail lowongan menampilkan logo ini, dengan inisial berwarna sebagai cadangan.
- Test: `SavedJobTest` (4). OpenAPI (tag Saved Jobs) dan Postman (folder 5) diperbarui.

### M4 Detail lowongan dan alur melamar

- `/jobs/{id}`: ringkasan, tentang pekerjaan, skill per tingkat (yang sudah dimiliki ditandai), informasi lowongan, tahapan seleksi, panel kecocokan (skor, rincian per tingkat, skill yang paling menaikkan skor), simpan, bagikan, laporkan. Bagian tanggung jawab tidak dibuat karena datanya tidak ada.
- Bar lamar menempel di bawah layar pada ponsel dan tablet, disembunyikan saat tombol lamar utama terlihat.
- `/apply`: dua langkah (isi lalu periksa). Skill yang dikirim = skill profil + skill tambahan. Skill tambahan disimpan ke profil lebih dulu; bila gagal, lamaran tidak dikirim. Layar berhasil hanya tampil setelah server mengembalikan 201. Tombol dikunci selama pengiriman; 409 menampilkan tautan ke lamaran yang sudah ada.
- Halaman melamar menolak lebih awal bila lowongan ditutup, sudah dilamar, atau lowongan eksternal.

### M5 Profil profesional

- Tabel baru `experiences`, `educations`, `profile_links`, `achievements` (model `Experience`, `Education`, `ProfileLink`, `Achievement`). Bulan disimpan sebagai teks `Y-m` karena CV hanya butuh bulan dan tahun.
- Satu controller generik `ProfileSectionController` untuk `GET/POST /api/profile/{section}` dan `PUT/DELETE /api/profile/{section}/{id}`, section dibatasi `experiences|educations|links|achievements`. Semua query dibatasi `user_id` pemilik token (item milik orang lain 404), maksimal 20 item per bagian (422 `SECTION_LIMIT_REACHED`), pesan validasi berbahasa Indonesia, tautan hanya http/https.
- Dokumen CV: tabel `cv_documents`, `CvDocumentController` (`GET/POST /api/profile/cv-documents`, `GET .../{id}/file`, `DELETE .../{id}`). PDF maks 2 MB, paling banyak 5 dokumen, disimpan di disk privat `local` (bukan folder publik). Saat melamar, `cv_document_id` menyalin berkas ke lamaran sehingga menghapus dokumen di profil tidak mengubah lamaran yang sudah terkirim.
- `/profile` ditulis ulang: data diri, skill (dengan rekomendasi dari syarat lowongan yang dibuka), empat bagian data dengan form modal, dokumen CV, dan akun (ganti kata sandi, keluar dari semua perangkat). Recruiter dan admin hanya melihat data diri, skill, dan akun.
- Panel kelengkapan profil berisi 7 pemeriksaan nyata. Bila ada data yang gagal dimuat, item itu ditandai "gagal dimuat" dan persentase tidak ditampilkan, supaya data yang gagal tidak dihitung sebagai kosong.
- Test: `ProfileSectionTest` (4), `CvDocumentTest` (3).

### M6 CV ATS

- `/profile/cv`: CV disusun dari data profil oleh `resources/js/cv-ats.js` (fungsi murni, diuji di Node). Satu kolom, judul bagian standar, tanpa tabel, ikon, atau foto. Bagian yang kosong tidak ditampilkan; tidak ada isi contoh atau isi karangan.
- Bagian bisa dimatikan satu per satu. Panel "Periksa sebelum dipakai" berisi pemeriksaan kelengkapan isi, bukan skor ATS.
- Ekspor PDF memakai dialog cetak browser (Simpan sebagai PDF) dengan CSS cetak A4, tanpa pustaka baru. Teks di PDF tetap bisa dipilih dan dibaca ATS. PDF hasilnya bisa diunggah di Dokumen CV.
- `/apply` menampilkan pilihan CV dari profil bila ada; bila daftar CV gagal dimuat, pilihan unggah tetap tersedia.
- Test: `tests/js/cv-ats.test.mjs` (7).
- OpenAPI: tag Profile Sections dan CV Documents, parameter `ProfileSection`, skema `ProfileSectionItem`, `ProfileSectionInput`, `CvDocument`, dan `cv_document_id` di lamaran. Postman: folder 6.

### M7 Notifikasi, pengaturan akun, dan QA

- Notifikasi memakai lonceng yang sudah ada (`resources/js/notifications.js`, `GET /api/notifications`, tandai dibaca, tandai semua dibaca). Tidak diubah karena sudah berjalan di portal: panel muat ulang tiap 60 detik saat tab terlihat, tautan notifikasi tahap memakai `/my-dock?lamaran=ID` (M2). Panel diperiksa muat di lebar 360 tanpa melebar keluar layar. Isi daftar notifikasi tidak bisa diperiksa visual karena akun uji tidak punya notifikasi.
- Pengaturan akun ada di `/profile#akun`: ganti kata sandi (`PUT /api/auth/password`, perangkat ini tetap masuk, perangkat lain dikeluarkan) dan keluar dari semua perangkat (`POST /api/auth/logout-all`) dengan konfirmasi.
- QA di browser, tahap 1 (database dev `padukerja` sebelum migration):
  - Tidak ada scroll horizontal di `/catalog`, `/my-dock`, `/jobs/{id}`, `/apply`, `/profile`, `/profile/cv` pada lebar 900, 720, 400, dan 360.
  - Tema terang dan gelap diperiksa di Profil, CV ATS, Lowongan, dan Lamaran.
  - Landing, Portal Recruiter (dasbor, lowongan, kandidat), dan Admin Portal (ringkasan, pengguna) terbuka tanpa error JavaScript.
  - Pesan gagal dimuat tampil benar di bagian yang memakai tabel baru.
- QA di browser, tahap 2 (setelah 3 migration dijalankan di `padukerja`, akun uji andi@jobharbour.id):
  - Form pengalaman di Profil: validasi tanggal selesai muncul, lalu tersimpan dan tampil di daftar.
  - Pendidikan, tautan, dan prestasi tersimpan; tautan `javascript:` ditolak 422.
  - Unggah PDF di Dokumen CV berhasil dan tampil di daftar. Kelengkapan profil menjadi 100%.
  - `/profile/cv` menyusun CV dari data asli; mematikan bagian Keahlian menghilangkannya dari pratinjau.
  - Simpan lowongan: 201, simpan ulang 200, muncul di tab Tersimpan.
  - Melamar dengan CV dari profil sampai terkirim: halaman periksa menulis "(dari profil)", layar berhasil tampil, dan CV lamaran bisa diunduh sebagai PDF.
  - Belum diperiksa: hasil PDF dari dialog cetak (dialog cetak tidak bisa dijalankan dari alat uji) dan isi daftar notifikasi (akun uji tidak punya notifikasi).
- Data uji yang tertinggal di akun andi (berawalan "QA"): 1 pengalaman, 1 pendidikan, 1 tautan, 1 prestasi, 1 dokumen CV, 1 lowongan tersimpan, dan 1 lamaran ke lowongan id 4.

### M8 Redesain halaman Profil

Acuan visual: `public/images/JobHarbour Applicant Profile Design System(1).png` dan banner `JobHarbour Coastal Lighthouse Banner.png`. File PNG asli tidak dimasukkan ke repo; yang dipakai adalah turunannya yang sudah dikecilkan (`profile-banner.webp` 1600px, `profile-banner-sm.webp` 800px, `profile-banner.jpg` cadangan).

- Struktur: hero dengan banner, inisial, nama, headline, kontak, tombol Pratinjau profil (`/profile/preview`) dan Buat CV ATS. Di bawahnya navigasi bagian (Data Diri, Skill, Pengalaman, Pendidikan, Sertifikat, Tautan, Dokumen CV, Keamanan) yang menempel di bawah header, dengan scrollspy, indikator beranimasi, scroll halus, dan tombol panah/Home/End.
- Headline diambil dari pengalaman yang sedang berjalan (atau yang paling baru) karena tabel `users` tidak punya kolom headline.
- Kelengkapan profil (cincin dan daftar 7 pemeriksaan) dihitung dari data API, baru tampil setelah semua data termuat, dan tidak menampilkan persentase bila ada bagian yang gagal dimuat. Kenaikan diumumkan lewat toast dan `aria-live`. Teksnya tidak menjanjikan peluang diterima.
- Data Diri: mode lihat dan mode edit, penghitung karakter, Batal/Simpan, "Tidak ada perubahan" bila tidak ada yang diubah, Escape membatalkan. Email terkunci sesuai aturan backend.
- Skill: chip dengan simpan otomatis (jeda 500 ms, dikembalikan bila gagal, minimal 1 sesuai validasi `required|array|min:1`), kotak isian dengan saran dari syarat lowongan terbuka (karena belum ada API master skill), dan rekomendasi "Sering diminta lowongan" yang bisa ditambah sekali klik. Perkiraan kenaikan skor memakai fungsi matchmaking yang sudah ada; Weighted Jaccard tidak diubah.
- Pengalaman (timeline), Pendidikan, Sertifikat dan Prestasi, Tautan: tambah dan ubah lewat modal (bottom sheet di bawah 640px), validasi tanggal dan URL http/https di sisi klien sebelum dikirim, hapus dengan dialog konfirmasi. Tautan dibuka di tab baru dengan `rel="noopener noreferrer"`.
- Dokumen CV: unggah dengan progres (XHR, `uploadWithProgress` di `api.js`), validasi PDF dan 2 MB, Lihat (pratinjau PDF di modal), Unduh, Ganti (unggah baru lalu hapus yang lama), Hapus. Daftar baru berubah setelah server mengonfirmasi.
- Keamanan: ganti kata sandi dengan tombol tampil/sembunyi, syarat yang tercentang langsung, dialog konfirmasi; keluar dari semua perangkat.
- Logika murni ada di `resources/js/profile-ui.js` dan diuji di `tests/js/profile-ui.test.mjs`.
- QA (akun andi, database dev): tidak ada scroll horizontal di `/profile` dan `/profile/preview` pada 360, 400, 720, 900, dan 1440, tema terang dan gelap. Alur yang diuji di browser: edit, batal, dan simpan Data Diri; tambah dan hapus skill lewat isian dan rekomendasi; validasi tanggal dan URL di modal; tambah dan hapus pengalaman dan tautan; unggah, pratinjau, ganti, dan hapus CV; syarat kata sandi dan tombol mata; scrollspy dan navigasi keyboard. Data uji dikembalikan seperti semula (pengalaman QA dibuat ulang sehingga id-nya berubah). Ganti kata sandi dan keluar dari semua perangkat tidak dijalankan ulang di tahap ini supaya sesi uji tidak terputus; keduanya sudah diuji di tes PHP.

Kebutuhan backend yang belum ada (tidak dipalsukan di UI):

| Kebutuhan | Dampak sekarang |
|---|---|
| Kolom `headline` di `users` | Headline diambil dari pengalaman, tidak bisa diisi bebas |
| Tanda CV utama di `cv_documents` | Belum ada pilihan "CV utama"; pelamar memilih CV saat melamar |
| Unggah file bukti sertifikat | Sertifikat hanya menyimpan tautan bukti (URL) |
| API master skill | Saran skill diambil dari syarat lowongan terbuka |
| Bagian profil di Portal Recruiter | Recruiter belum melihat pengalaman, pendidikan, sertifikat, dan tautan; halaman pratinjau menyebutkan hal ini |

### M9 Detail lamaran dan pesan pelamar dengan recruiter

Acuan visual: `JobHarbour Application Dashboard.png`, `JobHarbour Application Details Dashboard.png`, `JobHarbour Messaging Dashboard.png` (tidak dimasukkan ke repo).

Hasil audit sebelum perubahan:
- Belum ada fitur pesan sama sekali. Notifikasi memakai tabel `user_notifications` dan lonceng yang memuat ulang setiap 60 detik; tidak ada WebSocket atau broadcasting.
- `GET /api/pipelines/{id}` bisa dibaca recruiter lain (IDOR). Sudah diperbaiki: hanya recruiter pemilik lowongan (`posted_by`), selain itu 403 `IDOR_FORBIDDEN`.
- Catatan tahap di Portal Recruiter berlabel "untuk tim" padahal tampil ke pelamar. Labelnya sekarang menyebut catatan itu terlihat oleh pelamar; catatan internal tetap di tab Catatan.
- Belum ada snapshot lowongan saat melamar, profil perusahaan belum dikirim ke pelamar, dan recruiter tidak mendapat pemberitahuan saat ada lamaran baru. Ketiganya sudah ditambahkan.

Arsitektur pesan:
- Satu percakapan per lamaran, disimpan di tabel `application_messages`. Pesertanya pelamar pemilik lamaran dan recruiter pemilik lowongan (`job_vacancies.posted_by`). Admin dan pihak lain mendapat 403. Lowongan agregator tanpa `posted_by` dan lamaran yang dibatalkan tidak bisa dikirimi pesan (409 `CONVERSATION_CLOSED`).
- Pengirim dan perannya diambil dari token, bukan dari isi permintaan. Topik dibatasi per peran: recruiter (umum, undangan wawancara, permintaan dokumen, penawaran kerja), pelamar (umum, pertanyaan).
- Lampiran satu berkas per pesan, PDF/DOC/DOCX/JPG/PNG maksimal 5 MB, disimpan di disk privat `local` dan hanya bisa diunduh peserta lewat `GET /api/messages/{id}/attachment` (`nosniff`, `Cache-Control: private, no-store`).
- Pengiriman dibatasi 30 pesan per menit. Pesan baru memicu satu pemberitahuan per percakapan (tidak menumpuk); pemberitahuan ikut terbaca saat percakapan dibuka. Mengirim pesan tidak mengubah tahap pipeline.
- Pembaruan memakai polling: 10 detik selama percakapan terbuka dan halaman terlihat, 60 detik untuk daftar.

Tampilan:
- `/my-dock` (pelamar): ringkasan berjalan, penawaran, ditolak, selesai; cari dan urutkan; kartu dengan pratinjau tahap ("Tahap 3 dari 4 - Wawancara" ditulis dengan titik tengah). Membuka kartu menyempitkan daftar ke kiri dan memunculkan detail dari kanan; di bawah 1024 px detail tampil satu halaman dengan tombol kembali. URL `?lamaran={id}&tab=perjalanan|informasi|pesan`.
- Tab Perjalanan Rekrutmen dari linimasa backend (lamaran ditolak tidak menandai tahap sebelumnya lolos), tab Informasi Lamaran dari snapshot bila ada (lamaran lama memakai data lowongan saat ini dan diberi keterangan), tab Pesan.
- Portal Recruiter: tab Pesan di detail kandidat (`?tab=messages`), menu Pesan dengan jumlah belum dibaca, dan halaman `/recruiter/messages` (daftar percakapan dan isi percakapan, `?a={id}`).
- Logika murni `/my-dock` ada di `resources/js/dock-ui.js` dan diuji di `tests/js/dock-ui.test.mjs`. Komponen percakapan recruiter ada di `resources/js/recruiter/messages-view.js`.

QA: tes PHP `tests/Feature/ApplicationMessageTest.php` (12 tes: alur kirim, pengirim dari token, IDOR, validasi, lampiran, pemberitahuan, percakapan ditutup, linimasa). QA browser dijalankan di database tes `jobharbour_test` (seeder) karena migration belum dijalankan di `padukerja`: kirim dan terima dua arah, lampiran, tanda dibaca, pemisah "Pesan baru", jumlah belum dibaca di kartu, menu, dan lonceng, alur daftar dan isi di layar sempit, tanpa scroll horizontal pada 360, 400, 720, 900, dan 1440, tema terang dan gelap.

Yang belum ada: pesan masuk tanpa memuat ulang memakai polling, bukan realtime; belum ada sunting atau hapus pesan; belum ada percakapan untuk lowongan agregator.

## 5. Migration yang harus dijalankan manual

Tidak dijalankan otomatis. Jalankan sendiri di lingkungan masing-masing:

```
php artisan migrate
```

| Migration | Isi |
|---|---|
| `2026_12_07_000001_create_saved_jobs_table` | Tabel `saved_jobs` (user_id, job_vacancy_id, unik per pasangan, ikut terhapus bila user atau lowongan dihapus) |
| `2026_12_07_000002_create_applicant_profile_tables` | Tabel `experiences`, `educations`, `profile_links`, `achievements` (masing-masing milik user, ikut terhapus bila user dihapus) |
| `2026_12_07_000003_create_cv_documents_table` | Tabel `cv_documents` (user_id, name, path, size) |
| `2026_12_08_000001_create_application_messages_table` | Tabel `application_messages` (lamaran, pengirim, peran, topik, isi, lampiran, waktu dibaca) |
| `2026_12_08_000002_add_job_snapshot_to_applications_table` | Kolom `job_snapshot` (JSON, boleh kosong) di `applications` |

Sebelum migration dijalankan, bagian yang memakai tabel baru menampilkan pesan gagal dimuat (tab Tersimpan, empat bagian profil, Dokumen CV, halaman CV ATS, tab dan halaman Pesan); halaman lain tetap berjalan dan melamar dengan unggah PDF biasa tetap bisa. Melamar memerlukan kolom `job_snapshot`, jadi jalankan migration M9 sebelum menerima lamaran baru.
