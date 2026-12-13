/**
 * Logika bersama halaman Profil dan Pratinjau Profil. Murni (tanpa DOM) supaya bisa diuji di Node.
 * Kelengkapan profil dihitung dari data yang dikembalikan API, bukan angka tetap.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export const EMPLOYMENT = { 'full-time': 'Penuh waktu', 'part-time': 'Paruh waktu', contract: 'Kontrak', internship: 'Magang', freelance: 'Freelance', organization: 'Organisasi' };
export const LINKS = { linkedin: 'LinkedIn', github: 'GitHub', portfolio: 'Portofolio', website: 'Situs pribadi', other: 'Lainnya' };
export const KINDS = { certification: 'Sertifikat', award: 'Penghargaan', project: 'Proyek', other: 'Lainnya' };
export const DEGREES = ['SMA/SMK', 'D3', 'D4', 'S1', 'S2', 'S3', 'Lainnya'];

export const skillList = (skills) => (Array.isArray(skills) ? skills : [])
    .map((s) => (typeof s === 'string' ? s : (s?.name || s?.skill || '')).trim()).filter(Boolean);

export const norm = (s) => String(s || '').toLowerCase().trim();

export function formatMonth(ym) {
    if (!ym) return '';
    const [y, m] = String(ym).split('-').map(Number);
    if (!y) return '';
    return m >= 1 && m <= 12 ? `${MONTHS[m - 1]} ${y}` : String(y);
}

/** Lama bekerja dari "Y-m" sampai "Y-m" (atau bulan ini bila masih berlangsung). Bulan awal dan akhir ikut dihitung. */
export function duration(start, end, now = new Date()) {
    const parse = (ym) => { const [y, m] = String(ym || '').split('-').map(Number); return y && m ? y * 12 + (m - 1) : null; };
    const a = parse(start);
    const b = end ? parse(end) : now.getFullYear() * 12 + now.getMonth();
    if (a === null || b === null || b < a) return '';
    const total = b - a + 1;
    const y = Math.floor(total / 12);
    const m = total % 12;
    return [y ? `${y} tahun` : '', m ? `${m} bulan` : ''].filter(Boolean).join(' ');
}

/** Judul pengalaman yang sedang berjalan, atau yang paling baru, sebagai headline. Kosong bila belum ada pengalaman. */
export function headline(experiences) {
    const list = Array.isArray(experiences) ? experiences : [];
    if (!list.length) return '';
    const current = list.find((x) => x.is_current);
    if (current) return current.title;
    return [...list].sort((a, b) => String(b.end_date || '').localeCompare(String(a.end_date || '')))[0].title;
}

export function safeUrl(u) {
    return /^https?:\/\//i.test(String(u || '')) ? String(u) : '';
}

export function urlHost(u) {
    return String(u || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
}

/**
 * Pemeriksaan kelengkapan. `unknown` = datanya gagal dimuat, jadi tidak dihitung sebagai kosong
 * dan persentase tidak ditampilkan (pct = null).
 */
export function completion({ user = {}, data = {}, errors = {}, cvs = null, cvError = false }) {
    const n = (k) => (Array.isArray(data[k]) ? data[k].length : 0);
    const checks = [
        { key: 'contact', ok: !!(user.phone && user.location), label: 'Nomor telepon dan kota', target: 'data-diri' },
        { key: 'bio', ok: String(user.bio || '').trim().length >= 30, label: 'Ringkasan diri (minimal 30 karakter)', target: 'data-diri' },
        { key: 'skills', ok: skillList(user.skills).length >= 3, label: 'Minimal 3 skill tersimpan', target: 'skill' },
        { key: 'experiences', ok: n('experiences') > 0, unknown: !!errors.experiences, label: 'Minimal 1 pengalaman', target: 'pengalaman' },
        { key: 'educations', ok: n('educations') > 0, unknown: !!errors.educations, label: 'Minimal 1 pendidikan', target: 'pendidikan' },
        { key: 'links', ok: n('links') > 0, unknown: !!errors.links, label: 'Minimal 1 tautan profesional', target: 'tautan' },
        { key: 'cv', ok: Array.isArray(cvs) && cvs.length > 0, unknown: !!cvError, label: 'CV tersimpan di profil', target: 'cv' },
    ];
    const done = checks.filter((c) => c.ok).length;
    const unknown = checks.some((c) => c.unknown);
    return { checks, done, total: checks.length, pct: unknown ? null : Math.round((done / checks.length) * 100) };
}

/**
 * Skill yang paling sering diminta lowongan terbuka dan belum dimiliki.
 * `score(skills, requirements)` disuntikkan dari matchmaking agar algoritma tidak disalin.
 */
export function recommendSkills({ skills = [], jobs = [], skillName = (r) => r?.name || r, score = null, limit = 6 }) {
    const owned = new Set(skills.map(norm));
    const demand = new Map();
    jobs.forEach((j) => (j.requirements || []).forEach((r) => {
        const name = String(skillName(r) || '').trim();
        if (!name || owned.has(norm(name))) return;
        const d = demand.get(norm(name)) || { name, jobs: [] };
        if (!d.jobs.includes(j)) d.jobs.push(j);
        demand.set(norm(name), d);
    }));
    return [...demand.values()]
        .sort((a, b) => b.jobs.length - a.jobs.length || a.name.localeCompare(b.name))
        .slice(0, limit)
        .map((d) => ({
            name: d.name,
            count: d.jobs.length,
            gain: score ? Math.round(d.jobs.reduce((s, j) => s + (score([...skills, d.name], j.requirements) - score(skills, j.requirements)), 0) / d.jobs.length) : null,
        }));
}

/** Semua nama skill dari syarat lowongan, untuk saran isian. Diurutkan dari yang paling sering. */
export function skillCatalog(jobs = [], skillName = (r) => r?.name || r) {
    const count = new Map();
    jobs.forEach((j) => (j.requirements || []).forEach((r) => {
        const name = String(skillName(r) || '').trim();
        if (!name) return;
        const k = norm(name);
        const c = count.get(k) || { name, n: 0 };
        c.n += 1;
        count.set(k, c);
    }));
    return [...count.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).map((c) => c.name);
}

export function fileSize(bytes) {
    const b = Number(bytes) || 0;
    if (b >= 1024 * 1024) return `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
    return `${Math.max(1, Math.round(b / 1024))} KB`;
}

/* Ikon garis 24px. Ikon merek dibuat sederhana (bukan logo resmi berwarna). */
const P = {
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7l10-5Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    cap: '<path d="M22 10 12 5 2 10l10 5 10-5Z"/><path d="M6 12v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.5 13 17 22l-5-3-5 3 1.5-9"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M9.9 9.9a3 3 0 1 0 4.2 4.2"/><path d="M10.7 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a13 13 0 0 1-1.7 2.7"/><path d="M6.6 6.6A13.5 13.5 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="m2 2 20 20"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    more: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20Z"/>',
    linkedin: '<rect x="2" y="2" width="20" height="20" rx="3"/><path d="M7 10v7M7 7v.01M11 17v-4a2 2 0 0 1 4 0v4M11 10v7"/>',
    github: '<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
    folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2Z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
    back: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
};

export const LINK_ICON = { linkedin: 'linkedin', github: 'github', portfolio: 'folder', website: 'globe', other: 'link' };

export function pIcon(name, cls = 'w-4 h-4') {
    return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name] || ''}</svg>`;
}
