<x-layouts.app title="Lowongan - JobHarbour" :portal="true">
    <div class="ap-wrap ap-wide cat" id="cat-root" aria-busy="true">

        <!-- Kepala: judul, ringkasan dari data, dan pencarian utama -->
        <section class="cat-hero" aria-labelledby="cat-title">
            <picture class="cat-hero-media" aria-hidden="true">
                <source media="(max-width: 767px)" srcset="/images/profile-banner-sm.webp" type="image/webp">
                <source srcset="/images/profile-banner.webp" type="image/webp">
                <img src="/images/profile-banner.jpg" alt="" width="1600" height="533" decoding="async" fetchpriority="high">
            </picture>
            <div class="cat-hero-body">
                <h1 id="cat-title" class="cat-hero-title">Temukan Pekerjaan Berikutnya</h1>
                <p class="cat-hero-sub" id="cat-sub">Jelajahi lowongan yang sedang dibuka dan bandingkan dengan skill di profilmu.</p>
                <form class="cat-bar" id="cat-bar" role="search" aria-label="Cari lowongan">
                    <label class="cat-bar-q">
                        <x-icon name="search" class="w-[1.125rem] h-[1.125rem]" />
                        <input type="search" id="cat-search" placeholder="Cari posisi, perusahaan, atau keahlian" aria-label="Kata kunci" autocomplete="off" enterkeyhint="search">
                    </label>
                    <label class="cat-bar-loc">
                        <x-icon name="map-pin" class="w-[1.125rem] h-[1.125rem]" />
                        <select id="cat-hero-city" aria-label="Lokasi">
                            <option value="">Semua lokasi</option>
                        </select>
                    </label>
                    <button type="submit" class="ap-btn ap-btn-primary cat-bar-go">
                        <x-icon name="search" class="w-4 h-4" /><span>Cari</span>
                    </button>
                </form>
                <p class="cat-hero-stats" id="cat-stats" aria-live="polite"></p>
            </div>
        </section>

        <!-- Tamu: skor kecocokan butuh skill di profil -->
        <div id="cat-guest" class="ap-strip" hidden>
            <x-icon name="info" class="w-[1.125rem] h-[1.125rem]" />
            <span>Masuk sebagai pelamar untuk melihat skor kecocokan dan menyimpan lowongan.</span>
            <a href="/login?next=%2Fcatalog" class="ap-link ml-auto">Masuk</a>
        </div>

        <!-- Pelamar tanpa skill: skor belum bisa dihitung -->
        <div id="cat-noskill" class="ap-strip" hidden>
            <x-icon name="info" class="w-[1.125rem] h-[1.125rem]" />
            <span>Tambahkan skill di profil agar skor kecocokan bisa dihitung.</span>
            <a href="/profile#skill" class="ap-link ml-auto">Isi skill</a>
        </div>

        <div class="cat-layout">
            <!-- Filter di desktop; di layar kecil isi yang sama tampil di panel bawah -->
            <aside class="cat-side" aria-labelledby="cat-side-title">
                <div class="cat-side-head">
                    <h2 id="cat-side-title"><x-icon name="filter" class="w-[1.125rem] h-[1.125rem]" />Filter Lowongan</h2>
                    <button type="button" class="cat-reset" data-freset hidden>Reset</button>
                </div>
                <div id="cat-filters" class="cat-filters">
                    <div class="grid gap-3" aria-hidden="true">
                        @for ($i = 0; $i < 5; $i++)<div class="ap-skel h-4 w-{{ ['3/4', '1/2', '2/3', '1/2', '3/5'][$i] }}"></div>@endfor
                    </div>
                </div>
            </aside>

            <section class="cat-main" aria-label="Daftar lowongan">
                <div class="cat-tabs" role="tablist" aria-label="Daftar lowongan" id="cat-tabs">
                    <button type="button" role="tab" id="cat-tab-all" aria-selected="true" aria-controls="cat-list">
                        <x-icon name="briefcase" class="w-[1.125rem] h-[1.125rem]" /><span>Semua Lowongan</span><span class="n" id="cat-n-all"></span>
                    </button>
                    <button type="button" role="tab" id="cat-tab-saved" aria-selected="false" aria-controls="cat-list" hidden>
                        <svg class="w-[1.125rem] h-[1.125rem]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg><span>Tersimpan</span><span class="n" id="cat-n-saved"></span>
                    </button>
                </div>

                <div class="cat-tools">
                    <p id="cat-count" class="cat-count" aria-live="polite">Memuat lowongan...</p>
                    <div class="cat-tools-r" data-all-only>
                        <button type="button" id="cat-filter-btn" class="ap-btn ap-btn-secondary cat-filter-btn" aria-haspopup="dialog">
                            <x-icon name="filter" class="w-4 h-4" /> Filter <span id="cat-filter-n" class="cat-fn" hidden></span>
                        </button>
                        <label class="cat-sort">
                            <span>Urutkan:</span>
                            <select id="cat-sort" aria-label="Urutkan lowongan">
                                <option value="match" data-applicant-only>Paling cocok</option>
                                <option value="latest">Terbaru</option>
                                <option value="salary_high">Gaji tertinggi</option>
                                <option value="salary_low">Gaji terendah</option>
                            </select>
                        </label>
                    </div>
                </div>

                <!-- Filter aktif, bisa dihapus satu per satu -->
                <div class="cat-active" id="cat-active" aria-label="Filter aktif" hidden></div>

                <div id="cat-list" class="cat-list">
                    @for ($i = 0; $i < 4; $i++)
                        <div class="cat-card is-skel" aria-hidden="true">
                            <div class="ap-skel cat-logo"></div>
                            <div class="grid gap-2.5 flex-1">
                                <div class="ap-skel h-4 w-1/2"></div>
                                <div class="ap-skel h-3 w-1/3"></div>
                                <div class="ap-skel h-3 w-2/3"></div>
                                <div class="ap-skel h-4 w-2/5"></div>
                            </div>
                        </div>
                    @endfor
                </div>
            </section>
        </div>

        <div id="cat-layer"></div>
    </div>

    @push('scripts')
        @vite('resources/js/pages/catalog.js')
    @endpush
</x-layouts.app>
