/**
 * Penyusun CV ATS dari data profil pelamar. Murni (tanpa DOM) supaya bisa diuji di Node.
 * Aturan ATS: satu kolom, judul bagian standar, teks biasa, tanpa tabel/ikon/foto,
 * tanggal konsisten, dan hanya data yang benar-benar diisi pelamar (bagian kosong tidak ditampilkan).
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const EMPLOYMENT = { 'full-time': 'Penuh waktu', 'part-time': 'Paruh waktu', contract: 'Kontrak', internship: 'Magang', freelance: 'Freelance', organization: 'Organisasi' };
const KINDS = { certification: 'Sertifikat', award: 'Penghargaan', project: 'Proyek', other: '' };

export const SECTION_LABELS = {
    summary: 'Ringkasan',
    skills: 'Keahlian',
    experiences: 'Pengalaman',
    educations: 'Pendidikan',
    achievements: 'Sertifikat dan Prestasi',
    links: 'Tautan',
};

export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function formatMonth(ym) {
    if (!ym) return '';
    const [y, m] = String(ym).split('-').map(Number);
    if (!y) return '';
    return m >= 1 && m <= 12 ? `${MONTHS[m - 1]} ${y}` : String(y);
}

/** Baris deskripsi menjadi poin; tanda poin buatan pengguna (-, *, •) dibuang agar tidak dobel. */
export function toBullets(text) {
    return String(text || '').split(/\r?\n/).map((l) => l.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean);
}

const skillNames = (skills) => (Array.isArray(skills) ? skills : [])
    .map((s) => (typeof s === 'string' ? s : (s?.name || s?.skill || '')).trim()).filter(Boolean);

const safeUrl = (u) => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '');
const plainUrl = (u) => u.replace(/^https?:\/\//i, '').replace(/\/$/, '');

/** Bagian yang punya isi, untuk menentukan pilihan yang bisa dinyalakan. */
export function availableSections(data) {
    const u = data.user || {};
    return {
        summary: !!String(u.bio || '').trim(),
        skills: skillNames(u.skills).length > 0,
        experiences: (data.experiences || []).length > 0,
        educations: (data.educations || []).length > 0,
        achievements: (data.achievements || []).length > 0,
        links: (data.links || []).length > 0,
    };
}

export function buildCvHtml(data, show = {}) {
    const e = escapeHtml;
    const u = data.user || {};
    const has = availableSections(data);
    const on = (k) => has[k] && show[k] !== false;
    const links = (data.links || []).map((l) => safeUrl(l.url)).filter(Boolean);
    const contact = [u.email, u.phone, u.location, ...(on('links') ? links.map(plainUrl) : [])].filter(Boolean).map(e).join(' | ');

    const parts = [`<h1>${e(u.name || 'Nama belum diisi')}</h1>`];
    if (contact) parts.push(`<p class="cv-contact">${contact}</p>`);

    if (on('summary')) parts.push(`<h2>${SECTION_LABELS.summary}</h2><p>${e(String(u.bio).trim())}</p>`);
    if (on('skills')) parts.push(`<h2>${SECTION_LABELS.skills}</h2><p>${skillNames(u.skills).map(e).join(', ')}</p>`);

    if (on('experiences')) {
        parts.push(`<h2>${SECTION_LABELS.experiences}</h2>`);
        data.experiences.forEach((x) => {
            const when = `${formatMonth(x.start_date)} - ${x.is_current ? 'Sekarang' : formatMonth(x.end_date)}`;
            const sub = [x.company, EMPLOYMENT[x.employment_type], x.location].filter(Boolean).map(e).join(', ');
            const bullets = toBullets(x.description);
            parts.push(`<div class="cv-item"><div class="cv-row"><h3>${e(x.title)}</h3><span class="cv-when">${e(when)}</span></div>`
                + `${sub ? `<p class="cv-sub">${sub}</p>` : ''}`
                + `${bullets.length ? `<ul>${bullets.map((b) => `<li>${e(b)}</li>`).join('')}</ul>` : ''}</div>`);
        });
    }

    if (on('educations')) {
        parts.push(`<h2>${SECTION_LABELS.educations}</h2>`);
        data.educations.forEach((x) => {
            const when = x.start_year ? `${x.start_year} - ${x.end_year || 'Sekarang'}` : (x.end_year ? String(x.end_year) : '');
            const sub = [[x.degree, x.field_of_study].filter(Boolean).join(' '), x.grade ? `Nilai ${x.grade}` : ''].filter(Boolean).map(e).join(', ');
            parts.push(`<div class="cv-item"><div class="cv-row"><h3>${e(x.institution)}</h3>${when ? `<span class="cv-when">${e(when)}</span>` : ''}</div>`
                + `${sub ? `<p class="cv-sub">${sub}</p>` : ''}${x.description ? `<p>${e(x.description)}</p>` : ''}</div>`);
        });
    }

    if (on('achievements')) {
        parts.push(`<h2>${SECTION_LABELS.achievements}</h2>`);
        data.achievements.forEach((x) => {
            const sub = [KINDS[x.kind], x.issuer].filter(Boolean).map(e).join(', ');
            const url = safeUrl(x.url);
            parts.push(`<div class="cv-item"><div class="cv-row"><h3>${e(x.title)}</h3>${x.date ? `<span class="cv-when">${e(formatMonth(x.date))}</span>` : ''}</div>`
                + `${sub ? `<p class="cv-sub">${sub}</p>` : ''}${x.description ? `<p>${e(x.description)}</p>` : ''}${url ? `<p class="cv-sub">${e(plainUrl(url))}</p>` : ''}</div>`);
        });
    }

    return parts.join('');
}

/** Pemeriksaan isi yang nyata (bukan skor ATS): apa yang masih kosong atau sebaiknya dilengkapi. */
export function cvChecks(data) {
    const u = data.user || {};
    const exps = data.experiences || [];
    return [
        { ok: !!(u.email && u.phone), label: 'Email dan nomor telepon tercantum', fix: '/profile#data-diri' },
        { ok: String(u.bio || '').trim().length >= 30, label: 'Ringkasan diri terisi', fix: '/profile#data-diri' },
        { ok: skillNames(u.skills).length >= 3, label: 'Minimal 3 keahlian', fix: '/profile#skill' },
        { ok: exps.length > 0, label: 'Ada pengalaman (termasuk magang atau organisasi)', fix: '/profile#pengalaman' },
        { ok: exps.length > 0 && exps.every((x) => toBullets(x.description).length > 0), label: 'Setiap pengalaman punya uraian tugas', fix: '/profile#pengalaman' },
        { ok: (data.educations || []).length > 0, label: 'Ada riwayat pendidikan', fix: '/profile#pendidikan' },
    ];
}
