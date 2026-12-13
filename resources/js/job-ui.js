/**
 * Helper tampilan lowongan yang dipakai bersama oleh halaman Katalog dan Detail Lowongan.
 * Semua nilai diturunkan dari data API; tidak ada data tambahan yang dikarang.
 */
import { util, saved } from './api.js';

const esc = util.escapeHtml;

export const EMPLOYMENT_SHORT = {
    'full-time': 'Full-time',
    'part-time': 'Part-time',
    contract: 'Kontrak',
    internship: 'Magang',
    remote: 'Remote',
};

// Palet ubin logo: dipilih tetap berdasarkan nama perusahaan supaya konsisten di semua halaman
const TILE_PALETTE = [
    { bg: '#E7F2FB', fg: '#1B65A6' },
    { bg: '#FFF1E6', fg: '#C8460B' },
    { bg: '#EEEAFD', fg: '#5B3FD1' },
    { bg: '#E7F5EC', fg: '#157F3B' },
    { bg: '#0C2238', fg: '#FFFFFF' },
    { bg: '#FDF2D9', fg: '#8A5A00' },
];

function hash(text) {
    let h = 0;
    for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) >>> 0;
    return h;
}

/** Inisial perusahaan tanpa kata badan usaha (PT, CV, Tbk). */
export function companyInitials(company = '') {
    const words = company.replace(/\b(PT|CV|Tbk|Persero)\b\.?/gi, '').trim().split(/\s+/).filter(Boolean);
    return (words.slice(0, 2).map((w) => w[0]).join('') || '?').toUpperCase();
}

/** Ubin inisial perusahaan, dipakai bila logo perusahaan tidak tersedia. */
export function companyTile(company, size = 'w-14 h-14 text-lg') {
    const tone = TILE_PALETTE[hash(company || '') % TILE_PALETTE.length];
    return `<span class="company-tile ${size} shrink-0 rounded-2xl flex items-center justify-center font-heading font-extrabold" style="background:${tone.bg};color:${tone.fg}" aria-hidden="true">${esc(companyInitials(company))}</span>`;
}

/**
 * Logo perusahaan bila backend mengirim company_logo_url, di atas ubin inisial.
 * Gambar yang gagal dimuat dibuang sehingga inisial di bawahnya tetap terlihat.
 */
export function companyLogo(job, size = 'w-14 h-14 text-lg') {
    const tile = companyTile(job?.company || '', `${size} relative overflow-hidden`);
    const url = job?.company_logo_url;
    if (!url || !/^\/api\/companies\/\d+\/logo/.test(url)) return tile;
    return tile.replace(/<\/span>$/, `<img src="${esc(url)}" alt="" loading="lazy" decoding="async" class="company-logo-img" onerror="this.remove()"></span>`);
}

/** Kode lowongan yang dibentuk dari tahun tayang dan ID database. */
export function jobCode(job) {
    const year = job.created_at ? new Date(job.created_at).getFullYear() : new Date().getFullYear();
    return `JOB-${year}-${String(job.id).padStart(5, '0')}`;
}

export function rupiah(n) {
    return 'Rp' + Number(n).toLocaleString('id-ID');
}

export function salaryRange(job) {
    if (!job.salary_min && !job.salary_max) return null;
    if (job.salary_min && job.salary_max) return `${rupiah(job.salary_min)} - ${rupiah(job.salary_max)}`;
    return rupiah(job.salary_min || job.salary_max);
}

export function remainingQuota(job) {
    return Math.max((Number(job.quota) || 0) - (Number(job.filled) || 0), 0);
}

/** Kategori skor memakai ambang yang sama dengan MatchmakingService (80 dan 50). */
export function scoreCategory(score) {
    if (score >= 80) return { key: 'excellent', label: 'Sangat Cocok', color: '#157F3B', soft: '#E7F5EC' };
    if (score >= 50) return { key: 'good', label: 'Cukup Cocok', color: '#1B65A6', soft: '#EBF3FB' };
    return { key: 'under', label: 'Belum Cocok', color: '#C8460B', soft: '#FFF3EA' };
}

/**
 * Lowongan tersimpan milik pelamar, disimpan di akun lewat /api/saved-jobs.
 * Panggil load() sekali per halaman; has() lalu membaca cache. toggle() baru mengubah cache
 * setelah server mengonfirmasi, jadi tampilan tidak pernah mengklaim tersimpan padahal gagal.
 */
const LEGACY_KEY = 'jh_saved_jobs';

export const savedJobs = {
    ids: new Set(),
    items: [],
    loaded: false,
    async load() {
        const res = await saved.list();
        this.items = Array.isArray(res.data) ? res.data : [];
        this.ids = new Set(this.items.map((i) => Number(i.job_id)));
        this.loaded = true;
        if (await this.importLegacy()) return this.load();
        return this.items;
    },
    /** Pindahkan simpanan lama dari localStorage (versi sebelumnya) ke akun, sekali saja. */
    async importLegacy() {
        let legacy = [];
        try {
            legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || '[]').map(Number).filter((n) => n > 0 && !this.ids.has(n));
            localStorage.removeItem(LEGACY_KEY);
        } catch (e) {
            return false;
        }
        if (!legacy.length) return false;
        // Lowongan yang sudah tidak tersedia ditolak server (404) dan dilewati
        await Promise.all(legacy.map((id) => saved.add(id).catch(() => null)));
        return true;
    },
    has(id) {
        return this.ids.has(Number(id));
    },
    async toggle(id) {
        const n = Number(id);
        if (this.ids.has(n)) {
            await saved.remove(n);
            this.ids.delete(n);
            this.items = this.items.filter((i) => Number(i.job_id) !== n);
        } else {
            await saved.add(n);
            this.ids.add(n);
        }
        return this.ids.has(n);
    },
};

export const ICONS = {
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    bookmark: '<path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    wallet: '<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M16 13h2M2 10h20M6 6V4h12v2"/>',
    // Ikon tambahan untuk Portal Pelamar V2
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
    file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4M12 17h.01"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    // Ikon katalog dan detail lowongan
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>',
    award: '<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13M12 8S10.5 3 8 3.8C6 4.5 7 8 12 8Zm0 0s1.5-5 4-4.2C18 4.5 17 8 12 8Z"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    building: '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M8 7h4M8 11h4M8 15h4M3 21h18"/>',
    doc: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h8.5a3.5 3.5 0 0 0 0-7h-9a3.5 3.5 0 0 1 0-7H16"/>',
    send: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4 18-7Z"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    ring: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
    chevdown: '<path d="m6 9 6 6 6-6"/>',
};

export function icon(name, cls = 'w-4 h-4') {
    return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}


/**
 * Lencana Asal Sumber Lowongan Kerja (Source Transparency).
 * Menghindari klaim sepihak dan memisahkan lowongan mitra langsung, portal karir resmi, dan demo.
 */
export function jobSourceBadge(job) {
    if (job.is_demo || job.verification_status === 'demo_sample') {
        return '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[.6875rem] font-bold bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60" title="Data simulasi terverifikasi untuk pengujian dan demonstrasi"><svg class="w-3 h-3 text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>Data Demo</span>';
    }

    if (job.source_type === 'external' || job.job_source_type === 'official_career_page') {
        return '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[.6875rem] font-bold bg-sky-50 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60" title="Diverifikasi langsung dari website karir resmi perusahaan"><svg class="w-3 h-3 text-sky-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>Sumber Karier Resmi</span>';
    }

    if (job.source_type === 'partner' || job.verification_status === 'verified_partner') {
        return '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[.6875rem] font-bold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60" title="Mitra terverifikasi JobHarbour"><svg class="w-3 h-3 text-emerald-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>Mitra Terverifikasi</span>';
    }

    if (job.verification_status === 'verified_official') {
        return '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[.6875rem] font-bold bg-blue-50 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60" title="Perusahaan telah diverifikasi legalitasnya resmi oleh JobHarbour"><svg class="w-3 h-3 text-blue-600 dark:text-blue-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>Terverifikasi Resmi</span>';
    }

    if (job.verification_status === 'unverified') {
        return '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[.6875rem] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700" title="Lowongan reguler masa uji coba"><svg class="w-3 h-3 text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>Lowongan Reguler</span>';
    }

    return '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[.6875rem] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"><svg class="w-3 h-3 text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>Dipublikasikan Perusahaan</span>';
}

/**
 * Lencana Status Lamaran Pelamar ("Sudah Dilamar").
 * Menandakan pelamar sudah pernah mengajukan berkas ke lowongan ini.
 */
export function jobAppliedBadge(applied = false) {
    if (!applied) return '';
    return '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[.6875rem] font-bold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60" title="Anda telah mengajukan lamaran untuk posisi ini"><svg class="w-3 h-3 text-emerald-600 dark:text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>Sudah Dilamar</span>';
}
