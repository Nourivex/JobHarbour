{{-- Pratinjau profil: tampilan baca saja dari data profil milik pengguna yang masuk. --}}
<x-layouts.app title="Pratinjau Profil - JobHarbour" :portal="true">
    <div class="ap-wrap pf" id="pv-root" aria-busy="true">
        <nav class="mb-4 flex flex-wrap items-center justify-between gap-3" aria-label="Navigasi">
            <a href="/profile" class="ap-link inline-flex items-center gap-1.5 text-[.875rem]"><span data-pi="back"></span>Kembali ke Profil</a>
            <a href="/profile/cv" class="ap-btn ap-btn-secondary ap-btn-sm"><span data-pi="file"></span>Buat CV ATS</a>
        </nav>

        <p class="ap-strip" role="note"><span data-pi="info"></span><span id="pv-note">Ini pratinjau isi profilmu, hanya bisa dilihat olehmu. Saat melamar, recruiter melihat nama, kota, skill, catatan, dan CV yang kamu kirim. Pengalaman, pendidikan, sertifikat, dan tautan belum ditampilkan di Portal Recruiter.</span></p>

        <header class="pf-hero" aria-labelledby="pv-name">
            <picture class="pf-hero-media" aria-hidden="true">
                <source media="(max-width: 767px)" srcset="/images/profile-banner-sm.webp" type="image/webp">
                <source srcset="/images/profile-banner.webp" type="image/webp">
                <img src="/images/profile-banner.jpg" alt="" width="1600" height="533" decoding="async">
            </picture>
            <div class="pf-hero-body">
                <div class="pf-avatar" id="pv-initials" aria-hidden="true"></div>
                <div class="pf-id">
                    <h1 id="pv-name" class="pf-name"><span class="ap-skel inline-block h-7 w-56 align-middle"></span><span class="sr-only">Memuat</span></h1>
                    <p id="pv-headline" class="pf-headline" hidden></p>
                    <ul id="pv-contact" class="pf-contact" aria-label="Kontak"></ul>
                </div>
            </div>
        </header>

        <div id="pv-state" class="mt-5" hidden></div>
        <div class="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-5 mt-5 items-start" id="pv-body">
            <div class="grid gap-5 min-w-0" id="pv-main"></div>
            <div class="grid gap-5 min-w-0" id="pv-side"></div>
        </div>
    </div>

    @push('scripts')
        @vite('resources/js/pages/profile-preview.js')
    @endpush
</x-layouts.app>
