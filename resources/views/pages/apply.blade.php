<x-layouts.app title="Lamar Lowongan - JobHarbour" :portal="true">

    <div class="ap-wrap max-w-[65rem]" id="apply-root" aria-busy="true">
        <nav class="mb-4" aria-label="Navigasi">
            <a id="apply-back" href="/catalog" class="ap-link inline-flex items-center gap-1.5 text-[.875rem]">
                <x-icon name="arrow-left" class="w-4 h-4" /> Kembali ke lowongan
            </a>
        </nav>

        <!-- Keadaan khusus: gagal dimuat, lowongan ditutup, sudah pernah melamar -->
        <div id="apply-state" hidden></div>

        <!-- Langkah 1: isi lamaran -->
        <div id="apply-step-form" class="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start" hidden>
            <form id="apply-form" class="grid gap-4 min-w-0" novalidate>
                <header>
                    <p class="ap-fine mb-1">Langkah 1 dari 2</p>
                    <h1 class="ap-h1">Lengkapi lamaran</h1>
                    <p class="ap-sub" id="apply-job-line">Memuat lowongan...</p>
                </header>

                <section class="ap-card ap-card-pad sm:p-5" aria-labelledby="apply-skill-title">
                    <h2 id="apply-skill-title" class="ap-h2 mb-1">Skill yang dikirim</h2>
                    <p class="ap-fine mb-3">Diambil dari profilmu. Skill yang kamu tambahkan di sini juga disimpan ke profil sebelum lamaran dikirim.</p>
                    <div id="apply-skills" class="ap-tags mb-3"></div>
                    <label for="apply-skill-input" class="ap-label">Tambah skill</label>
                    <div class="flex gap-2">
                        <input type="text" id="apply-skill-input" class="ap-input" placeholder="contoh: Laravel" autocomplete="off" maxlength="60">
                        <button type="button" id="apply-skill-add" class="ap-btn ap-btn-secondary shrink-0"><x-icon name="plus" class="w-4 h-4" />Tambah</button>
                    </div>
                    <div id="apply-suggest" class="mt-3" hidden>
                        <p class="ap-fine mb-1.5">Diminta lowongan ini dan belum ada di profilmu. Tambahkan hanya yang benar-benar kamu kuasai:</p>
                        <div class="ap-chips" id="apply-suggest-list"></div>
                    </div>
                </section>

                <section class="ap-card ap-card-pad sm:p-5" aria-labelledby="apply-cv-title">
                    <h2 id="apply-cv-title" class="ap-h2 mb-1">CV <span class="ap-meta font-medium">(opsional)</span></h2>
                    <p class="ap-fine mb-3">Format PDF, maksimal 2 MB.</p>
                    <fieldset id="apply-cv-saved" class="ap-fieldset mb-3" hidden>
                        <legend class="ap-fine mb-1.5">CV dari profilmu</legend>
                        <div id="apply-cv-saved-list" class="grid gap-1.5"></div>
                    </fieldset>
                    <input type="file" id="apply-cv-input" accept="application/pdf,.pdf" class="sr-only" aria-describedby="apply-cv-error">
                    <label for="apply-cv-input" id="apply-cv-drop" class="flex flex-col items-center gap-1.5 text-center cursor-pointer rounded-[.625rem] border border-dashed border-[var(--ap-line-strong)] px-4 py-6 hover:border-[var(--ap-sea)]">
                        <x-icon name="upload" class="w-6 h-6 text-[var(--ap-ink-2)]" />
                        <b class="text-[.875rem]">Pilih file PDF</b>
                        <span class="ap-fine">atau seret file ke sini</span>
                    </label>
                    <div id="apply-cv-file" class="ap-box flex items-center gap-3" hidden>
                        <x-icon name="file-text" class="w-5 h-5 text-[var(--ap-sea)] shrink-0" />
                        <div class="min-w-0 flex-1"><b id="apply-cv-name" class="block truncate text-[.875rem]"></b><span id="apply-cv-size" class="ap-fine"></span></div>
                        <button type="button" id="apply-cv-remove" class="ap-btn ap-btn-ghost ap-btn-sm">Ganti</button>
                    </div>
                    <p id="apply-cv-error" class="ap-error" role="alert"></p>
                </section>

                <section class="ap-card ap-card-pad sm:p-5">
                    <label for="apply-cover" class="ap-h2 mb-1">Catatan untuk recruiter <span class="ap-meta font-medium">(opsional)</span></label>
                    <p class="ap-fine mb-3">Pengalaman paling relevan atau alasan kamu tertarik dengan posisi ini.</p>
                    <textarea id="apply-cover" rows="5" class="ap-textarea"></textarea>
                    <p class="ap-fine mt-1 text-right"><span id="apply-cover-n" class="ap-num">0</span> karakter</p>
                </section>

                <div class="flex flex-wrap justify-end gap-2">
                    <a href="/catalog" id="apply-cancel" class="ap-btn ap-btn-ghost">Batal</a>
                    <button type="submit" class="ap-btn ap-btn-primary ap-btn-lg">Periksa lamaran<x-icon name="arrow-right" class="w-4 h-4" /></button>
                </div>
            </form>

            <aside class="lg:sticky lg:top-[5.5rem] grid gap-4" aria-label="Ringkasan">
                <section class="ap-card ap-card-pad" aria-live="polite">
                    <h2 class="ap-h2 mb-3">Skor kecocokan</h2>
                    <div class="flex items-end justify-between gap-3">
                        <div><b id="apply-score" class="block text-[2rem] leading-none ap-num">0%</b><span id="apply-score-label" class="ap-meta"></span></div>
                        <div id="apply-gauge" class="ap-gauge pb-1" aria-hidden="true"><div class="bar w-[6.875rem]"><i style="width:0%"></i></div></div>
                    </div>
                    <p id="apply-score-desc" class="mt-3 mb-0 text-[.8438rem]"></p>
                </section>
                <section class="ap-card ap-card-pad">
                    <h2 class="ap-h2 mb-2">Syarat lowongan</h2>
                    <div id="apply-reqs" class="ap-tags"></div>
                </section>
            </aside>
        </div>

        <!-- Langkah 2: periksa dan kirim -->
        <div id="apply-step-review" class="max-w-[40rem] mx-auto" hidden>
            <p class="ap-fine mb-1">Langkah 2 dari 2</p>
            <h1 class="ap-h1" tabindex="-1" id="apply-review-title">Periksa sebelum mengirim</h1>
            <p class="ap-sub mb-4">Lamaran yang sudah dikirim tidak bisa diubah. Pembatalan hanya bisa selama tahap Seleksi berkas.</p>
            <div class="ap-card ap-card-pad sm:p-5 grid gap-4" id="apply-review"></div>
            <p id="apply-submit-error" class="ap-alert mt-4" role="alert" hidden></p>
            <div class="flex flex-wrap justify-end gap-2 mt-4">
                <button type="button" id="apply-edit" class="ap-btn ap-btn-secondary">Ubah</button>
                <button type="button" id="apply-submit" class="ap-btn ap-btn-primary ap-btn-lg">Kirim lamaran</button>
            </div>
        </div>

        <!-- Berhasil (hanya tampil setelah server mengonfirmasi) -->
        <div id="apply-step-done" class="max-w-[35rem] mx-auto text-center grid gap-3 justify-items-center py-6" hidden>
            <span class="w-14 h-14 rounded-full grid place-items-center bg-[var(--ap-ok-bg)] text-[var(--ap-ok)]"><x-icon name="check" class="w-7 h-7" /></span>
            <h1 class="ap-h1" tabindex="-1" id="apply-done-title">Lamaran terkirim</h1>
            <p class="ap-sub m-0" id="apply-done-text"></p>
            <div class="flex flex-wrap justify-center gap-2 mt-2">
                <a href="/my-dock" id="apply-done-link" class="ap-btn ap-btn-primary">Lihat status lamaran</a>
                <a href="/catalog" class="ap-btn ap-btn-secondary">Cari lowongan lain</a>
            </div>
        </div>
    </div>

    @push('scripts')
        @vite('resources/js/pages/apply.js')
    @endpush
</x-layouts.app>
