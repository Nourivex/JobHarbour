<x-layouts.app title="CV ATS - JobHarbour" :portal="true">
    <div class="ap-wrap" id="cvb-root" aria-busy="true">
        <div data-noprint>
            <nav class="mb-4" aria-label="Navigasi">
                <a href="/profile" class="ap-link inline-flex items-center gap-1.5 text-[.875rem]"><x-icon name="arrow-left" class="w-4 h-4" /> Profil</a>
            </nav>
            <header class="ap-head">
                <div>
                    <h1 class="ap-h1">CV ATS</h1>
                    <p class="ap-sub">Disusun otomatis dari profilmu. Ubah isinya di halaman Profil, lalu kembali ke sini.</p>
                </div>
            </header>
        </div>

        <div id="cvb-state" class="mb-4" data-noprint hidden></div>

        <div class="grid lg:grid-cols-[300px_minmax(0,1fr)] gap-5 items-start">
            <aside class="grid gap-4 lg:sticky lg:top-[5.5rem]" data-noprint aria-label="Pengaturan CV">
                <section class="ap-card ap-card-pad">
                    <h2 class="ap-h2 mb-2">Bagian yang ditampilkan</h2>
                    <div id="cvb-toggles" class="ap-fieldset"></div>
                </section>
                <section class="ap-card ap-card-pad" id="cvb-check-box">
                    <h2 class="ap-h2 mb-2">Periksa sebelum dipakai</h2>
                    <ul id="cvb-check" class="m-0 p-0 list-none grid gap-1.5 text-[.8438rem]"></ul>
                </section>
                <section class="ap-card ap-card-pad grid gap-2">
                    <button type="button" id="cvb-print" class="ap-btn ap-btn-primary ap-btn-block"><x-icon name="download" class="w-4 h-4" />Unduh PDF</button>
                    <p class="ap-fine m-0">Di dialog cetak, pilih tujuan <b>Simpan sebagai PDF</b>. Setelah itu unggah PDF-nya di Profil, bagian Dokumen CV, agar bisa dipilih saat melamar.</p>
                    <a href="/profile#cv" class="ap-btn ap-btn-ghost ap-btn-block">Ke Dokumen CV</a>
                </section>
                <section class="ap-card ap-card-pad">
                    <h2 class="ap-h2 mb-2">Kenapa formatnya polos</h2>
                    <p class="ap-fine m-0">Sistem ATS membaca teks, bukan desain. CV ini satu kolom, memakai judul bagian standar, tanpa tabel, ikon, atau foto, dan teksnya bisa dipilih di PDF.</p>
                </section>
            </aside>

            <div class="min-w-0">
                <article id="cv-sheet" class="cv-sheet" aria-label="Pratinjau CV">
                    <div class="ap-skel h-6 w-1/2 mb-2"></div>
                    <div class="ap-skel h-4 w-2/3"></div>
                </article>
            </div>
        </div>
    </div>

    @push('scripts')
        @vite('resources/js/pages/cv-builder.js')
    @endpush
</x-layouts.app>
