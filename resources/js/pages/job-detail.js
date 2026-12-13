/**
 * Detail lowongan (Portal Pelamar V2).
 * Isi dari GET /api/jobs/{id}; skor dari matchmaking.calculate (Weighted Jaccard yang sama dengan backend);
 * status sudah dilamar dari GET /api/applications; simpan lewat /api/saved-jobs.
 */
import { jobs, applications, matchmaking, reports, session, util, toast } from '../api.js';
import { EMPLOYMENT_SHORT, jobCode, salaryRange, remainingQuota, scoreCategory, savedJobs, jobSourceBadge, icon, companyLogo } from '../job-ui.js';
import { descriptionSections, sectionIconName } from '../dock-ui.js';

const esc = util.escapeHtml;
const el = (id) => document.getElementById(id);
const root = el('job-detail-root');
const jobId = Number(root?.dataset.jobId);

const user = session.user();
const loggedIn = session.isLoggedIn() && user;
const isApplicant = loggedIn && user.role === 'applicant';
const isRecruiter = loggedIn && user.role === 'recruiter';

const LEVELS = [
    { key: 'required', label: 'Wajib', weight: 3 },
    { key: 'important', label: 'Penting', weight: 2 },
    { key: 'nice_to_have', label: 'Nilai tambah', weight: 1 },
];

const levelOf = (req) => {
    const l = String(req.level || 'required').toLowerCase().replace('-', '_');
    return LEVELS.some((x) => x.key === l) ? l : 'required';
};
const weightOf = (req) => {
    const w = Number(req.weight);
    return w > 0 ? w : (LEVELS.find((x) => x.key === levelOf(req))?.weight || 2);
};
const isExpired = (job) => job.expires_at && new Date(job.expires_at).getTime() < Date.now();
const isOpen = (job) => job.status === 'open' && !isExpired(job);
const norm = (s) => String(s || '').toLowerCase().trim();

const state = { job: null, applied: null, match: null };

// ------------------------------------------------------------------ kepala
function saveButtonHtml() {
    const on = savedJobs.has(jobId);
    return `<button type="button" id="detail-save" class="ap-btn ap-btn-secondary jd-save" aria-pressed="${on}">${icon('bookmark')}<span>${on ? 'Tersimpan' : 'Simpan'}</span></button>`;
}

function renderHeader(job) {
    const salary = salaryRange(job);
    const posted = job.published_at || job.created_at;
    const badges = [
        state.applied ? `<span class="ap-badge ap-badge-ok">${icon('check', 'w-3 h-3')}Sudah dilamar</span>` : '',
        isOpen(job) ? '' : '<span class="ap-badge ap-badge-mute">Ditutup</span>',
        jobSourceBadge(job),
    ].join('');
    el('detail-crumb').textContent = job.title;
    el('detail-header').innerHTML = `
        ${companyLogo(job, 'jd-logo')}
        <div class="jd-head-main">
            <div class="jd-head-top">
                <div class="min-w-0">
                    <div class="jd-badges">${badges}</div>
                    <h1 class="jd-title">${esc(job.title)}</h1>
                    <p class="jd-co">${icon('building')}${esc(job.company || '')}</p>
                </div>
                <div class="jd-actions">
                    <button type="button" id="detail-share" class="ap-icon-btn" aria-label="Bagikan lowongan" title="Bagikan lowongan">${icon('share')}</button>
                    ${isApplicant || !loggedIn ? saveButtonHtml() : ''}
                </div>
            </div>
            <div class="jd-head-bottom">
                <ul class="jd-meta">
                    ${job.location ? `<li>${icon('pin')}${esc(job.location)}</li>` : ''}
                    ${job.employment_type ? `<li>${icon('briefcase')}${esc(EMPLOYMENT_SHORT[job.employment_type] || job.employment_type)}</li>` : ''}
                    ${posted ? `<li>${icon('calendar')}Diposting ${esc(util.formatDate(posted))}</li>` : ''}
                    ${job.expires_at ? `<li class="${isExpired(job) ? 'is-late' : ''}">${icon('clock')}Batas lamar ${esc(util.formatDate(job.expires_at))}</li>` : ''}
                </ul>
                <div class="jd-salary">${icon('wallet')}<div>${salary ? `<b>${salary}</b><span>per bulan</span>` : '<b>Gaji tidak dicantumkan</b><span>Tanyakan ke recruiter saat proses seleksi</span>'}</div></div>
            </div>
        </div>`;
}

// ------------------------------------------------------------------ isi tab
function descriptionHtml(job) {
    const groups = descriptionSections(job.description);
    if (!groups.length) return '<p class="ap-muted m-0">Recruiter tidak menuliskan deskripsi untuk lowongan ini.</p>';
    return `<div class="dk-prose">${groups.map((g) => {
        const ic = g.title ? sectionIconName(g.title) : null;
        return `<div class="dk-sec">${g.title ? `<h4>${ic ? icon(ic) : ''}<span>${esc(g.title)}</span></h4>` : ''}${g.items.map((b) => (b.type === 'ul'
            ? `<ul>${b.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`
            : `<p>${esc(b.text)}</p>`)).join('')}</div>`;
    }).join('')}</div>`;
}

function renderBody(job) {
    const reqs = job.requirements || [];
    const owned = new Set((isApplicant ? user.skills || [] : []).map((s) => norm(typeof s === 'object' ? (s.name || s.skill) : s)));
    const matched = new Set((state.match?.matched_skills || []).map(norm));
    const groups = LEVELS.map((lv) => ({ ...lv, items: reqs.filter((r) => levelOf(r) === lv.key) })).filter((g) => g.items.length);
    const chip = (r, lv) => {
        const name = util.skillName(r);
        const hit = isApplicant && (matched.has(norm(name)) || owned.has(norm(name)));
        return `<span class="jd-skill is-${lv}${hit ? ' is-hit' : ''}">${hit ? icon('check') : ''}${esc(name)}${hit ? '<span class="sr-only"> (sudah ada di profilmu)</span>' : ''}</span>`;
    };
    const rows = [
        ['Kode lowongan', `<span class="ap-num">${esc(jobCode(job))}</span>`],
        ['Jenis kerja', esc(EMPLOYMENT_SHORT[job.employment_type] || job.employment_type || '-')],
        ['Lokasi', esc(job.location || '-')],
        ['Kuota', `${esc(job.quota ?? '-')} kandidat`],
        ['Sisa kuota', `${remainingQuota(job)} posisi`],
        ['Batas lamar', job.expires_at ? `<span class="${isExpired(job) ? 'text-[var(--ap-err)]' : 'text-[var(--ap-primary)]'}">${esc(util.formatDate(job.expires_at))}</span>` : 'Tidak ditentukan'],
        ['Status', isOpen(job) ? '<span class="text-[var(--ap-ok)]">Dibuka</span>' : '<span class="text-[var(--ap-err)]">Ditutup</span>'],
        ['Recruiter', esc(job.recruiter?.name || '-')],
    ];

    el('jd-panel-detail').innerHTML = `
        <div class="jd-detail">
            <div class="jd-col">
                <section class="jd-sec" aria-labelledby="jd-h-desc">
                    <h2 id="jd-h-desc"><span class="jd-ic">${icon('doc')}</span>Deskripsi Pekerjaan</h2>
                    ${descriptionHtml(job)}
                </section>
                <section class="jd-sec" aria-labelledby="jd-h-skill">
                    <h2 id="jd-h-skill"><span class="jd-ic">${icon('layers')}</span>Keahlian yang Dibutuhkan</h2>
                    ${groups.length ? groups.map((g) => `
                        <div class="jd-skill-group">
                            <p class="jd-skill-label">${g.label} <span>bobot ${g.weight}</span></p>
                            <div class="jd-skills">${g.items.map((r) => chip(r, g.key)).join('')}</div>
                        </div>`).join('') : '<p class="ap-fine m-0">Lowongan ini tidak mencantumkan syarat skill khusus.</p>'}
                    ${isApplicant && groups.length ? `<p class="ap-fine mt-3 mb-0 inline-flex items-center gap-1.5">${icon('check', 'w-3.5 h-3.5 text-[var(--ap-ok)]')}menandai skill yang sudah ada di profilmu.</p>` : ''}
                </section>
            </div>
            <section class="jd-info" aria-labelledby="jd-h-info">
                <h2 id="jd-h-info"><span class="jd-ic">${icon('briefcase')}</span>Informasi Pekerjaan</h2>
                <dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
            </section>
        </div>`;

    const steps = [
        ['Seleksi berkas', 'Skor kecocokan dihitung saat kamu melamar. Skor 80% ke atas langsung lolos tahap ini, skor di bawahnya ditinjau recruiter.'],
        ['Tes & tugas', 'Tes atau tugas dari recruiter untuk menguji skill yang dibutuhkan.'],
        ['Wawancara', 'Jadwal, jenis (online atau tatap muka), dan tautan dikirim lewat halaman Lamaran.'],
        ['Penawaran', 'Kandidat terpilih menerima penawaran kerja.'],
    ];
    el('jd-panel-process').innerHTML = `
        <section class="jd-sec" aria-labelledby="jd-h-proc">
            <h2 id="jd-h-proc"><span class="jd-ic">${icon('route')}</span>Tahapan Seleksi</h2>
            <p class="ap-fine mt-0 mb-4">Tahap hanya bergerak maju. Recruiter bisa menghentikan lamaran di tahap mana pun, dan kamu bisa memantau setiap perubahan di halaman Lamaran.</p>
            <ol class="jd-steps">${steps.map(([t, d], i) => `<li><span class="jd-step-n">${i + 1}</span><div><b>${t}</b><p>${d}</p></div></li>`).join('')}</ol>
        </section>`;
}

function setupTabs() {
    const tabs = [el('jd-tab-detail'), el('jd-tab-process')];
    const panels = [el('jd-panel-detail'), el('jd-panel-process')];
    const select = (i, focus) => {
        tabs.forEach((t, k) => {
            t.setAttribute('aria-selected', String(k === i));
            t.tabIndex = k === i ? 0 : -1;
            panels[k].hidden = k !== i;
        });
        if (focus) tabs[i].focus();
    };
    tabs.forEach((t, i) => t.addEventListener('click', () => select(i)));
    tabs[0].parentElement.addEventListener('keydown', (e) => {
        if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        const cur = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (cur + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        select(next, true);
    });
}

// ------------------------------------------------------------------ panel kecocokan dan aksi
function applyAction(job, opts = {}) {
    const cls = `ap-btn ap-btn-primary ap-btn-lg${opts.block === false ? '' : ' ap-btn-block jd-apply'}`;
    if (state.applied) {
        return `<a href="/my-dock?lamaran=${Number(state.applied.id)}" class="ap-btn ap-btn-secondary ap-btn-lg${opts.block === false ? '' : ' ap-btn-block'}">${icon('check')}Lihat status lamaran</a>`;
    }
    if (!isOpen(job)) return `<p class="ap-fine m-0">Lowongan ini sudah ditutup dan tidak menerima lamaran baru.</p>`;
    if (isRecruiter) return '<p class="ap-fine m-0">Kamu masuk sebagai recruiter. Hanya akun pelamar yang dapat melamar.</p>';
    if (loggedIn && !isApplicant) return '<p class="ap-fine m-0">Hanya akun pelamar yang dapat melamar.</p>';
    if (job.source_type === 'external' && job.application_url && /^https?:\/\//i.test(job.application_url)) {
        return `<a href="${esc(job.application_url)}" target="_blank" rel="noopener noreferrer" class="${cls}">${icon('ext')}Lamar di situs perusahaan</a>
            ${opts.note === false ? '' : `<p class="ap-fine mt-2">Kamu akan diarahkan ke situs rekrutmen ${esc(job.company)}. JobHarbour tidak memungut biaya apa pun.</p>`}`;
    }
    const href = loggedIn ? `/apply?job=${Number(job.id)}` : `/login?next=${encodeURIComponent('/jobs/' + job.id)}`;
    return `<a href="${href}" class="${cls}">${icon('send')}${loggedIn ? 'Lamar Sekarang' : 'Masuk untuk melamar'}</a>`;
}

const matchTitle = `<h2 class="jd-card-h"><span class="jd-ic">${icon('target')}</span>Analisis Kecocokan Profilmu</h2>`;

function ring(score) {
    const tone = score >= 80 ? 'is-hi' : score >= 50 ? 'is-mid' : 'is-low';
    return `<div class="jd-ring ${tone}" aria-hidden="true"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" class="t"/>${score > 0 ? `<circle cx="22" cy="22" r="19" class="v" pathLength="100" style="stroke-dasharray:${score} 100"/>` : ''}</svg><b>${score}%</b></div>`;
}

function renderMatch(job) {
    const box = el('detail-match');
    const reqs = job.requirements || [];

    if (!isApplicant) {
        box.innerHTML = `
            ${matchTitle}
            <div class="jd-gate">
                <b>${isRecruiter ? 'Skor hanya untuk akun pelamar' : 'Masuk untuk melihat skor kecocokanmu'}</b>
                <p>${isRecruiter ? 'Skor kecocokan dihitung dari skill di profil pelamar.' : `Skor dihitung dari skill di profilmu terhadap ${reqs.length} syarat lowongan ini.`}</p>
            </div>
            ${applyAction(job)}`;
        return;
    }

    const skills = user.skills || [];
    if (!skills.length) {
        box.innerHTML = `
            ${matchTitle}
            <div class="jd-gate"><b>Profilmu belum punya skill</b><p>Tambahkan skill agar skor kecocokan bisa dihitung.</p><a href="/profile#skill" class="ap-btn ap-btn-secondary ap-btn-sm">Isi skill di profil</a></div>
            ${applyAction(job)}`;
        return;
    }

    const result = state.match;
    const score = Math.round(result.score);
    const cat = scoreCategory(score);
    const owned = new Set(result.matched_skills.map(norm));
    const levels = LEVELS.map((lv) => {
        const items = reqs.filter((r) => levelOf(r) === lv.key);
        const got = items.filter((r) => owned.has(norm(util.skillName(r))));
        const max = items.reduce((s, r) => s + weightOf(r), 0);
        const have = got.reduce((s, r) => s + weightOf(r), 0);
        return { ...lv, total: items.length, got: got.length, pct: max ? Math.round((have / max) * 100) : 0 };
    }).filter((l) => l.total);

    // Skill yang belum dimiliki, diurutkan dari kenaikan skor terbesar (dihitung ulang dengan rumus yang sama)
    const recs = result.missing_skills
        .map((name) => ({ name, after: Math.round(matchmaking.calculate([...skills, name], reqs).score) }))
        .sort((a, b) => b.after - a.after)
        .slice(0, 3);

    const outcome = score >= 80
        ? 'Lolos seleksi berkas otomatis saat melamar.'
        : score >= 50
            ? 'Lamaranmu akan ditinjau recruiter di tahap seleksi berkas.'
            : 'Masih banyak syarat yang belum terpenuhi. Lamaran tetap bisa dikirim dan ditinjau recruiter.';

    box.innerHTML = `
        ${matchTitle}
        <div class="jd-score">
            ${ring(score)}
            <div><b>${esc(cat.label)}</b><p>${result.matched_skills.length} dari ${reqs.length} skill yang diminta ada di profilmu. ${outcome}</p></div>
        </div>
        <div class="jd-levels">
            ${levels.map((l) => `
                <div>
                    <div class="jd-level-row"><span>${l.label} <span class="ap-muted">(${l.got}/${l.total})</span></span><b class="ap-num">${l.pct}%</b></div>
                    <div class="jd-bar ${l.pct >= 80 ? 'is-hi' : l.pct >= 50 ? 'is-mid' : 'is-low'}" aria-hidden="true"><i style="width:${l.pct}%"></i></div>
                </div>`).join('')}
        </div>
        ${recs.length ? `
            <div class="jd-recs">
                <p>${icon('plus')}Yang bisa menaikkan skor</p>
                <ul>${recs.map((r) => `<li>Tambahkan <b>${esc(r.name)}</b>, skor menjadi <b class="ap-num">${r.after}%</b></li>`).join('')}</ul>
            </div>` : '<p class="jd-allset">Semua skill yang diminta sudah ada di profilmu.</p>'}
        <div class="grid gap-2">
            ${applyAction(job)}
            <a href="/profile#skill" class="ap-btn ap-btn-ghost ap-btn-block">${icon('edit')}Perbarui skill di profil</a>
        </div>
        <p class="ap-fine mt-3 mb-0">Dihitung dari ${skills.length} skill di profilmu.</p>`;
}

/** Bar lamar di bawah layar (ponsel/tablet), disembunyikan saat tombol lamar utama terlihat. */
function renderStickyApply(job) {
    const main = el('detail-match');
    el('detail-sticky')?.remove();
    if (!isOpen(job) && !state.applied) return;
    if (isRecruiter || (loggedIn && !isApplicant)) return;
    const bar = document.createElement('div');
    bar.id = 'detail-sticky';
    bar.className = 'lg:hidden fixed left-0 right-0 z-30 border-t border-[var(--ap-line)] bg-[var(--ap-bg)]/95 backdrop-blur-md px-4 py-2.5 flex items-center gap-3 transition-transform duration-200';
    bar.style.bottom = 'calc(var(--jh-bottom-nav, 61px) + env(safe-area-inset-bottom, 0px))';
    const score = state.match && (user.skills || []).length ? `${Math.round(state.match.score)}% cocok` : '';
    bar.innerHTML = `
        <div class="min-w-0 flex-1">
            <p class="m-0 text-[.875rem] font-bold truncate">${esc(job.title)}</p>
            <p class="m-0 ap-fine truncate">${esc([score, salaryRange(job) || job.company].filter(Boolean).join(' · '))}</p>
        </div>
        <div class="shrink-0">${applyAction(job, { block: false, note: false }).replace('ap-btn-lg', 'ap-btn')}</div>`;
    document.body.appendChild(bar);
    if ('IntersectionObserver' in window) {
        new IntersectionObserver(([entry]) => {
            bar.style.transform = entry.isIntersecting ? 'translateY(150%)' : 'none';
            bar.inert = entry.isIntersecting;
        }).observe(main);
    }
}

// ------------------------------------------------------------------ aksi
function bindHeader(job) {
    el('detail-save')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        if (!isApplicant) {
            location.href = '/login?next=' + encodeURIComponent(location.pathname);
            return;
        }
        const was = savedJobs.has(job.id);
        btn.disabled = true;
        try {
            await savedJobs.toggle(job.id);
            toast(was ? 'Dihapus dari lowongan tersimpan.' : 'Lowongan disimpan. Lihat di Lowongan, tab Tersimpan.', 'success', 2600);
        } catch (err) {
            toast(err.message || 'Gagal memperbarui simpanan. Coba lagi.', 'error');
        }
        renderHeader(job);
        bindHeader(job);
        const again = el('detail-save');
        again?.focus();
        if (again && savedJobs.has(job.id)) again.classList.add('is-pop');
    });

    el('detail-share')?.addEventListener('click', async () => {
        const data = { title: job.title, text: `${job.title} di ${job.company}`, url: location.href };
        try {
            if (navigator.share) await navigator.share(data);
            else {
                await navigator.clipboard.writeText(location.href);
                toast('Tautan lowongan disalin.', 'success', 2200);
            }
        } catch (e) {
            /* dibatalkan pengguna */
        }
    });
}

/** Laporan lowongan. Tamu diarahkan ke halaman masuk; error server tampil di dialog tanpa menutupnya. */
function initReport(job) {
    const trigger = el('detail-report');
    const dialog = el('report-dialog');
    const form = el('report-form');
    const done = el('report-done');
    const error = el('report-error');
    const submit = el('report-submit');
    if (!trigger || !dialog) return;

    if (loggedIn && (user.role === 'recruiter' || user.role === 'admin')) {
        el('detail-report-line').hidden = true;
        return;
    }

    const close = () => dialog.close();
    dialog.querySelectorAll('[data-report-close]').forEach((b) => b.addEventListener('click', close));
    dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });

    trigger.addEventListener('click', () => {
        if (!loggedIn) {
            location.href = '/login?next=' + encodeURIComponent(location.pathname);
            return;
        }
        form.reset();
        form.hidden = false;
        done.hidden = true;
        error.textContent = '';
        dialog.showModal();
        setTimeout(() => form.elements.description.focus(), 30);
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const description = form.elements.description.value.trim();
        if (description.length < 20) {
            error.textContent = 'Ceritakan minimal 20 karakter agar admin bisa memeriksanya.';
            form.elements.description.focus();
            return;
        }
        submit.disabled = true;
        submit.innerHTML = '<span class="ap-spin"></span>Mengirim';
        try {
            await reports.create({ target_type: 'job', target_id: job.id, category: form.elements.category.value, description });
            form.hidden = true;
            done.hidden = false;
            done.querySelector('[data-report-close]').focus();
        } catch (err) {
            error.textContent = err?.fullMessage?.() || err?.message || 'Laporan gagal dikirim. Coba lagi.';
        } finally {
            submit.disabled = false;
            submit.textContent = 'Kirim laporan';
        }
    });
}

// ------------------------------------------------------------------ mulai
document.addEventListener('DOMContentLoaded', async () => {
    const back = el('detail-back');
    try {
        if (document.referrer && new URL(document.referrer).pathname.startsWith('/catalog')) {
            back.addEventListener('click', (e) => { e.preventDefault(); history.back(); });
        }
    } catch (e) { /* referrer tidak valid */ }

    let job;
    try {
        job = (await jobs.show(jobId)).data;
    } catch (err) {
        el('detail-content').hidden = true;
        el('detail-error').hidden = false;
        root.setAttribute('aria-busy', 'false');
        if (err.status !== 404) {
            el('detail-error-title').textContent = 'Lowongan gagal dimuat';
            el('detail-error-text').textContent = 'Periksa koneksi, lalu muat ulang halaman.';
        }
        return;
    }
    state.job = job;
    document.title = `${job.title} - ${job.company} | JobHarbour`;

    if (isApplicant) {
        state.match = matchmaking.calculate(user.skills || [], job.requirements || []);
        const [apps] = await Promise.all([
            applications.list().catch(() => null),
            savedJobs.load().catch((e) => console.error(e)),
        ]);
        const list = Array.isArray(apps?.data) ? apps.data : [];
        // Daftar gagal dimuat: tombol lamar tetap tampil, backend menolak duplikat dengan 409
        state.applied = list.find((a) => Number(a.job_vacancy_id) === job.id && a.status !== 'canceled') || null;
    }

    renderHeader(job);
    bindHeader(job);
    renderBody(job);
    renderMatch(job);
    setupTabs();
    renderStickyApply(job);
    initReport(job);
    root.setAttribute('aria-busy', 'false');
});
