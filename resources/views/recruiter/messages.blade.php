<x-layouts.workspace title="Pesan - Portal Recruiter JobHarbour" active="messages" crumb="Pesan">
    <div class="ws-page-head">
        <div>
            <h1 class="ws-h1">Pesan</h1>
            <p class="ws-lead">Percakapan dengan pelamar, satu percakapan untuk setiap lamaran. Untuk memulai percakapan baru, buka kandidat lalu pilih tab Pesan.</p>
        </div>
    </div>

    <div id="wm-page" class="wm-page">
        <section class="wm-list" aria-label="Daftar percakapan">
            <div class="wm-list-head">
                <label for="wm-search" class="sr-only">Cari percakapan</label>
                <input id="wm-search" type="search" class="ws-input" placeholder="Cari nama pelamar atau lowongan" autocomplete="off">
                <div class="ws-seg" role="group" aria-label="Saring percakapan" id="wm-filter">
                    <button type="button" data-filter="all" aria-pressed="true">Semua</button>
                    <button type="button" data-filter="unread" aria-pressed="false">Belum dibaca</button>
                </div>
            </div>
            <div id="wm-list" class="wm-list-body" aria-live="polite">
                <div class="p-4 space-y-3"><div class="h-14 rounded-xl animate-skeleton ws-skel"></div><div class="h-14 rounded-xl animate-skeleton ws-skel"></div><div class="h-14 rounded-xl animate-skeleton ws-skel"></div></div>
            </div>
        </section>

        <section id="wm-pane" class="wm-pane" aria-label="Isi percakapan">
            <div id="wm-pane-empty" class="wm-chat"><div class="wm-empty"><i data-lucide="messages-square" class="w-7 h-7"></i><b>Pilih percakapan</b><span>Pilih percakapan di sebelah kiri untuk membaca dan membalas pesan pelamar.</span></div></div>
        </section>
    </div>

    @push('scripts')
        @vite('resources/js/pages/recruiter/messages.js')
    @endpush
</x-layouts.workspace>
