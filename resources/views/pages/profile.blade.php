{{--
    Profil Pelamar (Professional Profile Workspace).
    Semua isi diisi profile.js dari API. Ikon [data-pi] diisi dari resources/js/profile-ui.js (satu sumber ikon).
    Urutan --o dipakai di layar < 1024px, saat kolom utama dan samping digabung jadi satu aliran.
--}}
<x-layouts.app title="Profil - JobHarbour" :portal="true">
    <div class="ap-wrap ap-wide pf" id="prof-root" aria-busy="true">

        {{-- Kepala profil dengan banner pelabuhan --}}
        <header class="pf-hero" aria-labelledby="prof-name">
            <picture class="pf-hero-media" aria-hidden="true">
                <source media="(max-width: 767px)" srcset="/images/profile-banner-sm.webp" type="image/webp">
                <source srcset="/images/profile-banner.webp" type="image/webp">
                <img src="/images/profile-banner.jpg" alt="" width="1600" height="533" decoding="async" fetchpriority="high">
            </picture>
            <div class="pf-hero-body">
                <div class="pf-avatar" id="prof-initials" aria-hidden="true"></div>
                <div class="pf-id">
                    <h1 id="prof-name" class="pf-name"><span class="ap-skel inline-block h-7 w-56 align-middle"></span><span class="sr-only">Memuat profil</span></h1>
                    <p id="prof-headline" class="pf-headline" hidden></p>
                    <ul id="prof-contact" class="pf-contact" aria-label="Kontak"></ul>
                </div>
                <div class="pf-hero-actions" data-applicant-only>
                    <a href="/profile/preview" class="ap-btn pf-btn-glass"><span data-pi="eye"></span>Pratinjau profil</a>
                    <a href="/profile/cv" class="ap-btn ap-btn-primary"><span data-pi="file"></span>Buat CV ATS</a>
                </div>
            </div>
        </header>

        {{-- Navigasi bagian: tautan jangkar biasa, tetap jalan tanpa JavaScript --}}
        <nav class="pf-nav" id="pf-nav" aria-label="Bagian profil">
            <div class="pf-nav-track" id="pf-nav-track">
                <a href="#data-diri" class="pf-nav-link" data-nav="data-diri"><span data-pi="user"></span>Data Diri</a>
                <a href="#skill" class="pf-nav-link" data-nav="skill"><span data-pi="layers"></span>Skill</a>
                <a href="#pengalaman" class="pf-nav-link" data-nav="pengalaman" data-applicant-only><span data-pi="briefcase"></span>Pengalaman</a>
                <a href="#pendidikan" class="pf-nav-link" data-nav="pendidikan" data-applicant-only><span data-pi="cap"></span>Pendidikan</a>
                <a href="#prestasi" class="pf-nav-link" data-nav="prestasi" data-applicant-only><span data-pi="award"></span>Sertifikat</a>
                <a href="#tautan" class="pf-nav-link" data-nav="tautan" data-applicant-only><span data-pi="link"></span>Tautan</a>
                <a href="#cv" class="pf-nav-link" data-nav="cv" data-applicant-only><span data-pi="file"></span>Dokumen CV</a>
                <a href="#akun" class="pf-nav-link" data-nav="akun"><span data-pi="lock"></span>Keamanan</a>
                <span class="pf-nav-ind" id="pf-nav-ind" aria-hidden="true"></span>
            </div>
        </nav>

        <div class="pf-grid">
            <div class="pf-main">

                {{-- Data diri --}}
                <section id="data-diri" class="pf-card" style="--o:1" aria-labelledby="h-data">
                    <div class="pf-card-head">
                        <span class="pf-card-ic" data-pi="user"></span>
                        <div class="pf-card-title"><h2 id="h-data">Data Diri</h2><p>Informasi dasar dan ringkasan profesionalmu.</p></div>
                        <button type="button" class="ap-btn ap-btn-secondary ap-btn-sm" id="bio-edit" aria-controls="bio-form"><span data-pi="edit"></span>Edit</button>
                    </div>
                    <form id="bio-form" class="ap-form pf-form is-view" novalidate>
                        <div><label class="ap-label" for="bio-name">Nama lengkap</label><input class="ap-input" id="bio-name" name="name" maxlength="255" autocomplete="name" required readonly><p class="ap-error" data-err="name"></p></div>
                        <div>
                            <label class="ap-label" for="bio-email">Email <span class="pf-lock" data-tip="Email dipakai untuk masuk dan tidak bisa diubah dari halaman ini."><span data-pi="lock"></span><span class="sr-only">Tidak bisa diubah</span></span></label>
                            <input class="ap-input" id="bio-email" disabled>
                        </div>
                        <div><label class="ap-label" for="bio-phone">Nomor telepon</label><input class="ap-input" id="bio-phone" name="phone" maxlength="30" inputmode="tel" autocomplete="tel" placeholder="contoh: 0812 3456 7890" readonly><p class="ap-error" data-err="phone"></p></div>
                        <div><label class="ap-label" for="bio-location">Kota</label><input class="ap-input" id="bio-location" name="location" maxlength="100" autocomplete="address-level2" placeholder="contoh: Tegal" readonly><p class="ap-error" data-err="location"></p></div>
                        <div class="full">
                            <label class="ap-label" for="bio-bio">Ringkasan diri</label>
                            <textarea class="ap-textarea" id="bio-bio" name="bio" rows="4" maxlength="1000" placeholder="2 sampai 3 kalimat tentang keahlian utama dan posisi yang kamu cari." aria-describedby="bio-hint" readonly></textarea>
                            <div class="pf-field-foot"><p class="ap-error m-0" data-err="bio"></p><p class="ap-fine" id="bio-hint"><span id="bio-n" class="ap-num">0</span>/1000 karakter</p></div>
                        </div>
                        <div class="full pf-form-actions" id="bio-actions" hidden>
                            <button type="button" class="ap-btn ap-btn-ghost" id="bio-cancel">Batal</button>
                            <button type="submit" class="ap-btn ap-btn-primary" id="bio-save">Simpan perubahan</button>
                        </div>
                    </form>
                </section>

                {{-- Skill --}}
                <section id="skill" class="pf-card" style="--o:2" aria-labelledby="h-skill">
                    <div class="pf-card-head">
                        <span class="pf-card-ic" data-pi="layers"></span>
                        <div class="pf-card-title"><h2 id="h-skill">Skill <span class="pf-count" id="skill-count">0</span></h2><p>Skor kecocokan lowongan dihitung dari daftar ini.</p></div>
                        <button type="button" class="ap-btn ap-btn-primary ap-btn-sm" id="skill-open" aria-expanded="false" aria-controls="skill-add-row"><span data-pi="plus"></span>Tambah</button>
                    </div>

                    <div class="pf-combo" id="skill-add-row" hidden>
                        <label for="skill-input" class="sr-only">Nama skill</label>
                        <div class="pf-combo-field">
                            <span data-pi="search"></span>
                            <input id="skill-input" maxlength="60" autocomplete="off" placeholder="Cari atau ketik skill, contoh: Laravel" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="skill-suggest">
                            <button type="button" class="ap-btn ap-btn-primary ap-btn-sm" id="skill-add">Tambah</button>
                        </div>
                        <ul class="pf-combo-list" id="skill-suggest" role="listbox" aria-label="Saran skill" hidden></ul>
                        <p class="ap-fine mt-1.5">Saran diambil dari syarat lowongan yang sedang dibuka. Tekan Enter untuk menambah.</p>
                    </div>

                    <ul id="skill-list" class="pf-chips" aria-live="polite"></ul>

                    <div id="skill-reco-box" class="pf-reco" data-applicant-only hidden>
                        <div class="pf-reco-head">
                            <span class="pf-reco-ic" data-pi="sparkles"></span>
                            <div class="min-w-0"><b>Rekomendasi skill untukmu</b><p class="ap-fine">Sering diminta lowongan yang sedang dibuka dan belum ada di profilmu.</p></div>
                            <button type="button" class="pf-text-btn" id="skill-reco-all">Tambah semua</button>
                        </div>
                        <ul id="skill-reco" class="pf-chips"></ul>
                    </div>
                </section>

                {{-- Bagian profil profesional (pelamar) --}}
                @foreach ([
                    ['experiences', 'pengalaman', 'Pengalaman', 'Riwayat kerja, magang, freelance, atau organisasi.', 'briefcase', 3],
                    ['educations', 'pendidikan', 'Pendidikan', 'Mulai dari yang terbaru.', 'cap', 4],
                    ['achievements', 'prestasi', 'Sertifikat dan Prestasi', 'Sertifikat, penghargaan, atau proyek yang bisa ditunjukkan.', 'award', 5],
                    ['links', 'tautan', 'Tautan', 'LinkedIn, GitHub, portofolio, atau situs pribadi.', 'link', 6],
                ] as [$key, $anchor, $title, $hint, $ic, $order])
                    <section id="{{ $anchor }}" class="pf-card" style="--o:{{ $order }}" data-applicant-only aria-labelledby="h-{{ $anchor }}">
                        <div class="pf-card-head">
                            <span class="pf-card-ic" data-pi="{{ $ic }}"></span>
                            <div class="pf-card-title"><h2 id="h-{{ $anchor }}">{{ $title }} <span class="pf-count" data-count="{{ $key }}" hidden></span></h2><p>{{ $hint }}</p></div>
                            <button type="button" class="ap-btn ap-btn-primary ap-btn-sm" data-add="{{ $key }}"><span data-pi="plus"></span>Tambah</button>
                        </div>
                        <div data-list="{{ $key }}" class="pf-list">
                            <div class="ap-skel h-16" aria-hidden="true"></div>
                        </div>
                    </section>
                @endforeach

                {{-- Keamanan akun --}}
                <section id="akun" class="pf-card" style="--o:8" aria-labelledby="h-akun">
                    <div class="pf-card-head">
                        <span class="pf-card-ic" data-pi="lock"></span>
                        <div class="pf-card-title"><h2 id="h-akun">Akun dan Keamanan</h2><p>Mengganti kata sandi akan mengeluarkan akunmu dari perangkat lain.</p></div>
                    </div>
                    <form id="pw-form" class="ap-form pf-form" novalidate>
                        <div class="full">
                            <label class="ap-label" for="pw-current">Kata sandi saat ini</label>
                            <div class="pf-pw"><input class="ap-input" type="password" id="pw-current" name="current_password" autocomplete="current-password" required><button type="button" class="pf-pw-eye" data-eye="pw-current" aria-label="Tampilkan kata sandi" aria-pressed="false"><span data-pi="eye"></span></button></div>
                            <p class="ap-error" data-err="current_password"></p>
                        </div>
                        <div>
                            <label class="ap-label" for="pw-new">Kata sandi baru</label>
                            <div class="pf-pw"><input class="ap-input" type="password" id="pw-new" name="password" autocomplete="new-password" minlength="8" required aria-describedby="pw-rules"><button type="button" class="pf-pw-eye" data-eye="pw-new" aria-label="Tampilkan kata sandi" aria-pressed="false"><span data-pi="eye"></span></button></div>
                            <p class="ap-error" data-err="password"></p>
                        </div>
                        <div>
                            <label class="ap-label" for="pw-confirm">Ulangi kata sandi baru</label>
                            <div class="pf-pw"><input class="ap-input" type="password" id="pw-confirm" name="password_confirmation" autocomplete="new-password" required><button type="button" class="pf-pw-eye" data-eye="pw-confirm" aria-label="Tampilkan kata sandi" aria-pressed="false"><span data-pi="eye"></span></button></div>
                            <p class="ap-error" data-err="password_confirmation"></p>
                        </div>
                        <ul class="full pf-rules" id="pw-rules" aria-label="Syarat kata sandi">
                            <li data-rule="len"><span class="pf-rule-dot"></span>Minimal 8 karakter</li>
                            <li data-rule="diff"><span class="pf-rule-dot"></span>Berbeda dari kata sandi saat ini</li>
                            <li data-rule="match"><span class="pf-rule-dot"></span>Konfirmasi sama dengan kata sandi baru</li>
                        </ul>
                        <div class="full pf-form-actions"><button type="submit" class="ap-btn ap-btn-primary" id="pw-save">Ganti kata sandi</button></div>
                    </form>
                    <div class="pf-danger">
                        <div class="min-w-0"><b>Keluar dari semua perangkat</b><p class="ap-fine">Semua sesi berakhir, termasuk di perangkat ini. Kamu perlu masuk lagi.</p></div>
                        <button type="button" class="ap-btn ap-btn-danger" id="logout-all"><span data-pi="logout"></span>Keluar dari semua</button>
                    </div>
                </section>
            </div>

            <aside class="pf-side" id="pf-side" aria-label="Ringkasan profil">
                {{-- Kelengkapan profil --}}
                <section class="pf-card pf-complete" id="pf-complete" style="--o:0" data-applicant-only aria-labelledby="h-complete">
                    <h2 class="pf-complete-title" id="h-complete">Kelengkapan profil</h2>
                    <div class="pf-complete-top">
                        <div class="pf-ring is-wait" id="pf-ring" role="img" aria-label="Memeriksa kelengkapan profil">
                            <svg viewBox="0 0 88 88" aria-hidden="true"><circle class="pf-ring-track" cx="44" cy="44" r="38"/><circle class="pf-ring-bar" id="pf-ring-bar" cx="44" cy="44" r="38" pathLength="100"/></svg>
                            <b id="ready-pct" class="ap-num"></b>
                        </div>
                        <div class="min-w-0">
                            <p class="pf-complete-head" id="ready-head">Kelengkapan profilmu</p>
                            <p class="ap-fine" id="ready-sub"></p>
                        </div>
                        <button type="button" class="pf-complete-toggle" id="ready-toggle" aria-expanded="false" aria-controls="ready-list"><span>Lihat daftar</span><span data-pi="chev"></span></button>
                    </div>
                    <ul class="pf-check-list" id="ready-list"></ul>
                    <p class="ap-fine pf-complete-note">Daftar ini hanya memeriksa isi profilmu, bukan penilaian dari recruiter.</p>
                    <p class="sr-only" id="ready-live" aria-live="polite"></p>
                </section>

                {{-- Dokumen CV --}}
                <section id="cv" class="pf-card" style="--o:7" data-applicant-only aria-labelledby="h-cv">
                    <div class="pf-card-head">
                        <span class="pf-card-ic" data-pi="file"></span>
                        <div class="pf-card-title"><h2 id="h-cv">Dokumen CV <span class="pf-count" id="cv-count" hidden></span></h2><p>PDF maksimal 2 MB, paling banyak 5. Bisa dipilih saat melamar.</p></div>
                    </div>
                    <label class="pf-drop" id="cv-drop">
                        <input type="file" id="cv-input" accept="application/pdf,.pdf" class="sr-only" aria-describedby="cv-error">
                        <span class="pf-drop-ic" data-pi="upload"></span>
                        <b>Unggah CV</b>
                        <span class="ap-fine">Pilih file PDF atau seret ke sini</span>
                    </label>
                    <div class="pf-upload" id="cv-progress" hidden>
                        <div class="pf-upload-row"><span class="truncate" id="cv-progress-name"></span><span class="ap-num" id="cv-progress-pct">0%</span></div>
                        <div class="pf-bar"><i id="cv-progress-bar"></i></div>
                    </div>
                    <p class="ap-error" id="cv-error" role="alert"></p>
                    <div class="pf-list" id="cv-list"><div class="ap-skel h-16" aria-hidden="true"></div></div>
                    <p class="ap-fine mt-3 mb-0">Belum punya CV? <a class="ap-link" href="/profile/cv">Buat CV ATS dari profil ini</a>.</p>
                </section>
            </aside>
        </div>

        <div id="prof-layer"></div>
    </div>

    @push('scripts')
        @vite('resources/js/pages/profile.js')
    @endpush
</x-layouts.app>
