/**
 * Profil Pelamar (Professional Profile Workspace).
 * Data dari API: /auth/me, /profile, /profile/skills, /profile/{section}, /profile/cv-documents,
 * /auth/password, /auth/logout-all. Lowongan terbuka (/jobs) hanya dipakai untuk saran skill.
 * Recruiter dan admin juga bisa membuka halaman ini, tetapi hanya melihat Data Diri, Skill, dan Keamanan.
 * Algoritma Weighted Jaccard tidak diubah: rekomendasi memakai matchmaking.calculate yang sudah ada.
 */
import JH, { auth, profile, jobs, matchmaking, session, util, toast, confirm, downloadProtected, fetchProtectedBlob } from '../api.js';
import {
    EMPLOYMENT, LINKS, KINDS, DEGREES, LINK_ICON, skillList, norm, formatMonth, duration, headline,
    safeUrl, urlHost, completion, recommendSkills, skillCatalog, fileSize, pIcon,
} from '../profile-ui.js';
import { toBullets } from '../cv-ats.js';

const esc = util.escapeHtml;
const el = (id) => document.getElementById(id);
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAX_CV = 5;
const MAX_CV_BYTES = 2 * 1024 * 1024;

function hydrateIcons(root = document) {
    root.querySelectorAll('[data-pi]').forEach((n) => {
        if (n.dataset.piDone === n.dataset.pi) return;
        n.innerHTML = pIcon(n.dataset.pi);
        n.dataset.piDone = n.dataset.pi;
    });
}

/* ------------------------------------------------------------------ definisi bagian */
const SECTIONS = {
    experiences: {
        title: 'pengalaman', icon: 'briefcase',
        empty: 'Belum ada pengalaman. Magang, freelance, dan organisasi juga bisa dicantumkan.',
        fields: [
            { name: 'title', label: 'Posisi', required: true, max: 120, placeholder: 'contoh: Backend Developer Intern' },
            { name: 'company', label: 'Perusahaan atau organisasi', required: true, max: 120 },
            { name: 'employment_type', label: 'Jenis pekerjaan', type: 'select', options: EMPLOYMENT },
            { name: 'location', label: 'Kota', max: 100 },
            { name: 'start_date', label: 'Mulai', type: 'month', required: true },
            { name: 'end_date', label: 'Selesai', type: 'month' },
            { name: 'is_current', label: 'Saya masih di posisi ini', type: 'checkbox', full: true },
            { name: 'description', label: 'Yang kamu kerjakan', type: 'textarea', max: 2000, full: true, placeholder: 'Tulis per baris. Sebutkan hasil yang bisa diukur bila ada.' },
        ],
        name: (x) => x.title,
        validate(p) {
            const e = {};
            const now = new Date();
            const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
            if (p.start_date && p.start_date > thisMonth) e.start_date = 'Tanggal mulai tidak boleh di masa depan.';
            if (!p.is_current && !p.end_date) e.end_date = 'Isi tanggal selesai, atau centang masih di posisi ini.';
            if (!p.is_current && p.end_date && p.start_date && p.end_date < p.start_date) e.end_date = 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
            return e;
        },
    },
    educations: {
        title: 'pendidikan', icon: 'cap',
        empty: 'Belum ada riwayat pendidikan.',
        fields: [
            { name: 'institution', label: 'Sekolah atau kampus', required: true, max: 150, full: true },
            { name: 'degree', label: 'Jenjang', type: 'select', required: true, options: Object.fromEntries(DEGREES.map((d) => [d, d])) },
            { name: 'field_of_study', label: 'Jurusan', max: 120 },
            { name: 'start_year', label: 'Tahun mulai', type: 'number', min: 1950, max: 2100 },
            { name: 'end_year', label: 'Tahun lulus', type: 'number', min: 1950, max: 2100, hint: 'Kosongkan bila belum lulus.' },
            { name: 'grade', label: 'IPK atau nilai', max: 20, placeholder: 'contoh: 3,65 / 4,00' },
            { name: 'description', label: 'Keterangan', type: 'textarea', max: 1000, full: true },
        ],
        name: (x) => x.institution,
        validate(p) {
            const e = {};
            if (p.start_year && p.end_year && p.end_year < p.start_year) e.end_year = 'Tahun lulus tidak boleh sebelum tahun mulai.';
            return e;
        },
    },
    achievements: {
        title: 'sertifikat atau prestasi', icon: 'award',
        empty: 'Belum ada sertifikat atau prestasi.',
        fields: [
            { name: 'kind', label: 'Jenis', type: 'select', required: true, options: KINDS },
            { name: 'title', label: 'Nama', required: true, max: 150 },
            { name: 'issuer', label: 'Penerbit atau penyelenggara', max: 120 },
            { name: 'date', label: 'Bulan diperoleh', type: 'month' },
            { name: 'url', label: 'Tautan bukti', type: 'url', max: 255, full: true, placeholder: 'https://', hint: 'Tautan ke sertifikat atau halaman verifikasi. Unggah berkas sertifikat belum didukung.' },
            { name: 'description', label: 'Keterangan', type: 'textarea', max: 1000, full: true },
        ],
        name: (x) => x.title,
        validate: (p) => (p.url && !safeUrl(p.url) ? { url: 'Alamat harus diawali http:// atau https://.' } : {}),
    },
    links: {
        title: 'tautan', icon: 'link',
        empty: 'Belum ada tautan. Tambahkan LinkedIn, GitHub, atau portofolio.',
        fields: [
            { name: 'label', label: 'Jenis', type: 'select', required: true, options: LINKS },
            { name: 'url', label: 'Alamat', type: 'url', required: true, max: 255, full: true, placeholder: 'https://' },
        ],
        name: (x) => LINKS[x.label] || x.label,
        validate: (p) => (p.url && !safeUrl(p.url) ? { url: 'Alamat harus diawali http:// atau https://.' } : {}),
    },
};

const state = {
    user: null,
    isApplicant: false,
    skills: [],         // skill yang sudah tersimpan di server
    view: [],           // skill yang tampil (termasuk yang sedang disimpan)
    catalog: [],
    openJobs: [],
    data: { experiences: null, educations: null, achievements: null, links: null },
    errors: {},
    cvs: null,
    cvError: false,
    editing: null,
    bioEditing: false,
    lastPct: undefined,
    loaded: false,
};

/* ------------------------------------------------------------------ bantuan form */
function showFieldErrors(form, errors = {}) {
    form.querySelectorAll('[data-err]').forEach((p) => { p.textContent = ''; });
    form.querySelectorAll('.is-error').forEach((i) => { i.classList.remove('is-error'); i.removeAttribute('aria-invalid'); });
    let first = null;
    Object.entries(errors).forEach(([field, msgs]) => {
        const p = form.querySelector(`[data-err="${field}"]`) || document.querySelector(`[data-err="${field}"]`);
        const input = form.querySelector(`[name="${field}"]`);
        if (p) {
            p.textContent = Array.isArray(msgs) ? msgs[0] : String(msgs);
            p.id = p.id || `err-${field}`;
        }
        if (input) {
            input.classList.add('is-error');
            input.setAttribute('aria-invalid', 'true');
            if (p) input.setAttribute('aria-describedby', p.id);
            first = first || input;
        }
    });
    first?.focus();
}

function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = `<span class="ap-spin"></span>${esc(label)}`; }
    else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
}

/* ------------------------------------------------------------------ kepala profil */
function renderHead() {
    const u = state.user;
    el('prof-initials').textContent = util.initials(u.name || '?');
    el('prof-name').textContent = u.name || 'Tanpa nama';
    const h = state.isApplicant ? headline(state.data.experiences) : ({ recruiter: 'Recruiter', admin: 'Admin' }[u.role] || '');
    el('prof-headline').textContent = h;
    el('prof-headline').hidden = !h;
    const rows = [
        u.location && ['pin', u.location],
        u.email && ['mail', u.email],
        u.phone && ['phone', u.phone],
    ].filter(Boolean);
    el('prof-contact').innerHTML = rows.map(([ic, v]) => `<li>${pIcon(ic)}<span>${esc(v)}</span></li>`).join('');
}

/* ------------------------------------------------------------------ data diri */
const BIO_FIELDS = ['name', 'phone', 'location', 'bio'];
const bioInputs = () => BIO_FIELDS.map((f) => el(`bio-${f}`));

function fillBio() {
    const u = state.user;
    el('bio-name').value = u.name || '';
    el('bio-email').value = u.email || '';
    el('bio-phone').value = u.phone || '';
    el('bio-location').value = u.location || '';
    el('bio-bio').value = u.bio || '';
    updateBioCount();
}

function updateBioCount() {
    const n = el('bio-bio').value.length;
    el('bio-n').textContent = String(n);
    el('bio-hint').classList.toggle('is-near', n > 900);
}

const bioDirty = () => state.bioEditing && BIO_FIELDS.some((f) => (el(`bio-${f}`).value.trim() || '') !== String(state.user[f] || '').trim());

function setBioEdit(on) {
    const form = el('bio-form');
    form.classList.toggle('is-view', !on);
    bioInputs().forEach((i) => { i.readOnly = !on; });
    el('bio-actions').hidden = !on;
    el('bio-edit').hidden = on;
    state.bioEditing = on;
    if (on) el('bio-name').focus();
}

async function saveBio(e) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!bioDirty()) { setBioEdit(false); toast('Tidak ada perubahan.', 'info', 1600); return; }
    const name = el('bio-name').value.trim();
    if (!name) { showFieldErrors(form, { name: 'Nama wajib diisi.' }); return; }
    const btn = el('bio-save');
    busy(btn, true, 'Menyimpan');
    try {
        const res = await profile.update({
            name,
            phone: el('bio-phone').value.trim() || null,
            location: el('bio-location').value.trim() || null,
            bio: el('bio-bio').value.trim() || null,
        });
        state.user = { ...state.user, ...res.data };
        session.setUser(state.user);
        JH.bindSessionUI?.(document);
        showFieldErrors(form, {});
        fillBio();
        setBioEdit(false);
        el('bio-edit').focus();
        renderHead();
        renderCompletion();
        toast('Data diri disimpan.', 'success', 2200);
    } catch (err) {
        if (err.errors) showFieldErrors(form, err.errors);
        else toast(err.message || 'Data diri gagal disimpan.', 'error');
    } finally {
        busy(btn, false);
    }
}

/* ------------------------------------------------------------------ skill */
let skillTimer = null;
let skillSaving = null;
let skillAdded = [];

function renderSkills() {
    const saved = new Set(state.skills.map(norm));
    el('skill-count').textContent = String(state.view.length);
    const onlyOne = state.view.length <= 1;
    el('skill-list').innerHTML = state.view.map((s) => {
        const pending = !saved.has(norm(s));
        return `<li class="pf-chip${pending ? ' is-pending' : ''}${skillAdded.includes(norm(s)) && !pending ? ' is-new' : ''}" data-skill="${esc(s)}">
            <span>${esc(s)}</span>
            <button type="button" class="pf-chip-x" data-rm-skill="${esc(s)}" aria-label="Hapus ${esc(s)}" ${onlyOne ? 'disabled data-tip="Minimal 1 skill harus tersimpan."' : ''}>${pIcon('x')}</button>
        </li>`;
    }).join('') || '<li class="ap-fine">Belum ada skill. Tambahkan skill yang benar-benar kamu kuasai.</li>';
    renderReco();
}

function scheduleSkillSave() {
    clearTimeout(skillTimer);
    skillTimer = setTimeout(saveSkills, 500);
}

async function saveSkills() {
    if (skillSaving) { await skillSaving; }
    const sending = [...state.view];
    if (JSON.stringify(sending) === JSON.stringify(state.skills)) return;
    if (!sending.length) { state.view = [...state.skills]; renderSkills(); toast('Minimal 1 skill harus tersimpan.', 'warning'); return; }
    const before = state.skills.map(norm);
    skillSaving = (async () => {
        try {
            const res = await profile.updateSkills(sending);
            state.user.skills = res.data.skills;
            state.skills = skillList(res.data.skills);
            session.setUser(state.user);
            // Perubahan yang dibuat selama menyimpan tetap dipertahankan dan dikirim di putaran berikutnya
            if (JSON.stringify(state.view) === JSON.stringify(sending)) state.view = [...state.skills];
            const added = state.skills.filter((s) => !before.includes(norm(s)));
            const removed = before.length - (state.skills.length - added.length);
            skillAdded = added.map(norm);
            if (added.length === 1 && !removed) toast(`${added[0]} ditambahkan. Skor lowongan ikut diperbarui.`, 'success', 2400);
            else if (added.length > 1) toast(`${added.length} skill ditambahkan. Skor lowongan ikut diperbarui.`, 'success', 2400);
            else toast('Skill diperbarui. Skor lowongan ikut diperbarui.', 'success', 2200);
            setTimeout(() => { skillAdded = []; renderSkills(); }, 2000);
        } catch (err) {
            state.view = [...state.skills];
            toast(err.fullMessage?.() || err.message || 'Skill gagal disimpan. Perubahan dibatalkan.', 'error');
        } finally {
            skillSaving = null;
            renderSkills();
            renderCompletion();
            if (JSON.stringify(state.view) !== JSON.stringify(state.skills)) scheduleSkillSave();
        }
    })();
    return skillSaving;
}

function addSkills(names) {
    const add = [];
    names.forEach((raw) => {
        const name = String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 60);
        if (!name) return;
        if ([...state.view, ...add].some((s) => norm(s) === norm(name))) return;
        add.push(name);
    });
    if (!add.length) { if (names.length === 1) toast(`${String(names[0]).trim()} sudah ada di daftar.`, 'info', 1800); return; }
    state.view.push(...add);
    renderSkills();
    scheduleSkillSave();
}

function removeSkill(name) {
    if (state.view.length <= 1) { toast('Minimal 1 skill harus tersimpan.', 'warning'); return; }
    const chip = el('skill-list').querySelector(`[data-skill="${CSS.escape(name)}"]`);
    const done = () => {
        state.view = state.view.filter((s) => norm(s) !== norm(name));
        renderSkills();
        scheduleSkillSave();
        el('skill-list').querySelector('.pf-chip-x:not([disabled])')?.focus();
    };
    if (chip && !reduceMotion()) { chip.classList.add('is-leaving'); setTimeout(done, 160); }
    else done();
}

function renderReco() {
    const box = el('skill-reco-box');
    if (!state.isApplicant || !state.openJobs.length) { box.hidden = true; return; }
    const recos = recommendSkills({
        skills: state.view, jobs: state.openJobs, skillName: util.skillName,
        score: (s, r) => matchmaking.calculate(s, r || []).score,
    });
    box.hidden = !recos.length;
    el('skill-reco').innerHTML = recos.map((r) => `<li><button type="button" class="pf-reco-chip" data-reco="${esc(r.name)}"
        data-tip="Diminta ${r.count} lowongan terbuka${r.gain ? `, rata-rata skor di lowongan itu naik ${r.gain} poin` : ''}"
        aria-label="Tambah ${esc(r.name)}, diminta ${r.count} lowongan">${esc(r.name)}<small>${r.count}</small>${pIcon('plus')}</button></li>`).join('');
}

/* Kotak isian skill dengan saran (combobox) */
const combo = { items: [], active: -1 };

function comboItems(q) {
    const owned = new Set(state.view.map(norm));
    const query = norm(q);
    // Saran dari lowongan didahulukan (awalan cocok di atas), opsi skill baru di urutan terakhir
    const list = state.catalog
        .filter((n) => !owned.has(norm(n)) && (!query || norm(n).includes(query)))
        .sort((a, b) => Number(!norm(a).startsWith(query)) - Number(!norm(b).startsWith(query)))
        .slice(0, 8);
    const exact = list.some((n) => norm(n) === query) || owned.has(query);
    const items = list.map((name) => ({ name }));
    return query && !exact ? [...items, { name: q.trim(), custom: true }] : items;
}

function renderCombo() {
    const input = el('skill-input');
    const box = el('skill-suggest');
    combo.items = comboItems(input.value);
    const open = combo.items.length > 0 && document.activeElement === input;
    box.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
    if (combo.active >= combo.items.length) combo.active = combo.items.length - 1;
    const q = norm(input.value);
    const mark = (n) => {
        const i = norm(n).indexOf(q);
        return q && i >= 0 ? `${esc(n.slice(0, i))}<mark>${esc(n.slice(i, i + q.length))}</mark>${esc(n.slice(i + q.length))}` : esc(n);
    };
    box.innerHTML = combo.items.map((it, i) => `<li role="option" id="sk-opt-${i}" aria-selected="${i === combo.active}" data-opt="${i}">
        <span>${it.custom ? `Tambah "${esc(it.name)}"` : mark(it.name)}</span>${it.custom ? '<small>skill baru</small>' : '<small>dari lowongan</small>'}</li>`).join('');
    if (combo.active >= 0) input.setAttribute('aria-activedescendant', `sk-opt-${combo.active}`);
    else input.removeAttribute('aria-activedescendant');
}

function pickCombo(i) {
    const it = combo.items[i];
    const input = el('skill-input');
    addSkills([it ? it.name : input.value]);
    input.value = '';
    combo.active = -1;
    renderCombo();
    input.focus();
}

function toggleSkillAdd(on) {
    const row = el('skill-add-row');
    row.hidden = !on;
    el('skill-open').setAttribute('aria-expanded', String(on));
    if (on) { el('skill-input').focus(); renderCombo(); }
}

/* ------------------------------------------------------------------ bagian profil */
function actionsHtml(key, x, name) {
    return `<div class="pf-item-actions">
        <button type="button" class="pf-icon-btn" data-edit="${key}:${x.id}" aria-label="Ubah ${esc(name)}" data-tip="Ubah">${pIcon('edit')}</button>
        <button type="button" class="pf-icon-btn is-danger" data-del="${key}:${x.id}" aria-label="Hapus ${esc(name)}" data-tip="Hapus">${pIcon('trash')}</button>
    </div>`;
}

const RENDER = {
    experiences: (items) => `<ul class="pf-tl">${items.map((x, i) => {
        const bullets = toBullets(x.description);
        const range = `${formatMonth(x.start_date)} - ${x.is_current ? 'Sekarang' : formatMonth(x.end_date)}`;
        const long = duration(x.start_date, x.is_current ? null : x.end_date);
        return `<li class="pf-tl-item${x.is_current ? ' is-current' : ''}" style="animation-delay:${i * 40}ms">
            <span class="pf-tl-dot" aria-hidden="true"></span>
            <div class="min-w-0">
                <h3 class="pf-item-title">${esc(x.title)}</h3>
                <p class="pf-item-sub">${esc([x.company, x.location].filter(Boolean).join(' · '))}</p>
                <div class="pf-item-meta">
                    <span>${pIcon('calendar', 'w-3.5 h-3.5')}${esc(range)}${long ? ` · ${esc(long)}` : ''}</span>
                    ${EMPLOYMENT[x.employment_type] ? `<span class="ap-badge ap-badge-info">${esc(EMPLOYMENT[x.employment_type])}</span>` : ''}
                </div>
                ${bullets.length > 1 ? `<ul class="pf-item-body">${bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : bullets.length ? `<p class="pf-item-body">${esc(bullets[0])}</p>` : ''}
            </div>
            ${actionsHtml('experiences', x, x.title)}
        </li>`;
    }).join('')}</ul>`,
    educations: (items) => items.map((x, i) => `<article class="pf-item" style="animation-delay:${i * 40}ms">
        <span class="pf-item-ic">${pIcon('cap')}</span>
        <div class="min-w-0">
            <h3 class="pf-item-title">${esc(x.institution)}</h3>
            <p class="pf-item-sub">${esc([x.degree, x.field_of_study].filter(Boolean).join(' · '))}</p>
            <div class="pf-item-meta">
                ${x.start_year || x.end_year ? `<span>${pIcon('calendar', 'w-3.5 h-3.5')}${esc(x.start_year ? `${x.start_year} - ${x.end_year || 'Sekarang'}` : `Lulus ${x.end_year}`)}</span>` : ''}
                ${x.grade ? `<span>Nilai ${esc(x.grade)}</span>` : ''}
            </div>
            ${x.description ? `<p class="pf-item-body">${esc(x.description)}</p>` : ''}
        </div>
        ${actionsHtml('educations', x, x.institution)}
    </article>`).join(''),
    achievements: (items) => items.map((x, i) => {
        const url = safeUrl(x.url);
        return `<article class="pf-item" style="animation-delay:${i * 40}ms">
            <span class="pf-item-ic">${pIcon('award')}</span>
            <div class="min-w-0">
                <h3 class="pf-item-title">${esc(x.title)}</h3>
                <div class="pf-item-meta">
                    <span class="ap-badge ap-badge-mute">${esc(KINDS[x.kind] || x.kind)}</span>
                    ${x.issuer ? `<span>${esc(x.issuer)}</span>` : ''}
                    ${x.date ? `<span>${pIcon('calendar', 'w-3.5 h-3.5')}${esc(formatMonth(x.date))}</span>` : ''}
                </div>
                ${x.description ? `<p class="pf-item-body">${esc(x.description)}</p>` : ''}
                ${url ? `<a class="pf-link-host mt-2" href="${esc(url)}" target="_blank" rel="noopener noreferrer"><span>Lihat bukti</span>${pIcon('ext')}</a>` : ''}
            </div>
            ${actionsHtml('achievements', x, x.title)}
        </article>`;
    }).join(''),
    links: (items) => `<div class="pf-links">${items.map((x, i) => {
        const url = safeUrl(x.url);
        const label = LINKS[x.label] || x.label;
        return `<article class="pf-item" style="animation-delay:${i * 40}ms">
            <span class="pf-item-ic">${pIcon(LINK_ICON[x.label] || 'link')}</span>
            <div class="min-w-0">
                <h3 class="pf-item-title">${esc(label)}</h3>
                ${url ? `<a class="pf-link-host" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="Buka ${esc(label)}: ${esc(urlHost(url))} (tab baru)"><span>${esc(urlHost(url))}</span>${pIcon('ext')}</a>` : ''}
            </div>
            ${actionsHtml('links', x, label)}
        </article>`;
    }).join('')}</div>`,
};

function renderSection(key) {
    const list = document.querySelector(`[data-list="${key}"]`);
    if (!list) return;
    const cfg = SECTIONS[key];
    const count = document.querySelector(`[data-count="${key}"]`);
    if (state.errors[key]) {
        count.hidden = true;
        list.innerHTML = `<div class="ap-alert" role="alert">${pIcon('alert')}<span>Gagal memuat ${esc(cfg.title)}.</span><button type="button" data-retry="${key}">Coba lagi</button></div>`;
        return;
    }
    const items = state.data[key];
    if (!items) return;
    count.hidden = !items.length;
    count.textContent = String(items.length);
    list.innerHTML = items.length ? RENDER[key](items)
        : `<div class="pf-empty">${pIcon(cfg.icon)}<span>${esc(cfg.empty)}</span><button type="button" class="ap-btn ap-btn-secondary ap-btn-sm" data-add="${key}">${pIcon('plus')}Tambah ${esc(cfg.title)}</button></div>`;
}

async function loadSection(key) {
    try {
        state.data[key] = (await profile.sections.list(key)).data || [];
        state.errors[key] = false;
    } catch (err) {
        console.error(err);
        state.errors[key] = true;
    }
    renderSection(key);
    if (key === 'experiences') renderHead();
    renderCompletion();
}

/* ------------------------------------------------------------------ lembar (modal / bottom sheet) */
let sheet = null;

function openSheet({ title, body, foot = '', wide = false, onClose = null }) {
    closeSheet(true);
    const trigger = document.activeElement;
    el('prof-layer').innerHTML = `
        <div class="ap-overlay" data-close></div>
        <div class="ap-modal pf-sheet${wide ? ' is-wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
            <span class="ap-grab" aria-hidden="true"></span>
            <div class="pf-sheet-head">
                <h2 id="sheet-title">${esc(title)}</h2>
                <button type="button" class="pf-icon-btn" data-close aria-label="Tutup">${pIcon('x')}</button>
            </div>
            <div class="pf-sheet-body">${body}</div>
            ${foot ? `<div class="pf-sheet-foot">${foot}</div>` : ''}
        </div>`;
    document.body.classList.add('ap-lock');
    sheet = { trigger, onClose, node: el('prof-layer').querySelector('.pf-sheet') };
    return sheet.node;
}

function closeSheet(immediate = false) {
    if (!sheet) return;
    const { trigger, onClose, node } = sheet;
    sheet = null;
    state.editing = null;
    onClose?.();
    const finish = () => { el('prof-layer').innerHTML = ''; document.body.classList.remove('ap-lock'); };
    if (immediate || reduceMotion()) finish();
    else {
        node.classList.add('is-closing');
        el('prof-layer').querySelector('.ap-overlay')?.classList.add('is-closing');
        setTimeout(() => { if (!sheet) finish(); }, 160);
    }
    if (!immediate) trigger?.focus?.();
}

function trapFocus(e) {
    if (!sheet || e.key !== 'Tab') return;
    const f = [...sheet.node.querySelectorAll('button, [href], input, select, textarea, iframe, [tabindex]:not([tabindex="-1"])')].filter((n) => !n.disabled && n.offsetParent !== null);
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

function fieldHtml(f, value) {
    const id = `f-${f.name}`;
    const req = f.required ? ' required aria-required="true"' : '';
    const v = value ?? '';
    const hint = f.hint ? `<p class="ap-fine mt-1">${esc(f.hint)}</p>` : '';
    let input;
    if (f.type === 'select') {
        input = `<select class="ap-select" id="${id}" name="${f.name}"${req}><option value="">${f.required ? 'Pilih' : 'Tidak diisi'}</option>${Object.entries(f.options).map(([k, l]) => `<option value="${esc(k)}" ${String(v) === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    } else if (f.type === 'textarea') {
        input = `<textarea class="ap-textarea" id="${id}" name="${f.name}" rows="4" maxlength="${f.max || 1000}" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
    } else if (f.type === 'checkbox') {
        return `<div class="full"><label class="ap-check"><input type="checkbox" id="${id}" name="${f.name}" ${v ? 'checked' : ''}><span>${esc(f.label)}</span></label></div>`;
    } else {
        const type = f.type || 'text';
        const extra = type === 'number' ? ` min="${f.min}" max="${f.max}" inputmode="numeric"` : ` maxlength="${f.max || 255}"`;
        input = `<input class="ap-input" type="${type}" id="${id}" name="${f.name}" value="${esc(v)}"${extra}${req} placeholder="${esc(f.placeholder || '')}">`;
    }
    return `<div class="${f.full ? 'full' : ''}"><label class="ap-label" for="${id}">${esc(f.label)}${f.required ? '' : ' <span class="ap-muted font-normal">(opsional)</span>'}</label>${input}${hint}<p class="ap-error" data-err="${f.name}"></p></div>`;
}

function openForm(key, id = null) {
    const cfg = SECTIONS[key];
    const item = id ? state.data[key].find((x) => x.id === id) : null;
    const node = openSheet({
        title: `${item ? 'Ubah' : 'Tambah'} ${cfg.title}`,
        body: `<form id="sec-form" class="ap-form" novalidate>${cfg.fields.map((f) => fieldHtml(f, item ? item[f.name] : (f.type === 'checkbox' ? false : ''))).join('')}</form>`,
        foot: '<button type="button" class="ap-btn ap-btn-ghost" data-close>Batal</button><button type="submit" form="sec-form" class="ap-btn ap-btn-primary" id="sec-save">Simpan</button>',
    });
    state.editing = { key, id };
    const form = el('sec-form');
    const cur = form.querySelector('[name="is_current"]');
    const end = form.querySelector('[name="end_date"]');
    const syncCurrent = () => { if (cur && end) { end.disabled = cur.checked; if (cur.checked) { end.value = ''; showFieldErrors(form, {}); } } };
    cur?.addEventListener('change', syncCurrent);
    syncCurrent();
    form.addEventListener('submit', submitForm);
    node.querySelector('input, select, textarea')?.focus();
}

async function submitForm(e) {
    e.preventDefault();
    const { key, id } = state.editing;
    const cfg = SECTIONS[key];
    const form = e.currentTarget;
    const payload = {};
    cfg.fields.forEach((f) => {
        const input = form.elements[f.name];
        if (f.type === 'checkbox') payload[f.name] = input.checked;
        else if (f.type === 'number') payload[f.name] = input.value === '' ? null : Number(input.value);
        else payload[f.name] = input.value.trim() === '' ? null : input.value.trim();
    });
    const errs = {};
    cfg.fields.forEach((f) => { if (f.required && (payload[f.name] === null || payload[f.name] === '')) errs[f.name] = `${f.label} wajib diisi.`; });
    Object.assign(errs, cfg.validate?.(payload) || {});
    if (Object.keys(errs).length) { showFieldErrors(form, errs); return; }

    const btn = el('sec-save');
    busy(btn, true, 'Menyimpan');
    try {
        if (id) await profile.sections.update(key, id, payload);
        else await profile.sections.create(key, payload);
        closeSheet();
        await loadSection(key);
        toast(id ? 'Perubahan disimpan.' : 'Ditambahkan ke profil.', 'success', 2000);
    } catch (err) {
        busy(btn, false);
        if (err.errors) showFieldErrors(form, err.errors);
        else toast(err.message || 'Gagal menyimpan. Coba lagi.', 'error');
    }
}

async function removeItem(key, id) {
    const item = state.data[key].find((x) => x.id === id);
    const ok = await confirm({ title: 'Hapus dari profil?', message: `"${SECTIONS[key].name(item)}" akan dihapus dari profilmu.`, confirmText: 'Hapus', danger: true });
    if (!ok) return;
    try {
        await profile.sections.remove(key, id);
        await loadSection(key);
        toast('Dihapus dari profil.', 'success', 2000);
        document.querySelector(`#${key === 'experiences' ? 'pengalaman' : key === 'educations' ? 'pendidikan' : key === 'achievements' ? 'prestasi' : 'tautan'} [data-add]`)?.focus();
    } catch (err) {
        toast(err.message || 'Gagal menghapus.', 'error');
    }
}

/* ------------------------------------------------------------------ dokumen CV */
let uploading = false;

function renderCvs() {
    const list = el('cv-list');
    const count = el('cv-count');
    if (state.cvError) {
        count.hidden = true;
        list.innerHTML = `<div class="ap-alert" role="alert">${pIcon('alert')}<span>Dokumen CV gagal dimuat.</span><button type="button" data-retry="cv">Coba lagi</button></div>`;
        return;
    }
    if (!state.cvs) return;
    const n = state.cvs.length;
    count.hidden = !n;
    count.textContent = `${n}/${MAX_CV}`;
    const full = n >= MAX_CV;
    el('cv-drop').classList.toggle('is-disabled', full || uploading);
    el('cv-input').disabled = full || uploading;
    el('cv-drop').querySelector('.ap-fine').textContent = full ? `Sudah ${MAX_CV} dokumen. Hapus satu untuk mengunggah lagi.` : 'Pilih file PDF atau seret ke sini';
    list.innerHTML = state.cvs.map((d, i) => `
        <article class="pf-doc" style="animation-delay:${i * 40}ms">
            <div class="pf-doc-top">
                <span class="pf-doc-ic" aria-hidden="true">PDF</span>
                <div class="min-w-0">
                    <b class="pf-doc-name" title="${esc(d.name)}">${esc(d.name)}</b>
                    <span class="ap-fine"><span class="ap-badge ap-badge-ok">Tersimpan</span>PDF · ${esc(fileSize(d.size))} · Diunggah ${esc(util.formatDate(d.created_at))}</span>
                </div>
            </div>
            <div class="pf-doc-actions">
                <button type="button" class="ap-btn ap-btn-secondary ap-btn-sm" data-cv-view="${d.id}">${pIcon('eye')}Lihat</button>
                <button type="button" class="ap-btn ap-btn-secondary ap-btn-sm" data-cv-dl="${d.id}">${pIcon('download')}Unduh</button>
                <button type="button" class="pf-icon-btn" data-cv-replace="${d.id}" aria-label="Ganti ${esc(d.name)}" data-tip="Ganti dengan PDF baru">${pIcon('refresh')}</button>
                <button type="button" class="pf-icon-btn is-danger" data-cv-del="${d.id}" aria-label="Hapus ${esc(d.name)}" data-tip="Hapus">${pIcon('trash')}</button>
            </div>
        </article>`).join('') || `<div class="pf-empty">${pIcon('file')}<span>Belum ada CV tersimpan.</span></div>`;
}

async function loadCvs() {
    try { state.cvs = (await profile.cv.list()).data || []; state.cvError = false; } catch (e) { console.error(e); state.cvError = true; }
    renderCvs();
    renderCompletion();
}

function checkPdf(file) {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return 'CV harus berformat PDF.';
    if (file.size > MAX_CV_BYTES) return `Ukuran ${fileSize(file.size)} melebihi batas 2 MB.`;
    if (!file.size) return 'File kosong.';
    return '';
}

async function uploadCv(file, replace = null) {
    el('cv-error').textContent = '';
    if (!file || uploading) return;
    const problem = checkPdf(file);
    if (problem) { el('cv-error').textContent = problem; return; }
    if (!replace && Array.isArray(state.cvs) && state.cvs.length >= MAX_CV) { el('cv-error').textContent = `Paling banyak ${MAX_CV} dokumen. Hapus satu dokumen dulu.`; return; }

    uploading = true;
    renderCvs();
    const box = el('cv-progress');
    box.hidden = false;
    el('cv-progress-name').textContent = replace ? `Mengganti ${replace.name}` : file.name;
    const setPct = (p) => { const v = Math.round(p * 100); el('cv-progress-pct').textContent = `${v}%`; el('cv-progress-bar').style.width = `${v}%`; };
    setPct(0);
    try {
        await profile.cv.upload(file, replace ? replace.name : null, setPct);
        setPct(1);
        if (replace) {
            try { await profile.cv.remove(replace.id); toast('CV diganti dan disimpan.', 'success', 2400); }
            catch (e) { toast('PDF baru tersimpan, tetapi dokumen lama gagal dihapus. Hapus manual bila perlu.', 'warning', 4000); }
        } else {
            toast('CV disimpan di profil.', 'success', 2200);
        }
    } catch (err) {
        el('cv-error').textContent = err.status === 422 && err.payload?.error_code === 'CV_LIMIT_REACHED'
            ? `Paling banyak ${MAX_CV} dokumen. Hapus satu dokumen dulu.`
            : (err.fullMessage?.() || err.message || 'CV gagal diunggah.');
    } finally {
        uploading = false;
        box.hidden = true;
        el('cv-input').value = '';
        await loadCvs();
    }
}

async function previewCv(d) {
    let blobUrl = null;
    openSheet({
        title: d.name,
        wide: true,
        body: '<div class="grid place-items-center h-full min-h-[15rem]" id="cv-frame"><span class="ap-spin"></span></div>',
        foot: `<p class="ap-fine mr-auto self-center hidden sm:block">Bila pratinjau tidak tampil, gunakan Unduh.</p><button type="button" class="ap-btn ap-btn-secondary" data-cv-dl="${d.id}">${pIcon('download')}Unduh</button><button type="button" class="ap-btn ap-btn-primary" data-close>Tutup</button>`,
        onClose: () => { if (blobUrl) setTimeout(() => URL.revokeObjectURL(blobUrl), 1000); },
    });
    sheet.node.querySelector('.pf-sheet-body').style.cssText = 'padding:0;flex:1;display:flex;';
    try {
        const blob = await fetchProtectedBlob(profile.cv.fileUrl(d.id));
        blobUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        const frame = el('cv-frame');
        if (frame) frame.outerHTML = `<iframe src="${blobUrl}" title="Pratinjau ${esc(d.name)}"></iframe>`;
    } catch (err) {
        const frame = el('cv-frame');
        if (frame) frame.innerHTML = `<div class="ap-alert m-4" role="alert">${pIcon('alert')}<span>${esc(err.message || 'Pratinjau gagal dimuat.')}</span></div>`;
    }
}

/* ------------------------------------------------------------------ kelengkapan profil */
/** Syarat kelengkapan yang datanya belum selesai dimuat (kunci sama dengan completion()). */
function pendingChecks() {
    const wait = new Set();
    ['experiences', 'educations', 'links'].forEach((k) => { if (state.data[k] === null && !state.errors[k]) wait.add(k); });
    if (state.cvs === null && !state.cvError) wait.add('cv');
    return wait;
}

function checkListHtml(checks, wait = new Set()) {
    return checks.map((c) => {
        if (wait.has(c.key)) {
            return `<li><span class="pf-check is-wait"><span class="mk" aria-hidden="true"></span><span>${esc(c.label)}<span class="sr-only">, sedang diperiksa</span></span></span></li>`;
        }
        return `<li><button type="button" class="pf-check ${c.ok ? 'is-ok' : c.unknown ? 'is-unknown' : ''}" data-go="${c.target}">
        <span class="mk" aria-hidden="true">${c.ok ? pIcon('check') : c.unknown ? '!' : ''}</span>
        <span>${esc(c.label)}${c.unknown ? ' <span class="ap-fine">(gagal dimuat)</span>' : ''}<span class="sr-only">${c.ok ? ', sudah' : ', belum'}</span></span>
        ${c.ok ? '' : `<span class="go">${pIcon('chev')}</span>`}
    </button></li>`;
    }).join('');
}

function renderCompletion() {
    if (!state.isApplicant) return;
    const r = completion({ user: state.user, data: state.data, errors: state.errors, cvs: state.cvs, cvError: state.cvError });
    const ring = el('pf-ring');
    // Syarat yang sudah bisa diperiksa langsung tampil; persentase baru muncul setelah semua terperiksa
    // supaya angkanya tidak sempat salah lalu melompat
    const wait = pendingChecks();
    ring.classList.toggle('is-wait', wait.size > 0);
    if (wait.size) {
        const known = r.checks.filter((c) => !wait.has(c.key));
        el('ready-pct').textContent = '';
        el('pf-ring-bar').style.strokeDasharray = '0 100';
        el('ready-head').textContent = `${known.filter((c) => c.ok).length} dari ${r.total} sudah terpenuhi`;
        el('ready-sub').textContent = `Memeriksa ${wait.size} hal lagi.`;
        ring.setAttribute('aria-label', 'Kelengkapan profil sedang diperiksa');
        el('ready-list').innerHTML = checkListHtml(r.checks, wait);
        return;
    }
    if (r.pct === null) {
        el('ready-pct').textContent = '?';
        el('pf-ring-bar').style.strokeDasharray = '0 100';
        el('ready-head').textContent = 'Kelengkapan belum bisa dihitung';
        el('ready-sub').textContent = 'Sebagian data gagal dimuat. Coba muat ulang bagian yang gagal.';
        ring.setAttribute('aria-label', 'Kelengkapan profil belum bisa dihitung');
    } else {
        el('ready-pct').textContent = `${r.pct}%`;
        el('pf-ring-bar').style.strokeDasharray = `${r.pct} 100`;
        ring.classList.toggle('is-full', r.pct === 100);
        el('ready-head').textContent = r.pct === 100 ? 'Profilmu sudah lengkap' : `Profilmu ${r.pct}% lengkap`;
        el('ready-sub').textContent = r.pct === 100 ? 'Semua isi utama sudah terisi. Perbarui bila ada pengalaman baru.' : `${r.total - r.done} hal lagi supaya isi profilmu lengkap.`;
        ring.setAttribute('aria-label', `Kelengkapan profil ${r.pct} persen, ${r.done} dari ${r.total} terpenuhi`);
    }
    el('ready-list').innerHTML = checkListHtml(r.checks);

    // Umpan balik hanya setelah muat awal selesai dan saat persentase benar-benar berubah
    if (state.loaded && r.pct !== null && state.lastPct !== undefined && state.lastPct !== null && r.pct !== state.lastPct) {
        if (!reduceMotion()) { ring.classList.remove('is-bump'); void ring.offsetWidth; ring.classList.add('is-bump'); }
        const msg = r.pct > state.lastPct ? (r.pct === 100 ? 'Kelengkapan profil 100%. Semua isi utama sudah terisi.' : `Kelengkapan profil naik ke ${r.pct}%.`) : `Kelengkapan profil sekarang ${r.pct}%.`;
        el('ready-live').textContent = msg;
        if (r.pct > state.lastPct) toast(msg, 'info', 2600);
    }
    state.lastPct = r.pct;
    syncSideSticky();
}

/* ------------------------------------------------------------------ keamanan */
function updateRules() {
    const f = el('pw-form').elements;
    const set = (k, ok) => el('pw-rules').querySelector(`[data-rule="${k}"]`).classList.toggle('is-ok', ok);
    set('len', f.password.value.length >= 8);
    set('diff', !!f.password.value && f.password.value !== f.current_password.value);
    set('match', !!f.password.value && f.password.value === f.password_confirmation.value);
}

async function changePassword(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const v = (n) => form.elements[n].value;
    const errs = {};
    if (!v('current_password')) errs.current_password = 'Isi kata sandi saat ini.';
    if (v('password').length < 8) errs.password = 'Kata sandi baru minimal 8 karakter.';
    else if (v('password') === v('current_password')) errs.password = 'Kata sandi baru harus berbeda dari yang sekarang.';
    if (v('password') !== v('password_confirmation')) errs.password_confirmation = 'Konfirmasi tidak sama dengan kata sandi baru.';
    if (Object.keys(errs).length) { showFieldErrors(form, errs); return; }
    showFieldErrors(form, {});
    const ok = await confirm({ title: 'Ganti kata sandi?', message: 'Perangkat ini tetap masuk. Semua perangkat lain akan dikeluarkan dan perlu masuk lagi dengan kata sandi baru.', confirmText: 'Ganti kata sandi' });
    if (!ok) return;
    const btn = el('pw-save');
    busy(btn, true, 'Mengganti');
    try {
        await profile.changePassword({ current_password: v('current_password'), password: v('password'), password_confirmation: v('password_confirmation') });
        form.reset();
        form.querySelectorAll('[data-eye]').forEach((b) => setEye(b, false));
        updateRules();
        toast('Kata sandi diganti. Perangkat lain sudah dikeluarkan.', 'success', 3200);
    } catch (err) {
        if (err.errors) showFieldErrors(form, err.errors);
        else toast(err.message || 'Kata sandi gagal diganti.', 'error');
    } finally {
        busy(btn, false);
    }
}

function setEye(btn, show) {
    el(btn.dataset.eye).type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
    btn.innerHTML = pIcon(show ? 'eye-off' : 'eye');
}

async function logoutAll() {
    const ok = await confirm({ title: 'Keluar dari semua perangkat?', message: 'Semua sesi akunmu akan berakhir, termasuk di perangkat ini. Kamu perlu masuk lagi.', confirmText: 'Keluar dari semua', danger: true });
    if (!ok) return;
    const btn = el('logout-all');
    busy(btn, true, 'Memproses');
    try {
        await auth.logoutAll();
        location.href = '/login';
    } catch (err) {
        busy(btn, false);
        toast(err.message || 'Gagal mengeluarkan sesi.', 'error');
    }
}

/* ------------------------------------------------------------------ navigasi bagian */
const navLinks = () => [...document.querySelectorAll('.pf-nav-link')].filter((a) => !a.hidden);
let activeId = null;
let spyLock = 0;

function setActive(id, scrollTrack = true) {
    if (!id || id === activeId) return;
    activeId = id;
    navLinks().forEach((a) => { if (a.dataset.nav === id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    moveIndicator();
    const link = navLinks().find((a) => a.dataset.nav === id);
    const track = el('pf-nav-track');
    if (scrollTrack && link && track.scrollWidth > track.clientWidth) {
        track.scrollTo({ left: link.offsetLeft - (track.clientWidth - link.offsetWidth) / 2, behavior: reduceMotion() ? 'auto' : 'smooth' });
    }
}

function moveIndicator() {
    const link = navLinks().find((a) => a.dataset.nav === activeId);
    const ind = el('pf-nav-ind');
    if (!link) { ind.style.width = '0'; return; }
    ind.style.width = `${link.offsetWidth - 16}px`;
    ind.style.transform = `translateX(${link.offsetLeft + 8}px)`;
}

/** Tinggi navbar situs ditambah bilah navigasi profil, dalam px sesuai skala halaman. */
function stickyTop() {
    const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pf-top')) || 0;
    return top + (document.querySelector('.pf-nav')?.offsetHeight || 52);
}

function spy() {
    if (Date.now() < spyLock) return;
    const offset = stickyTop() + 40;
    const ids = navLinks().map((a) => a.dataset.nav);
    const secs = ids.map((id) => el(id)).filter((s) => s && !s.hidden);
    // Di ujung halaman bagian terbawah yang terlihat dianggap aktif
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        const visible = secs.filter((s) => s.getBoundingClientRect().top < window.innerHeight);
        const last = visible.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0];
        if (last) { setActive(last.id); return; }
    }
    let best = secs[0];
    let bestTop = -Infinity;
    secs.forEach((s) => { const t = s.getBoundingClientRect().top; if (t <= offset && t > bestTop) { bestTop = t; best = s; } });
    if (best) setActive(best.id);
}

function goTo(id, focus = true) {
    const sec = el(id);
    if (!sec || sec.hidden) return;
    setActive(id);
    spyLock = Date.now() + 700;
    sec.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', `#${id}`);
    if (focus) {
        sec.setAttribute('tabindex', '-1');
        sec.focus({ preventScroll: true });
    }
}

function setupNav() {
    const siteNav = document.getElementById('site-nav');
    const setTop = () => document.documentElement.style.setProperty('--pf-top', `${siteNav ? siteNav.offsetHeight : 0}px`);
    setTop();
    el('pf-nav-track').addEventListener('click', (e) => {
        const a = e.target.closest('.pf-nav-link');
        if (!a) return;
        e.preventDefault();
        goTo(a.dataset.nav);
    });
    // Panah kiri/kanan berpindah antar tautan navigasi
    el('pf-nav-track').addEventListener('keydown', (e) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
        const links = navLinks();
        const i = links.indexOf(document.activeElement);
        if (i < 0) return;
        e.preventDefault();
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? links.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + links.length) % links.length;
        links[next].focus();
    });
    let raf = 0;
    window.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(spy); }, { passive: true });
    window.addEventListener('scrollend', () => { spyLock = 0; spy(); });
    window.addEventListener('resize', () => { setTop(); moveIndicator(); syncSideSticky(); });
}

/** Kolom samping hanya menempel bila tingginya muat di layar. */
function syncSideSticky() {
    const side = el('pf-side');
    if (!side) return;
    const top = stickyTop() + 16;
    side.classList.toggle('is-sticky', window.innerWidth >= 1024 && side.offsetHeight + top + 16 < window.innerHeight);
}

/** Ambil data akun terbaru. Tampilan hanya diperbarui bila datanya berubah dan pengguna tidak sedang mengedit. */
async function refreshUser() {
    let me;
    try { me = await auth.me(); } catch (e) { console.error(e); return; }
    if (JSON.stringify(me) === JSON.stringify(state.user)) return;
    const editing = state.bioEditing || JSON.stringify(state.view) !== JSON.stringify(state.skills);
    state.user = me;
    if (editing) return;
    state.skills = skillList(me.skills);
    state.view = [...state.skills];
    renderHead();
    fillBio();
    renderSkills();
    renderCompletion();
}

/* ------------------------------------------------------------------ mulai */
async function init() {
    const sessionUser = JH.requireAuth();
    if (!sessionUser) return;
    hydrateIcons();
    // Tampil langsung dari data sesi; data akun terbaru diambil di belakang dan dipasang bila berbeda
    state.user = { ...sessionUser };
    state.isApplicant = state.user.role === 'applicant';
    document.documentElement.setAttribute('data-jh-role', state.user.role || 'guest');
    state.skills = skillList(state.user.skills);
    state.view = [...state.skills];

    document.querySelectorAll('[data-applicant-only]').forEach((x) => { x.hidden = !state.isApplicant; });
    renderHead();
    fillBio();
    renderSkills();
    setupNav();

    // Data diri
    el('bio-edit').addEventListener('click', () => setBioEdit(true));
    el('bio-cancel').addEventListener('click', () => { fillBio(); showFieldErrors(el('bio-form'), {}); setBioEdit(false); el('bio-edit').focus(); });
    el('bio-form').addEventListener('submit', saveBio);
    el('bio-bio').addEventListener('input', updateBioCount);
    el('bio-form').addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.bioEditing) el('bio-cancel').click(); });

    // Skill
    el('skill-open').addEventListener('click', () => toggleSkillAdd(el('skill-add-row').hidden));
    el('skill-add').addEventListener('click', () => pickCombo(combo.active));
    const input = el('skill-input');
    input.addEventListener('input', () => { combo.active = -1; renderCombo(); });
    input.addEventListener('focus', renderCombo);
    input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) { el('skill-suggest').hidden = true; input.setAttribute('aria-expanded', 'false'); } }, 120));
    input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); combo.active = Math.min(combo.active + 1, combo.items.length - 1); renderCombo(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); combo.active = Math.max(combo.active - 1, -1); renderCombo(); }
        else if (e.key === 'Enter') { e.preventDefault(); if (input.value.trim() || combo.active >= 0) pickCombo(combo.active); }
        else if (e.key === 'Escape') { e.preventDefault(); if (!el('skill-suggest').hidden) { el('skill-suggest').hidden = true; input.setAttribute('aria-expanded', 'false'); } else { toggleSkillAdd(false); el('skill-open').focus(); } }
    });
    el('skill-suggest').addEventListener('mousedown', (e) => { const li = e.target.closest('[data-opt]'); if (li) { e.preventDefault(); pickCombo(Number(li.dataset.opt)); } });
    el('skill-list').addEventListener('click', (e) => { const b = e.target.closest('[data-rm-skill]'); if (b && !b.disabled) removeSkill(b.dataset.rmSkill); });
    el('skill-reco').addEventListener('click', (e) => { const b = e.target.closest('[data-reco]'); if (b) addSkills([b.dataset.reco]); });
    el('skill-reco-all').addEventListener('click', () => addSkills([...el('skill-reco').querySelectorAll('[data-reco]')].map((b) => b.dataset.reco)));

    // Keamanan
    el('pw-form').addEventListener('submit', changePassword);
    el('pw-form').addEventListener('input', updateRules);
    el('pw-form').addEventListener('click', (e) => { const b = e.target.closest('[data-eye]'); if (b) setEye(b, b.getAttribute('aria-pressed') !== 'true'); });
    el('logout-all').addEventListener('click', logoutAll);

    // Kelengkapan profil
    el('ready-toggle').addEventListener('click', () => {
        const open = !el('pf-complete').classList.contains('is-open');
        el('pf-complete').classList.toggle('is-open', open);
        el('ready-toggle').setAttribute('aria-expanded', String(open));
        el('ready-toggle').firstElementChild.textContent = open ? 'Sembunyikan' : 'Lihat daftar';
    });
    el('ready-list').addEventListener('click', (e) => {
        const b = e.target.closest('[data-go]');
        if (!b) return;
        goTo(b.dataset.go);
        if (b.dataset.go === 'data-diri' && el('bio-form').classList.contains('is-view')) setTimeout(() => setBioEdit(true), reduceMotion() ? 0 : 450);
        if (b.dataset.go === 'skill' && el('skill-add-row').hidden) setTimeout(() => toggleSkillAdd(true), reduceMotion() ? 0 : 450);
    });

    window.addEventListener('beforeunload', (e) => {
        if (bioDirty() || JSON.stringify(state.view) !== JSON.stringify(state.skills)) { e.preventDefault(); e.returnValue = ''; }
    });

    if (state.isApplicant) {
        document.addEventListener('click', (e) => {
            const add = e.target.closest('[data-add]');
            if (add) { openForm(add.dataset.add); return; }
            const edit = e.target.closest('[data-edit]');
            if (edit) { const [k, id] = edit.dataset.edit.split(':'); openForm(k, Number(id)); return; }
            const del = e.target.closest('[data-del]');
            if (del) { const [k, id] = del.dataset.del.split(':'); removeItem(k, Number(id)); return; }
            const retry = e.target.closest('[data-retry]');
            if (retry) { if (retry.dataset.retry === 'cv') loadCvs(); else loadSection(retry.dataset.retry); return; }
            if (e.target.closest('#prof-layer [data-close]')) { closeSheet(); return; }
            const find = (attr) => { const b = e.target.closest(`[${attr}]`); return b ? state.cvs?.find((x) => x.id === Number(b.getAttribute(attr))) : null; };
            const view = find('data-cv-view');
            if (view) { previewCv(view); return; }
            const dl = find('data-cv-dl');
            if (dl) { downloadProtected(profile.cv.fileUrl(dl.id), `${dl.name}.pdf`).catch((err) => toast(err.message, 'error')); return; }
            const rep = find('data-cv-replace');
            if (rep) {
                const pick = document.createElement('input');
                pick.type = 'file';
                pick.accept = 'application/pdf,.pdf';
                pick.addEventListener('change', () => uploadCv(pick.files?.[0], rep));
                pick.click();
                return;
            }
            const cvDel = find('data-cv-del');
            if (cvDel) {
                confirm({ title: 'Hapus CV?', message: `"${cvDel.name}" akan dihapus dari profil. Lamaran yang sudah dikirim tidak terpengaruh.`, confirmText: 'Hapus', danger: true })
                    .then((ok) => ok && profile.cv.remove(cvDel.id).then(() => { toast('CV dihapus.', 'success', 2000); return loadCvs(); }).catch((err) => toast(err.message, 'error')));
            }
        });
        document.addEventListener('keydown', (e) => {
            if (!sheet) return;
            if (e.key === 'Escape' && !document.querySelector('.jh-dialog')) closeSheet();
            trapFocus(e);
        });
        el('cv-input').addEventListener('change', (e) => uploadCv(e.target.files?.[0]));
        const drop = el('cv-drop');
        ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
        ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
        drop.addEventListener('drop', (e) => uploadCv(e.dataTransfer?.files?.[0]));

        renderCompletion();
        const fresh = refreshUser();
        // Isi profil didahulukan; daftar lowongan untuk saran skill diminta setelahnya agar tidak menyerobot antrean
        await Promise.all([...Object.keys(SECTIONS).map(loadSection), loadCvs(), fresh]);
        jobs.list({ per_page: 50, status: 'open' }).then((r) => {
            state.openJobs = Array.isArray(r.data) ? r.data : [];
            state.catalog = skillCatalog(state.openJobs, util.skillName);
            renderReco();
        }).catch(() => {});
    } else {
        await refreshUser();
    }

    state.loaded = true;
    el('prof-root').setAttribute('aria-busy', 'false');
    hydrateIcons();
    const hashId = location.hash.slice(1);
    if (hashId && el(hashId)) goTo(hashId, false);
    else spy();
    moveIndicator();
    syncSideSticky();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
