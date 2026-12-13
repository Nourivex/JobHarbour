/**
 * Alur melamar (Portal Pelamar V2): isi lamaran, periksa, kirim.
 * - Skill yang dikirim = skill profil + skill yang ditambahkan di sini. Skill tambahan disimpan ke profil
 *   (PUT /api/profile/skills) SEBELUM lamaran dikirim, supaya skor lamaran selalu sesuai dengan profil.
 * - Layar berhasil hanya tampil setelah POST /api/applications mengembalikan 201.
 * - Tombol kirim dikunci selama proses agar tidak terkirim dua kali; server juga menolak duplikat (409).
 */
import JH, { jobs, applications, matchmaking, profile, session, util, toast } from '../api.js';
import { EMPLOYMENT_SHORT, salaryRange, scoreCategory, icon } from '../job-ui.js';

const esc = util.escapeHtml;
const el = (id) => document.getElementById(id);
const norm = (s) => String(s || '').toLowerCase().trim();
const MAX_CV = 2 * 1024 * 1024;

function skillList(skills) {
    return (Array.isArray(skills) ? skills : [])
        .map((s) => (typeof s === 'string' ? s : (s?.name || s?.skill || '')).trim())
        .filter(Boolean);
}

const state = {
    user: null,
    job: null,
    profileSkills: [],
    added: [],
    cv: null,
    cvDocs: [],
    cvDocId: null,
    sending: false,
};

const allSkills = () => [...state.profileSkills, ...state.added];
const hasSkill = (name) => allSkills().some((s) => norm(s) === norm(name));

function show(step) {
    ['form', 'review', 'done'].forEach((s) => { el('apply-step-' + s).hidden = s !== step; });
    el('apply-state').hidden = true;
    window.scrollTo({ top: 0 });
}

function showState(html) {
    ['form', 'review', 'done'].forEach((s) => { el('apply-step-' + s).hidden = true; });
    const box = el('apply-state');
    box.innerHTML = html;
    box.hidden = false;
    el('apply-root').setAttribute('aria-busy', 'false');
}

// ------------------------------------------------------------------ skill dan skor
function renderSkills() {
    const reqs = new Set((state.job.requirements || []).map((r) => norm(util.skillName(r))));
    const tag = (s, isNew) => `<span class="ap-tag${reqs.has(norm(s)) ? ' is-hit' : ''}">${reqs.has(norm(s)) ? icon('check') : ''}${esc(s)}${isNew
        ? ` <span class="ap-plan">baru</span><button type="button" class="ml-0.5 border-0 bg-transparent p-0 cursor-pointer text-inherit" data-remove="${esc(s)}" aria-label="Hapus ${esc(s)}">${icon('x')}</button>`
        : ''}</span>`;
    el('apply-skills').innerHTML = state.profileSkills.map((s) => tag(s, false)).join('')
        + state.added.map((s) => tag(s, true)).join('')
        || '<p class="ap-fine m-0">Profilmu belum punya skill. Tambahkan skill yang kamu kuasai.</p>';

    const missing = (state.job.requirements || []).map((r) => util.skillName(r)).filter((s) => s && !hasSkill(s));
    el('apply-suggest').hidden = !missing.length;
    el('apply-suggest-list').innerHTML = missing.map((s) => `<button type="button" class="ap-chip" data-suggest="${esc(s)}">${icon('plus')}${esc(s)}</button>`).join('');

    renderScore();
}

function renderScore() {
    const m = matchmaking.calculate(allSkills(), state.job.requirements || []);
    const score = Math.round(m.score);
    const cat = scoreCategory(score);
    el('apply-score').textContent = `${score}%`;
    el('apply-score-label').textContent = cat.label;
    const gauge = el('apply-gauge');
    gauge.className = 'ap-gauge pb-1' + (score >= 80 ? '' : score >= 50 ? ' is-mid' : ' is-low');
    gauge.querySelector('i').style.width = `${score}%`;
    el('apply-score-desc').textContent = outcomeText(score);
    el('apply-reqs').innerHTML = (state.job.requirements || []).map((r) => {
        const name = util.skillName(r);
        const hit = hasSkill(name);
        return `<span class="ap-tag${hit ? ' is-hit' : ''}">${hit ? icon('check') : ''}${esc(name)}</span>`;
    }).join('') || '<p class="ap-fine m-0">Tidak ada syarat skill khusus.</p>';
    return score;
}

function outcomeText(score) {
    if (score >= 80) return 'Lamaran langsung lolos tahap Seleksi berkas saat dikirim.';
    if (score >= 50) return 'Lamaran masuk tahap Seleksi berkas dan ditinjau recruiter.';
    return 'Lamaran tetap bisa dikirim dan akan ditinjau recruiter di tahap Seleksi berkas.';
}

function addSkill(raw) {
    const name = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!name) return;
    if (hasSkill(name)) {
        toast(`${name} sudah ada di daftar.`, 'info', 2000);
        return;
    }
    state.added.push(name);
    renderSkills();
}

// ------------------------------------------------------------------ CV
function setCvError(msg) {
    el('apply-cv-error').textContent = msg || '';
}

function setCv(file) {
    setCvError('');
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
        setCvError('CV harus berformat PDF.');
        return;
    }
    if (file.size > MAX_CV) {
        setCvError('Ukuran CV melebihi 2 MB.');
        return;
    }
    state.cv = file;
    el('apply-cv-name').textContent = file.name;
    el('apply-cv-size').textContent = `${Math.max(1, Math.round(file.size / 1024))} KB`;
    el('apply-cv-drop').hidden = true;
    el('apply-cv-file').hidden = false;
}

// CV yang sudah tersimpan di profil: pilih salah satu, atau unggah file lain di bawahnya
function renderSavedCvs() {
    const box = el('apply-cv-saved');
    box.hidden = !state.cvDocs.length;
    if (!state.cvDocs.length) return;
    const opt = (value, title, sub) => `<label class="ap-check"><input type="radio" name="apply-cv-pick" value="${value}" ${String(state.cvDocId || '') === String(value) ? 'checked' : ''}>`
        + `<span class="min-w-0 truncate">${title}</span>${sub ? `<span class="n">${sub}</span>` : ''}</label>`;
    el('apply-cv-saved-list').innerHTML = state.cvDocs.map((d) => opt(Number(d.id), esc(d.name), `${Math.max(1, Math.round((d.size || 0) / 1024))} KB`)).join('')
        + opt('', 'Unggah file lain atau tanpa CV', '');
    syncCvPick();
}

function syncCvPick() {
    const usingSaved = !!state.cvDocId;
    el('apply-cv-drop').hidden = usingSaved || !!state.cv;
    el('apply-cv-file').hidden = usingSaved || !state.cv;
}

function clearCv() {
    state.cv = null;
    el('apply-cv-input').value = '';
    el('apply-cv-drop').hidden = false;
    el('apply-cv-file').hidden = true;
    el('apply-cv-input').focus();
}

// ------------------------------------------------------------------ periksa
function cvLabel() {
    const doc = state.cvDocId && state.cvDocs.find((d) => Number(d.id) === Number(state.cvDocId));
    if (doc) return `${esc(doc.name)} <span class="ap-muted font-medium">(dari profil)</span>`;
    return state.cv ? esc(state.cv.name) : '<span class="ap-muted font-medium">Tanpa CV</span>';
}

function renderReview() {
    const job = state.job;
    const score = Math.round(matchmaking.calculate(allSkills(), job.requirements || []).score);
    const cover = el('apply-cover').value.trim();
    el('apply-review').innerHTML = `
        <div>
            <p class="ap-fine mb-0.5">Lowongan</p>
            <b class="text-[1rem]">${esc(job.title)}</b>
            <p class="ap-meta m-0">${esc([job.company, job.location].filter(Boolean).join(' · '))}</p>
        </div>
        <div>
            <p class="ap-fine mb-1">Skill yang dikirim (${allSkills().length})</p>
            <div class="ap-tags">${allSkills().map((s) => `<span class="ap-tag">${esc(s)}</span>`).join('') || '<span class="ap-fine">Tidak ada</span>'}</div>
            ${state.added.length ? `<p class="ap-strip mt-3 mb-0">${icon('info')}<span>${state.added.length} skill baru (${state.added.map(esc).join(', ')}) akan disimpan ke profilmu lebih dulu.</span></p>` : ''}
        </div>
        <dl class="ap-kv">
            <dt>Skor kecocokan</dt><dd class="ap-num">${score}%, ${esc(scoreCategory(score).label)}</dd>
            <dt>Setelah dikirim</dt><dd class="font-medium">${esc(outcomeText(score))}</dd>
            <dt>CV</dt><dd>${cvLabel()}</dd>
            <dt>Catatan</dt><dd class="font-medium whitespace-pre-line">${cover ? esc(cover.length > 280 ? cover.slice(0, 280) + '...' : cover) : '<span class="ap-muted">Tidak ada</span>'}</dd>
        </dl>`;
    el('apply-submit-error').hidden = true;
}

function setSending(on, label) {
    state.sending = on;
    const btn = el('apply-submit');
    btn.disabled = on;
    el('apply-edit').disabled = on;
    btn.innerHTML = on ? `<span class="ap-spin"></span>${esc(label)}` : 'Kirim lamaran';
}

function conflictHtml(appId) {
    return `<div class="ap-empty">${icon('info', 'w-6 h-6')}<b>Kamu sudah melamar lowongan ini</b>
        <span>Lamaranmu sudah tercatat. Status dan tahap berikutnya bisa dilihat di halaman Lamaran.</span>
        <a class="ap-btn ap-btn-primary ap-btn-sm" href="/my-dock${appId ? '?lamaran=' + Number(appId) : ''}">Lihat status lamaran</a></div>`;
}

async function submit() {
    if (state.sending) return;
    const errBox = el('apply-submit-error');
    errBox.hidden = true;

    // 1. Simpan skill baru ke profil lebih dulu
    if (state.added.length) {
        setSending(true, 'Menyimpan skill');
        try {
            const res = await profile.updateSkills(allSkills());
            const saved = skillList(res.data?.skills);
            state.user.skills = res.data?.skills || allSkills();
            session.setUser(state.user);
            state.profileSkills = saved.length ? saved : allSkills();
            state.added = [];
        } catch (err) {
            setSending(false);
            errBox.textContent = `Skill baru gagal disimpan ke profil, jadi lamaran belum dikirim. ${err.message || ''}`.trim();
            errBox.hidden = false;
            return;
        }
    }

    // 2. Kirim lamaran
    setSending(true, 'Mengirim lamaran');
    try {
        const res = await applications.submit({
            job_vacancy_id: state.job.id,
            job_id: state.job.id,
            cover_letter: el('apply-cover').value.trim() || null,
            candidate_skills: allSkills(),
            cv_file: state.cvDocId ? null : state.cv,
            cv_document_id: state.cvDocId,
        });
        const data = res.data || {};
        const score = Math.round(Number(data.matchmaking_result?.match_score) || 0);
        const passed = data.pipeline_status?.stage_status === 'passed';
        el('apply-done-text').textContent = `Lamaran untuk ${state.job.title} di ${state.job.company} sudah diterima dengan skor kecocokan ${score}%. `
            + (passed ? 'Tahap Seleksi berkas langsung lolos; tahap berikutnya ditentukan recruiter.' : 'Recruiter akan meninjau lamaranmu di tahap Seleksi berkas.');
        if (data.application_id) el('apply-done-link').href = '/my-dock?lamaran=' + Number(data.application_id);
        show('done');
        el('apply-done-title').focus();
    } catch (err) {
        setSending(false);
        if (err.status === 409) {
            showState(conflictHtml(err.payload?.errors?.application_id));
            return;
        }
        const fieldErr = err.payload?.errors && Object.values(err.payload.errors).flat()[0];
        errBox.textContent = fieldErr || err.message || 'Lamaran gagal dikirim. Coba lagi.';
        errBox.hidden = false;
    }
}

// ------------------------------------------------------------------ mulai
async function init() {
    const user = JH.requireAuth('applicant');
    if (!user) return;
    state.user = user;
    state.profileSkills = skillList(user.skills);

    const jobId = Number(new URLSearchParams(location.search).get('job'));
    if (!jobId) {
        showState(`<div class="ap-empty">${icon('briefcase', 'w-6 h-6')}<b>Pilih lowongan dulu</b><span>Buka lowongan yang ingin kamu lamar, lalu tekan Lamar sekarang.</span><a class="ap-btn ap-btn-secondary ap-btn-sm" href="/catalog">Lihat lowongan</a></div>`);
        return;
    }
    el('apply-back').href = '/jobs/' + jobId;
    el('apply-cancel').href = '/jobs/' + jobId;

    let job;
    let apps;
    let cvs;
    try {
        [job, apps, cvs] = await Promise.all([
            jobs.show(jobId).then((r) => r.data),
            applications.list().catch(() => null),
            // Gagal memuat CV profil tidak menghalangi melamar; pilihan unggah tetap tersedia
            profile.cv.list().catch(() => null),
        ]);
    } catch (err) {
        showState(`<div class="ap-empty">${icon('alert', 'w-6 h-6')}<b>${err.status === 404 ? 'Lowongan tidak ditemukan' : 'Lowongan gagal dimuat'}</b><span>${err.status === 404 ? 'Lowongan ini mungkin sudah dihapus atau tautannya salah.' : 'Periksa koneksi, lalu muat ulang halaman.'}</span><a class="ap-btn ap-btn-secondary ap-btn-sm" href="/catalog">Lihat lowongan lain</a></div>`);
        return;
    }
    state.job = job;
    document.title = `Lamar ${job.title} - JobHarbour`;

    const existing = (Array.isArray(apps?.data) ? apps.data : []).find((a) => Number(a.job_vacancy_id) === job.id && a.status !== 'canceled');
    if (existing) { showState(conflictHtml(existing.id)); return; }
    if (job.status !== 'open' || (job.expires_at && new Date(job.expires_at) < new Date())) {
        showState(`<div class="ap-empty">${icon('info', 'w-6 h-6')}<b>Lowongan sudah ditutup</b><span>Lowongan ini tidak menerima lamaran baru.</span><a class="ap-btn ap-btn-secondary ap-btn-sm" href="/catalog">Lihat lowongan lain</a></div>`);
        return;
    }
    if (job.source_type === 'external' && job.application_url) {
        showState(`<div class="ap-empty">${icon('ext', 'w-6 h-6')}<b>Lamaran lewat situs perusahaan</b><span>Lowongan ini diterima langsung oleh ${esc(job.company)}.</span><a class="ap-btn ap-btn-primary ap-btn-sm" href="/jobs/${Number(job.id)}">Buka detail lowongan</a></div>`);
        return;
    }

    const salary = salaryRange(job);
    el('apply-job-line').textContent = [job.title, job.company, EMPLOYMENT_SHORT[job.employment_type] || job.employment_type, salary].filter(Boolean).join(' · ');
    state.cvDocs = Array.isArray(cvs?.data) ? cvs.data : [];
    renderSkills();
    renderSavedCvs();
    show('form');
    el('apply-root').setAttribute('aria-busy', 'false');

    // Skill
    el('apply-skill-add').addEventListener('click', () => { addSkill(el('apply-skill-input').value); el('apply-skill-input').value = ''; el('apply-skill-input').focus(); });
    el('apply-skill-input').addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        addSkill(e.target.value);
        e.target.value = '';
    });
    el('apply-skills').addEventListener('click', (e) => {
        const b = e.target.closest('[data-remove]');
        if (!b) return;
        state.added = state.added.filter((s) => s !== b.dataset.remove);
        renderSkills();
        el('apply-skill-input').focus();
    });
    el('apply-suggest-list').addEventListener('click', (e) => {
        const b = e.target.closest('[data-suggest]');
        if (b) addSkill(b.dataset.suggest);
    });

    // CV
    el('apply-cv-saved-list').addEventListener('change', (e) => {
        if (e.target.name !== 'apply-cv-pick') return;
        state.cvDocId = e.target.value ? Number(e.target.value) : null;
        syncCvPick();
    });
    el('apply-cv-input').addEventListener('change', (e) => setCv(e.target.files?.[0]));
    el('apply-cv-remove').addEventListener('click', clearCv);
    const drop = el('apply-cv-drop');
    ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('border-[var(--ap-sea)]'); }));
    ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('border-[var(--ap-sea)]'); }));
    drop.addEventListener('drop', (e) => setCv(e.dataTransfer?.files?.[0]));

    // Catatan
    el('apply-cover').addEventListener('input', (e) => { el('apply-cover-n').textContent = String(e.target.value.length); });

    // Langkah
    el('apply-form').addEventListener('submit', (e) => {
        e.preventDefault();
        renderReview();
        show('review');
        el('apply-review-title').focus();
    });
    el('apply-edit').addEventListener('click', () => { show('form'); el('apply-skill-input').focus(); });
    el('apply-submit').addEventListener('click', submit);

    // Peringatan bila meninggalkan halaman saat lamaran sedang dikirim
    window.addEventListener('beforeunload', (e) => { if (state.sending) { e.preventDefault(); e.returnValue = ''; } });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
