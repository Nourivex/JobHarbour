<x-layouts.app title="Lamaran Saya - JobHarbour" :portal="true">

    <div class="ap-wrap ap-wide dk" id="dock-root">
        <div class="dk-shell" id="dock-shell">
            <section class="dk-list-col" id="dock-list-col" aria-label="Daftar lamaran">
                <header class="dk-head">
                    <div>
                        <h1>Lamaran Saya</h1>
                        <p>Pantau perjalanan setiap lamaran dan pesan dari tim rekrutmen.</p>
                    </div>
                    <a href="/catalog" class="ap-btn ap-btn-secondary">
                        <x-icon name="search" class="w-4 h-4" />
                        <span>Cari lowongan</span>
                    </a>
                </header>

                <!-- Wawancara terdekat (dari jadwal yang diatur recruiter) -->
                <div id="dock-agenda" class="ap-strip hidden" role="status"></div>

                <!-- Ringkasan sekaligus saringan kelompok -->
                <div class="dk-stats" id="dock-stats" role="group" aria-label="Saring kelompok lamaran">
                    <button type="button" class="dk-stat" data-cat="all" aria-pressed="true"><span>Semua</span><b data-count="all">0</b></button>
                    <button type="button" class="dk-stat" data-cat="run" aria-pressed="false" style="--c: var(--ap-sea)"><span><i></i>Berjalan</span><b data-count="run">0</b></button>
                    <button type="button" class="dk-stat" data-cat="offer" aria-pressed="false" style="--c: var(--ap-primary)"><span><i></i>Penawaran</span><b data-count="offer">0</b></button>
                    <button type="button" class="dk-stat" data-cat="rejected" aria-pressed="false" style="--c: var(--ap-err)"><span><i></i>Ditolak</span><b data-count="rejected">0</b></button>
                    <button type="button" class="dk-stat" data-cat="done" aria-pressed="false" style="--c: var(--ap-ok)"><span><i></i>Selesai</span><b data-count="done">0</b></button>
                </div>

                <!-- Saringan ringkas saat detail terbuka di layar lebar -->
                <label class="dk-cat-pick">
                    <x-icon name="briefcase" class="w-[1.125rem] h-[1.125rem]" />
                    <select id="dock-cat" aria-label="Kelompok lamaran">
                        <option value="all">Semua</option>
                        <option value="run">Berjalan</option>
                        <option value="offer">Penawaran</option>
                        <option value="rejected">Ditolak</option>
                        <option value="done">Selesai</option>
                    </select>
                </label>

                <div class="dk-tools">
                    <label class="ap-search">
                        <x-icon name="search" class="w-[1.125rem] h-[1.125rem]" />
                        <input type="search" id="dock-search" placeholder="Cari posisi atau perusahaan" aria-label="Cari lamaran" autocomplete="off">
                    </label>
                    <select id="dock-sort" class="ap-select" aria-label="Urutkan lamaran">
                        <option value="updated">Terakhir diperbarui</option>
                        <option value="newest">Terbaru dilamar</option>
                        <option value="oldest">Terlama dilamar</option>
                        <option value="unread">Pesan belum dibaca</option>
                    </select>
                </div>
                <p id="dock-count-line" class="ap-fine mb-2" aria-live="polite"></p>

                <div id="dock-list" class="dk-list" aria-busy="true">
                    @for ($i = 0; $i < 3; $i++)
                        <div class="ap-card ap-card-pad grid gap-2.5" aria-hidden="true">
                            <div class="ap-skel h-4 w-1/2"></div>
                            <div class="ap-skel h-3 w-1/3"></div>
                            <div class="ap-skel h-3 w-3/4"></div>
                        </div>
                    @endfor
                </div>

            </section>

            <!-- Detail lamaran terpilih (diisi oleh my-dock.js) -->
            <section class="dk-detail-col" id="dock-detail-col" aria-live="polite"></section>
        </div>

        <!-- Latar dekoratif kiri bawah (hanya saat detail terbuka di layar lebar) -->
        <img class="dk-illus" src="/images/dock-illus.webp" alt="" aria-hidden="true" decoding="async" width="560" height="422">
    </div>

    @push('scripts')
        @vite('resources/js/pages/my-dock.js')
    @endpush
</x-layouts.app>
