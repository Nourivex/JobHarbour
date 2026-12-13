<x-layouts.app title="Detail Lowongan - JobHarbour" :portal="true">

    <div id="job-detail-root" data-job-id="{{ $jobId }}" class="ap-wrap ap-wide jd" aria-busy="true">

        <nav class="jd-crumbs" aria-label="Navigasi">
            <a id="detail-back" href="/catalog" class="jd-back"><x-icon name="arrow-left" class="w-4 h-4" />Kembali ke daftar lowongan</a>
            <ol class="jd-trail">
                <li><a href="/catalog">Lowongan</a></li>
                <li aria-current="page" id="detail-crumb">Detail lowongan</li>
            </ol>
        </nav>

        <!-- Tidak ditemukan / gagal dimuat -->
        <div id="detail-error" class="ap-empty" hidden>
            <x-icon name="alert-triangle" class="w-6 h-6" />
            <b id="detail-error-title">Lowongan tidak ditemukan</b>
            <span id="detail-error-text">Lowongan ini mungkin sudah ditutup, dihapus, atau tautannya salah.</span>
            <a href="/catalog" class="ap-btn ap-btn-secondary ap-btn-sm">Lihat lowongan lain</a>
        </div>

        <div id="detail-content" class="jd-grid">
            <article class="jd-main">
                <header id="detail-header" class="jd-head">
                    <div class="ap-skel jd-logo" aria-hidden="true"></div>
                    <div class="grid gap-2.5 flex-1" aria-hidden="true">
                        <div class="ap-skel h-7 w-2/3"></div>
                        <div class="ap-skel h-4 w-1/3"></div>
                        <div class="ap-skel h-4 w-1/2"></div>
                    </div>
                </header>

                <div class="jd-tabs" role="tablist" aria-label="Isi lowongan">
                    <button type="button" role="tab" id="jd-tab-detail" aria-selected="true" aria-controls="jd-panel-detail" tabindex="0">
                        <x-icon name="file-text" class="w-[1.125rem] h-[1.125rem]" />Detail Pekerjaan
                    </button>
                    <button type="button" role="tab" id="jd-tab-process" aria-selected="false" aria-controls="jd-panel-process" tabindex="-1">
                        <x-icon name="trending-up" class="w-[1.125rem] h-[1.125rem]" />Proses Rekrutmen
                    </button>
                </div>

                <div id="jd-panel-detail" role="tabpanel" aria-labelledby="jd-tab-detail" class="jd-panel">
                    <div class="ap-skel h-40" aria-hidden="true"></div>
                </div>
                <div id="jd-panel-process" role="tabpanel" aria-labelledby="jd-tab-process" class="jd-panel" hidden></div>

                <p class="jd-report" id="detail-report-line">
                    <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>
                    <span>Ada yang janggal dengan lowongan ini, misalnya diminta membayar biaya?</span>
                    <button type="button" id="detail-report" class="jd-report-btn">Laporkan ke admin</button>
                </p>
            </article>

            <aside class="jd-side" aria-label="Kecocokan dan aksi">
                <section id="detail-match" class="jd-card">
                    <div class="ap-skel h-48" aria-hidden="true"></div>
                </section>
                <section class="jd-card jd-tips" aria-labelledby="jd-tips-title">
                    <h2 id="jd-tips-title"><x-icon name="info" class="w-[1.125rem] h-[1.125rem]" />Tips Sebelum Melamar</h2>
                    <ul>
                        <li><x-icon name="check" class="w-4 h-4" /><span>Pastikan skill di profilmu lengkap dan terbaru, karena skor kecocokan dihitung dari situ.</span></li>
                        <li><x-icon name="check" class="w-4 h-4" /><span>Siapkan CV dalam format PDF, maksimal 2 MB.</span></li>
                        <li><x-icon name="check" class="w-4 h-4" /><span>Tulis surat lamaran singkat yang menyebut pengalaman paling relevan.</span></li>
                    </ul>
                </section>
            </aside>
        </div>
    </div>

    <!-- Dialog laporan lowongan -->
    <dialog id="report-dialog" class="report-dialog m-auto w-[min(520px,calc(100%-2rem))] rounded-2xl border border-[var(--ap-line)] bg-[var(--ap-bg)] p-0 text-[var(--ap-ink)]" aria-labelledby="report-title">
        <form id="report-form" class="p-5 sm:p-6 grid gap-4" novalidate>
            <div class="flex items-start justify-between gap-3">
                <div>
                    <h2 id="report-title" class="m-0 text-lg font-bold">Laporkan lowongan</h2>
                    <p class="ap-fine mt-0.5">Laporan dikirim ke admin JobHarbour dan tidak terlihat oleh perusahaan.</p>
                </div>
                <button type="button" data-report-close class="ap-icon-btn shrink-0" aria-label="Tutup">
                    <x-icon name="x" class="w-[1.125rem] h-[1.125rem]" />
                </button>
            </div>
            <fieldset class="ap-fieldset">
                <legend>Jenis masalah</legend>
                <div class="grid sm:grid-cols-2 gap-x-3">
                    @foreach (['scam' => 'Penipuan atau meminta biaya', 'misleading' => 'Informasi menyesatkan', 'discrimination' => 'Diskriminatif', 'spam' => 'Spam atau duplikat', 'other' => 'Lainnya'] as $value => $label)
                        <label class="ap-check"><input type="radio" name="category" value="{{ $value }}" @if ($loop->first) checked @endif><span>{{ $label }}</span></label>
                    @endforeach
                </div>
            </fieldset>
            <div>
                <label for="report-description" class="ap-label">Ceritakan yang janggal</label>
                <textarea id="report-description" name="description" rows="4" maxlength="2000" class="ap-textarea" placeholder="contoh: Saat dihubungi, recruiter meminta biaya pelatihan Rp500.000 sebelum wawancara."></textarea>
                <p id="report-error" class="ap-error min-h-5" role="alert"></p>
            </div>
            <div class="ap-actions">
                <button type="button" data-report-close class="ap-btn ap-btn-ghost">Batal</button>
                <button type="submit" id="report-submit" class="ap-btn ap-btn-danger">Kirim laporan</button>
            </div>
        </form>
        <div id="report-done" class="p-6 text-center" role="status" hidden>
            <x-icon name="check-circle" class="w-12 h-12 mx-auto text-[var(--ap-ok)]" />
            <p class="mt-3 mb-0 text-lg font-bold">Laporan terkirim</p>
            <p class="ap-fine mt-1">Terima kasih. Admin JobHarbour akan memeriksa lowongan ini.</p>
            <button type="button" data-report-close class="ap-btn ap-btn-secondary mt-5">Tutup</button>
        </div>
    </dialog>

    @push('scripts')
        @vite('resources/js/pages/job-detail.js')
    @endpush
</x-layouts.app>
