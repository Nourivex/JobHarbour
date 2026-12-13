/**
 * Halaman Lowongan (Portal Pelamar V2).
 * Semua angka berasal dari API: daftar lowongan dari GET /api/jobs, skor dari matchmaking.calculate
 * (Weighted Jaccard yang sama dengan backend), simpanan dari /api/saved-jobs.
 * Jumlah di panel filter dihitung dari lowongan yang sedang dibuka, bukan angka tetap.
 */
import { jobs, applications, matchmaking, session, util, toast } from '../api.js';
import { icon, rupiah, salaryRange, savedJobs, jobSourceBadge, EMPLOYMENT_SHORT, scoreCategory, companyLogo } from '../job-ui.js';

const esc = util.escapeHtml;
const el = (id) => document.getElementById(id);

// Tautan lama /catalog?job=ID diarahkan ke halaman detail
const params = new URLSearchParams(location.search);
const legacyJob = params.get('job');
if (legacyJob && /^\d+$/.test(legacyJob)) location.replace('/jobs/' + legacyJob);

const user = session.user();
const isApplicant = session.isLoggedIn() && user?.role === 'applicant';
const skills = isApplicant ? (user.skills || []) : [];
const scored = isApplicant && skills.length > 0;

const SALARY_STEPS = [3000000, 5000000, 8000000, 10000000, 15000000, 20000000, 25000000];
const SKILL_PREVIEW = 6;
const MATCH_OPTIONS = [
    { v: 'excellent', label: 'Sangat cocok', hint: '≥ 80%' },
    { v: 'good', label: 'Cukup cocok', hint: '50-79%' },
    { v: 'under', label: 'Belum cocok', hint: '< 50%' },
];

const lower = (s) => String(s || '').trim().toLowerCase();

const state = {
    tab: 'all',
    all: [],          // lowongan terbuka tanpa filter (sumber opsi dan jumlah filter)
    results: [],      // hasil API untuk kata kunci dan urutan saat ini
    applied: new Set(),
    search: params.get('search') || '',
    sort: scored ? 'match' : 'latest',
    match: new Set(),
    types: new Set(params.get('employment_type') ? [params.get('employment_type')] : []),
    city: lower(params.get('location')),
    salMin: 0,
    salMax: 0,
    skills: new Set(params.get('skill') ? [lower(params.get('skill'))] : []),
    skillQuery: '',
    skillMore: false,
    loading: true,
    error: false,
    drawer: false,
    savedError: false,
    animate: false,   // kartu masuk berurutan pada render berikutnya (setelah filter, cari, atau ganti tab)
};

function withMatch(list) {
    return list.map((job) => {
        if (!scored) return { ...job, _m: null };
        const m = matchmaking.calculate(skills, job.requirements || []);
        return { ...job, _m: { score: Math.round(m.score), matched: m.matched_skills.map(lower) } };
    });
}

async function fetchJobs(query = {}) {
    const res = await jobs.list({ per_page: 50, status: 'open', ...query });
    return withMatch(Array.isArray(res.data) ? res.data : []);
}

// ------------------------------------------------------------------ data turunan
const cityKey = (j) => lower(j.location);
const reqNames = (j) => (j.requirements || []).map((r) => util.skillName(r)).filter(Boolean);

function facets() {
    const count = (fn) => {
        const m = new Map();
        state.all.forEach((j) => fn(j).forEach(([k, name]) => {
            if (!k) return;
            const cur = m.get(k);
            m.set(k, { name: cur?.name || name, n: (cur?.n || 0) + 1 });
        }));
        return m;
    };
    const cities = count((j) => [[cityKey(j), (j.location || '').trim()]]);
    const types = count((j) => [[j.employment_type, EMPLOYMENT_SHORT[j.employment_type] || j.employment_type]]);
    // Satu lowongan dihitung sekali per skill walau ditulis dua kali
    const skillMap = count((j) => [...new Map(reqNames(j).map((s) => [lower(s), s])).entries()]);
    const byCount = (m) => [...m.entries()].sort((a, b) => b[1].n - a[1].n || a[1].name.localeCompare(b[1].name, 'id'));
    return { cities: byCount(cities), types, skills: byCount(skillMap) };
}

function filterCount() {
    return state.types.size + state.match.size + state.skills.size + (state.city ? 1 : 0) + (state.salMin || state.salMax ? 1 : 0);
}

/** Batas gaji yang dipilih; bila minimum lebih besar dari maksimum, keduanya ditukar. */
function salaryBounds() {
    const a = state.salMin;
    const b = state.salMax;
    return a && b && a > b ? [b, a] : [a, b];
}

function salaryOk(j) {
    const [min, max] = salaryBounds();
    if (!min && !max) return true;
    const lo = Number(j.salary_min || j.salary_max || 0);
    const hi = Number(j.salary_max || j.salary_min || 0);
    if (!lo && !hi) return false;
    if (min && hi < min) return false;
    if (max && lo > max) return false;
    return true;
}

function applyFilters(list) {
    let out = list.filter((j) => {
        if (state.types.size && !state.types.has(j.employment_type)) return false;
        if (state.city && cityKey(j) !== state.city) return false;
        if (!salaryOk(j)) return false;
        if (state.skills.size && !reqNames(j).some((s) => state.skills.has(lower(s)))) return false;
        if (state.match.size && j._m && !state.match.has(scoreCategory(j._m.score).key)) return false;
        return true;
    });
    if (state.sort === 'match' && scored) out = [...out].sort((a, b) => b._m.score - a._m.score);
    return out;
}

/** Alamat halaman ikut filter utama, supaya bisa dimuat ulang dan dibagikan. */
function syncUrl() {
    const q = new URLSearchParams();
    if (state.search) q.set('search', state.search);
    if (state.city) q.set('location', state.city);
    if (state.types.size === 1) q.set('employment_type', [...state.types][0]);
    if (state.skills.size === 1) q.set('skill', [...state.skills][0]);
    const next = location.pathname + (q.toString() ? `?${q}` : '');
    if (next !== location.pathname + location.search) history.replaceState(null, '', next);
}

// ------------------------------------------------------------------ kartu
function scoreBadge(m) {
    if (!m) return '';
    const cat = scoreCategory(m.score);
    const tone = m.score >= 80 ? 'is-hi' : m.score >= 50 ? 'is-mid' : 'is-low';
    return `<span class="cat-score ${tone}" title="${esc(cat.label)}" aria-label="Skor kecocokan ${m.score} persen, ${esc(cat.label)}">
        <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" class="t"/>${m.score > 0 ? `<circle cx="10" cy="10" r="8" class="v" pathLength="100" style="stroke-dasharray:${m.score} 100"/>` : ''}</svg>${m.score}% Cocok</span>`;
}

function tags(job) {
    const reqs = reqNames(job);
    if (!reqs.length) return '';
    const hits = job._m ? job._m.matched : [];
    const shown = reqs.slice(0, 5).map((s) => {
        const hit = hits.includes(lower(s));
        return `<span class="cat-tag${hit ? ' is-hit' : ''}">${hit ? icon('check') : ''}${esc(s)}</span>`;
    }).join('');
    const more = reqs.length > 5 ? `<span class="cat-tag is-more">+${reqs.length - 5}</span>` : '';
    return `<div class="cat-tags" aria-label="Skill yang diminta${scored ? ', yang bertanda centang sudah ada di profilmu' : ''}">${shown}${more}</div>`;
}

function saveButton(jobId) {
    const on = savedJobs.has(jobId);
    return `<button type="button" class="cat-save" data-save="${Number(jobId)}" aria-pressed="${on}" aria-label="${on ? 'Hapus dari tersimpan' : 'Simpan lowongan'}" title="${on ? 'Hapus dari tersimpan' : 'Simpan lowongan'}">${icon('bookmark')}</button>`;
}

function card(job, i = 0) {
    const salary = salaryRange(job);
    const applied = state.applied.has(Number(job.id));
    const posted = job.published_at || job.created_at;
    const badges = [
        applied ? `<span class="ap-badge ap-badge-ok">${icon('check', 'w-3 h-3')}Sudah dilamar</span>` : '',
        job.status === 'closed' ? '<span class="ap-badge ap-badge-mute">Ditutup</span>' : '',
        jobSourceBadge(job),
    ].join('');
    return `
        <article class="cat-card" style="--i:${i}">
            ${companyLogo(job, 'cat-logo')}
            <div class="cat-card-body">
                <div class="cat-card-top">
                    <div class="min-w-0">
                        <h3 class="cat-card-title"><a href="/jobs/${Number(job.id)}">${esc(job.title)}</a></h3>
                        <p class="cat-card-co">${esc(job.company || '')}</p>
                    </div>
                    ${scoreBadge(job._m)}
                </div>
                <ul class="cat-meta">
                    ${job.location ? `<li>${icon('pin')}${esc(job.location)}</li>` : ''}
                    ${job.employment_type ? `<li>${icon('briefcase')}${esc(EMPLOYMENT_SHORT[job.employment_type] || job.employment_type)}</li>` : ''}
                    ${posted ? `<li>${icon('clock')}Diposting ${esc(util.formatDate(posted))}</li>` : ''}
                </ul>
                <div class="cat-card-row">
                    <p class="cat-salary">${salary ? `${salary} <span>/ bulan</span>` : '<span>Gaji tidak dicantumkan</span>'}</p>
                    ${saveButton(job.id)}
                </div>
                ${tags(job)}
                ${badges.trim() ? `<div class="cat-badges">${badges}</div>` : ''}
            </div>
        </article>`;
}

function unavailableCard(item) {
    const j = item.job || {};
    return `
        <article class="cat-card is-gone">
            ${companyLogo(j, 'cat-logo')}
            <div class="cat-card-body">
                <div class="cat-card-top">
                    <div class="min-w-0">
                        <h3 class="cat-card-title">${esc(j.title || 'Lowongan')}</h3>
                        <p class="cat-card-co">${esc(j.company || '')}</p>
                    </div>
                    <span class="ap-badge ap-badge-mute">Tidak tersedia lagi</span>
                </div>
                <div class="cat-card-row">
                    <p class="ap-fine m-0">Lowongan ini sudah tidak tampil di katalog.</p>
                    <button type="button" class="ap-btn ap-btn-ghost ap-btn-sm" data-save="${Number(item.job_id)}" aria-pressed="true">${icon('trash')}Hapus</button>
                </div>
            </div>
        </article>`;
}

// ------------------------------------------------------------------ panel filter
function check(group, value, label, n, on, extra = '') {
    const off = n === 0 && !on;
    return `<label class="cat-opt${off ? ' is-off' : ''}"><input type="checkbox" data-f="${group}" value="${esc(value)}" ${on ? 'checked' : ''} ${off ? 'disabled' : ''}><span>${label}${extra}</span>${n === null ? '' : `<span class="n">${n}</span>`}</label>`;
}

function skillListHtml(f) {
    const q = lower(state.skillQuery);
    const list = f.skills.filter(([k, s]) => !q || k.includes(q) || lower(s.name).includes(q));
    // Skill yang sedang dipilih selalu tampil walau di luar daftar pendek
    const chosen = list.filter(([k]) => state.skills.has(k));
    const rest = list.filter(([k]) => !state.skills.has(k));
    const open = state.skillMore || q;
    const visible = [...chosen, ...(open ? rest : rest.slice(0, Math.max(SKILL_PREVIEW - chosen.length, 0)))];
    if (!list.length) return `<p class="ap-fine m-0">${q ? 'Tidak ada skill dengan kata itu.' : 'Belum ada data skill.'}</p>`;
    const hidden = list.length - visible.length;
    return visible.map(([k, s]) => check('skill', k, esc(s.name), s.n, state.skills.has(k))).join('')
        + (q ? '' : hidden > 0
            ? `<button type="button" class="cat-more" data-skill-more aria-expanded="false">Lihat ${hidden} lainnya ${icon('chevdown')}</button>`
            : state.skillMore && list.length > SKILL_PREVIEW ? `<button type="button" class="cat-more is-open" data-skill-more aria-expanded="true">Tampilkan lebih sedikit ${icon('chevdown')}</button>` : '');
}

function salaryOptions(selected, emptyLabel) {
    return `<option value="0">${emptyLabel}</option>`
        + SALARY_STEPS.map((v) => `<option value="${v}" ${selected === v ? 'selected' : ''}>${rupiah(v)}</option>`).join('');
}

function filtersHtml(where) {
    const f = facets();
    const matchCounts = new Map();
    state.all.forEach((j) => j._m && matchCounts.set(scoreCategory(j._m.score).key, (matchCounts.get(scoreCategory(j._m.score).key) || 0) + 1));
    const typeKeys = Object.keys(EMPLOYMENT_SHORT);
    [...f.types.keys()].forEach((k) => { if (!typeKeys.includes(k)) typeKeys.push(k); });
    return `
        ${scored ? `<fieldset class="cat-group"><legend>Tingkat Kecocokan</legend>
            ${MATCH_OPTIONS.map((o) => check('match', o.v, esc(o.label), matchCounts.get(o.v) || 0, state.match.has(o.v), ` <small>${esc(o.hint)}</small>`)).join('')}
        </fieldset>` : ''}
        <fieldset class="cat-group"><legend>Tipe Pekerjaan</legend>
            ${typeKeys.map((k) => check('type', k, esc(EMPLOYMENT_SHORT[k] || k), f.types.get(k)?.n || 0, state.types.has(k))).join('')}
        </fieldset>
        <div class="cat-group">
            <label class="cat-legend" for="cat-city-${where}">Lokasi</label>
            <div class="cat-selectwrap">
                <select id="cat-city-${where}" data-f="city" class="ap-select">
                    <option value="">Semua lokasi</option>
                    ${f.cities.map(([k, c]) => `<option value="${esc(k)}" ${state.city === k ? 'selected' : ''}>${esc(c.name)} (${c.n})</option>`).join('')}
                </select>
            </div>
        </div>
        <fieldset class="cat-group"><legend>Rentang Gaji <small>(per bulan)</small></legend>
            <div class="cat-range">
                <select data-f="salmin" class="ap-select" aria-label="Gaji minimum">${salaryOptions(state.salMin, 'Min')}</select>
                <select data-f="salmax" class="ap-select" aria-label="Gaji maksimum">${salaryOptions(state.salMax, 'Maks')}</select>
            </div>
            ${state.salMin || state.salMax ? '<p class="ap-fine mt-1.5 mb-0">Lowongan tanpa info gaji tidak ikut ditampilkan.</p>' : ''}
        </fieldset>
        <fieldset class="cat-group"><legend>Keahlian</legend>
            <label class="cat-skillq">${icon('search')}<input type="search" data-f="skillq" value="${esc(state.skillQuery)}" placeholder="Cari keahlian" aria-label="Cari keahlian" autocomplete="off"></label>
            <div data-skill-list>${skillListHtml(f)}</div>
        </fieldset>`;
}

function renderSideFilters() {
    el('cat-filters').innerHTML = filtersHtml('side');
}

function drawerHtml() {
    const resultN = applyFilters(state.results).length;
    return `
        <div class="ap-overlay" data-fclose></div>
        <aside class="ap-drawer" role="dialog" aria-modal="true" aria-labelledby="cat-ftitle">
            <span class="ap-grab"></span>
            <div class="ap-drawer-head">
                <h2 id="cat-ftitle" class="flex-1">Filter lowongan</h2>
                <button type="button" class="ap-icon-btn" data-fclose id="cat-fclose" aria-label="Tutup filter">${icon('x')}</button>
            </div>
            <div class="ap-drawer-body cat-filters" data-drawer-filters>${filtersHtml('sheet')}</div>
            <div class="ap-drawer-foot">
                <button type="button" class="ap-btn ap-btn-secondary" data-freset>Reset</button>
                <button type="button" class="ap-btn ap-btn-primary" data-fclose data-fcount>Tampilkan ${resultN} lowongan</button>
            </div>
        </aside>`;
}

function setDrawer(open) {
    state.drawer = open;
    const layer = el('cat-layer');
    if (!open) {
        layer.innerHTML = '';
        document.body.classList.remove('ap-lock');
        el('cat-filter-btn').focus();
        return;
    }
    layer.innerHTML = drawerHtml();
    document.body.classList.add('ap-lock');
    el('cat-fclose')?.focus();
}

// ------------------------------------------------------------------ render
function activeChips() {
    const f = facets();
    const chips = [];
    state.match.forEach((v) => chips.push(['match', v, MATCH_OPTIONS.find((o) => o.v === v)?.label || v]));
    state.types.forEach((v) => chips.push(['type', v, EMPLOYMENT_SHORT[v] || v]));
    if (state.city) chips.push(['city', state.city, f.cities.find(([k]) => k === state.city)?.[1].name || state.city]);
    const [min, max] = salaryBounds();
    if (min || max) {
        const label = min && max ? `${rupiah(min)} - ${rupiah(max)}` : min ? `Mulai ${rupiah(min)}` : `Sampai ${rupiah(max)}`;
        chips.push(['salary', '', label]);
    }
    state.skills.forEach((v) => chips.push(['skill', v, f.skills.find(([k]) => k === v)?.[1].name || v]));
    return chips;
}

function renderMeta() {
    const n = filterCount();
    const badge = el('cat-filter-n');
    badge.hidden = !n;
    badge.textContent = String(n);
    document.querySelectorAll('[data-freset]').forEach((b) => { if (b.closest('.cat-side')) b.hidden = !n; });
    const box = el('cat-active');
    const chips = state.tab === 'all' ? activeChips() : [];
    box.hidden = !chips.length;
    box.innerHTML = chips.map(([g, v, label]) => `<button type="button" class="cat-chip" data-rm="${g}" data-v="${esc(v)}" aria-label="Hapus filter ${esc(label)}">${esc(label)}${icon('x')}</button>`).join('')
        + (chips.length > 1 ? '<button type="button" class="cat-chip-clear" data-reset>Hapus semua</button>' : '');
}

function renderTabs() {
    const saved = el('cat-tab-saved');
    saved.hidden = !isApplicant;
    el('cat-tab-all').setAttribute('aria-selected', String(state.tab === 'all'));
    saved.setAttribute('aria-selected', String(state.tab === 'saved'));
    el('cat-n-all').textContent = state.loading ? '' : String(state.all.length);
    el('cat-n-saved').textContent = savedJobs.loaded ? String(savedJobs.ids.size) : '';
}

function renderHero() {
    const sel = el('cat-hero-city');
    const f = facets();
    sel.innerHTML = '<option value="">Semua lokasi</option>' + f.cities.map(([k, c]) => `<option value="${esc(k)}" ${state.city === k ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
    const companies = new Set(state.all.map((j) => lower(j.company)).filter(Boolean)).size;
    el('cat-stats').innerHTML = state.all.length
        ? `<span><b>${state.all.length}</b> lowongan dibuka</span><span><b>${companies}</b> perusahaan</span><span><b>${f.cities.length}</b> kota</span>`
        : '';
}

function render() {
    renderTabs();
    renderMeta();
    const list = el('cat-list');
    // Animasi masuk hanya setelah isi daftar berubah, bukan saat simpan atau render ulang biasa
    list.classList.remove('is-anim');
    if (state.animate && !state.loading) { void list.offsetWidth; list.classList.add('is-anim'); state.animate = false; }
    const count = el('cat-count');
    document.querySelectorAll('[data-all-only]').forEach((x) => { x.hidden = state.tab !== 'all'; });

    if (state.error) {
        count.textContent = '';
        list.innerHTML = `<div class="ap-alert" role="alert">${icon('alert')}<span>Lowongan gagal dimuat. Periksa koneksi, lalu coba lagi.</span><button type="button" data-retry>Coba lagi</button></div>`;
        return;
    }
    if (state.loading) return;
    el('cat-root').setAttribute('aria-busy', 'false');

    if (state.tab === 'saved') {
        if (state.savedError) {
            count.textContent = '';
            list.innerHTML = `<div class="ap-alert" role="alert">${icon('alert')}<span>Lowongan tersimpan gagal dimuat. Muat ulang halaman untuk mencoba lagi.</span></div>`;
            return;
        }
        const items = savedJobs.items;
        count.textContent = `${items.length} lowongan tersimpan`;
        if (!items.length) {
            list.innerHTML = `<div class="ap-empty">${icon('bookmark', 'w-6 h-6')}<b>Belum ada lowongan tersimpan</b><span>Tekan ikon simpan di kartu lowongan untuk mengumpulkannya di sini.</span><button type="button" class="ap-btn ap-btn-secondary ap-btn-sm" data-goto-all>Lihat semua lowongan</button></div>`;
            return;
        }
        list.innerHTML = withMatch(items.filter((i) => i.available).map((i) => i.job)).map((j, i) => card(j, i)).join('')
            + items.filter((i) => !i.available).map(unavailableCard).join('');
        return;
    }

    const shown = applyFilters(state.results);
    count.innerHTML = shown.length === state.results.length
        ? `<b>${shown.length}</b> lowongan tersedia`
        : `<b>${shown.length}</b> dari ${state.results.length} lowongan`;
    if (!shown.length) {
        const filtered = filterCount() || state.search;
        list.innerHTML = filtered
            ? `<div class="ap-empty">${icon('search', 'w-6 h-6')}<b>Tidak ada lowongan yang cocok</b><span>Coba kata kunci lain atau kurangi filter.</span><button type="button" class="ap-btn ap-btn-secondary ap-btn-sm" data-reset>Hapus semua filter</button></div>`
            : `<div class="ap-empty">${icon('briefcase', 'w-6 h-6')}<b>Belum ada lowongan yang dibuka</b><span>Lowongan baru akan tampil di sini setelah recruiter menerbitkannya.</span></div>`;
        return;
    }
    list.innerHTML = shown.map((j, i) => card(j, i)).join('');
}

/** Filter berubah: daftar, panel lain, dan alamat ikut diperbarui. */
function filtersChanged(source) {
    state.animate = true;
    render();
    syncUrl();
    if (source !== 'side') renderSideFilters();
    const sheet = el('cat-layer').querySelector('[data-drawer-filters]');
    if (sheet && source !== 'sheet') sheet.innerHTML = filtersHtml('sheet');
    const fc = el('cat-layer').querySelector('[data-fcount]');
    if (fc) fc.textContent = `Tampilkan ${applyFilters(state.results).length} lowongan`;
    const hero = el('cat-hero-city');
    if (hero.value !== state.city) hero.value = state.city;
}

// ------------------------------------------------------------------ data
async function reload() {
    const apiSort = state.sort === 'match' ? 'latest' : state.sort;
    try {
        state.results = await fetchJobs({ search: state.search, sort: apiSort });
        state.error = false;
    } catch (err) {
        console.error(err);
        state.error = true;
    }
    state.loading = false;
    state.animate = true;
    render();
    syncUrl();
}

function resetFilters() {
    state.match.clear();
    state.types.clear();
    state.skills.clear();
    state.city = '';
    state.salMin = 0;
    state.salMax = 0;
    state.skillQuery = '';
}

function resetAll() {
    resetFilters();
    const hadSearch = !!state.search;
    state.search = '';
    el('cat-search').value = '';
    filtersChanged();
    if (hadSearch) reload();
}

async function toggleSave(btn) {
    if (!isApplicant) {
        location.href = '/login?next=' + encodeURIComponent(location.pathname + location.search);
        return;
    }
    const id = Number(btn.dataset.save);
    const wasSaved = savedJobs.has(id);
    btn.setAttribute('aria-busy', 'true');
    try {
        await savedJobs.toggle(id);
        if (state.tab === 'saved' || !wasSaved) await savedJobs.load();
        state.savedError = false;
        toast(wasSaved ? 'Dihapus dari lowongan tersimpan.' : 'Lowongan disimpan.', 'success', 2200);
    } catch (err) {
        toast(err.message || 'Gagal memperbarui simpanan. Coba lagi.', 'error');
    }
    render();
    // Kembalikan fokus ke tombol yang sama setelah daftar dirender ulang; ikon berdenyut saat disimpan
    const again = el('cat-list').querySelector(`[data-save="${id}"]`);
    again?.focus();
    if (again && savedJobs.has(id)) again.classList.add('is-pop');
}

/** Perubahan isian filter dari panel samping atau panel bawah. */
function onFilterInput(e, source) {
    const t = e.target;
    const g = t.dataset?.f;
    if (!g) return;
    if (g === 'skillq') {
        state.skillQuery = t.value;
        const f = facets();
        document.querySelectorAll('[data-skill-list]').forEach((box) => { box.innerHTML = skillListHtml(f); });
        return;
    }
    if (e.type === 'input') return;
    const sets = { match: state.match, type: state.types, skill: state.skills };
    if (sets[g]) t.checked ? sets[g].add(t.value) : sets[g].delete(t.value);
    if (g === 'city') state.city = t.value;
    if (g === 'salmin') state.salMin = Number(t.value);
    if (g === 'salmax') state.salMax = Number(t.value);
    filtersChanged(source);
}

function onFilterClick(e, source) {
    const more = e.target.closest('[data-skill-more]');
    if (more) {
        state.skillMore = !state.skillMore;
        const f = facets();
        document.querySelectorAll('[data-skill-list]').forEach((box) => { box.innerHTML = skillListHtml(f); });
        e.currentTarget.querySelector('[data-skill-more]')?.focus();
        return;
    }
    if (e.target.closest('[data-freset]')) {
        resetFilters();
        filtersChanged();
    }
}

// ------------------------------------------------------------------ mulai
document.addEventListener('DOMContentLoaded', async () => {
    const sortSel = el('cat-sort');
    if (!scored) sortSel.querySelector('[data-applicant-only]')?.remove();
    sortSel.value = state.sort;
    el('cat-search').value = state.search;
    el('cat-guest').hidden = session.isLoggedIn();
    el('cat-noskill').hidden = !(isApplicant && !skills.length);
    if (scored) el('cat-sub').textContent = 'Jelajahi lowongan yang sedang dibuka, lengkap dengan skor kecocokan dari skill di profilmu.';

    try {
        const [all, apps] = await Promise.all([
            fetchJobs({ sort: 'latest' }),
            isApplicant ? applications.list().catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
            isApplicant ? savedJobs.load().catch((e) => { console.error(e); state.savedError = true; }) : Promise.resolve(),
        ]);
        state.all = all;
        const list = Array.isArray(apps?.data) ? apps.data : [];
        state.applied = new Set(list.filter((a) => a.status !== 'canceled').map((a) => Number(a.job_vacancy_id || a.job_id)));
    } catch (err) {
        console.error(err);
    }
    // Lokasi dari alamat yang tidak ada di data diabaikan
    if (state.city && !state.all.some((j) => cityKey(j) === state.city)) state.city = '';
    renderHero();
    renderSideFilters();
    await reload();

    // Tab
    const setTab = (tab) => { state.tab = tab; state.animate = true; render(); };
    el('cat-tab-all').addEventListener('click', () => setTab('all'));
    el('cat-tab-saved').addEventListener('click', () => setTab('saved'));
    el('cat-tabs').addEventListener('keydown', (e) => {
        if (!isApplicant || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
        setTab(state.tab === 'all' ? 'saved' : 'all');
        el(state.tab === 'all' ? 'cat-tab-all' : 'cat-tab-saved').focus();
    });

    // Pencarian di kepala halaman: ketik (dengan jeda) atau tekan Cari
    let timer;
    const runSearch = () => {
        clearTimeout(timer);
        const q = el('cat-search').value.trim();
        if (q === state.search) return;
        state.search = q;
        if (state.tab !== 'all') state.tab = 'all';
        reload();
    };
    el('cat-search').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(runSearch, 350); });
    el('cat-bar').addEventListener('submit', (e) => {
        e.preventDefault();
        runSearch();
        if (state.tab !== 'all') setTab('all');
        el('cat-list').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
    el('cat-hero-city').addEventListener('change', (e) => { state.city = e.target.value; filtersChanged(); });
    sortSel.addEventListener('change', () => { state.sort = sortSel.value; reload(); });

    // Panel filter samping
    const side = el('cat-filters');
    side.addEventListener('change', (e) => onFilterInput(e, 'side'));
    side.addEventListener('input', (e) => onFilterInput(e, 'side'));
    side.addEventListener('click', (e) => onFilterClick(e, 'side'));
    document.querySelector('.cat-side-head [data-freset]').addEventListener('click', () => { resetFilters(); filtersChanged(); });

    // Filter aktif
    el('cat-active').addEventListener('click', (e) => {
        if (e.target.closest('[data-reset]')) { resetAll(); return; }
        const c = e.target.closest('[data-rm]');
        if (!c) return;
        const { rm, v } = c.dataset;
        if (rm === 'match') state.match.delete(v);
        if (rm === 'type') state.types.delete(v);
        if (rm === 'skill') state.skills.delete(v);
        if (rm === 'city') state.city = '';
        if (rm === 'salary') { state.salMin = 0; state.salMax = 0; }
        filtersChanged();
        el('cat-active').querySelector('.cat-chip')?.focus();
    });

    el('cat-filter-btn').addEventListener('click', () => setDrawer(true));

    // Aksi di daftar
    el('cat-list').addEventListener('click', (e) => {
        const save = e.target.closest('[data-save]');
        if (save) { e.preventDefault(); toggleSave(save); return; }
        if (e.target.closest('[data-reset]')) resetAll();
        if (e.target.closest('[data-retry]')) { state.error = false; state.loading = true; reload(); }
        if (e.target.closest('[data-goto-all]')) setTab('all');
    });

    // Panel filter bawah (ponsel dan tablet)
    const layer = el('cat-layer');
    layer.addEventListener('click', (e) => {
        if (e.target.closest('[data-fclose]')) { setDrawer(false); return; }
        onFilterClick(e, 'sheet');
    });
    layer.addEventListener('change', (e) => onFilterInput(e, 'sheet'));
    layer.addEventListener('input', (e) => onFilterInput(e, 'sheet'));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && state.drawer && !document.querySelector('.jh-dialog')) setDrawer(false);
    });
    // Panel bawah ditutup otomatis bila layar melebar dan panel samping tampil
    matchMedia('(min-width: 1024px)').addEventListener('change', (m) => { if (m.matches && state.drawer) setDrawer(false); });
});
