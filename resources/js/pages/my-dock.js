/**
 * Lamaran Saya (/my-dock) - Portal Pelamar.
 * Daftar lamaran dengan tata letak master-detail; detail berisi tab Perjalanan Rekrutmen, Informasi Lamaran, dan Pesan.
 * Semua status dan tanggal berasal dari backend (applications, pipeline_timeline, application_messages).
 * URL /my-dock?lamaran=ID&tab=pesan mewakili lamaran dan tab yang terbuka, termasuk tombol kembali browser.
 */
import JH, { applications, jobs, matchmaking, messages, util, toast, showError, confirm, downloadProtected } from '../api.js';
import { icon as baseIcon } from '../job-ui.js';
import {
    STAGES, category, currentStage, isCanceled, isRejected, isHired, isDone, isOffer, canCancel, updatedAt, rejection,
    latestSchedule, stageSteps, progress, jobInfo, requirementSkills, descriptionSections, sectionIconName, KIND_LABELS, dayKey,
    mergeMessages, companyInitials,
} from '../dock-ui.js';

const esc = util.escapeHtml;
const RECOMMEND_LIMIT = 3;
const RECOMMEND_MIN_SCORE = 50;
const CHAT_POLL_MS = 10000;
const LIST_POLL_MS = 60000;
const MAX_FILE = 5 * 1024 * 1024;
const FILE_EXT = ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png'];
const TAB_URL = { journey: 'perjalanan', info: 'informasi', messages: 'pesan' };
const URL_TAB = { perjalanan: 'journey', informasi: 'info', pesan: 'messages' };

/* Ikon tambahan halaman ini (garis 2px, gaya sama dengan job-ui) */
const DI = {
    back: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
    doc: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12Z"/>',
    send: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4 18-7Z"/>',
    clip: '<path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.6 8.5a2 2 0 0 1-2.8-2.8L15.5 7"/>',
    building: '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M8 7h4M8 11h4M8 15h4M3 21h18"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    award: '<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',
    send2: '<path d="M4 4h16v12H5.2L4 17.2z"/><path d="M8 9h8M8 12h5"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13M12 8S10.5 3 8 3.8C6 4.5 7 8 12 8Zm0 0s1.5-5 4-4.2C18 4.5 17 8 12 8Z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
};

const di = (name, cls = 'w-4 h-4') => (DI[name]
    ? `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DI[name]}</svg>`
    : baseIcon(name, cls));

const STAGE_TEXT = {
    screening: { done: 'Berkas memenuhi kriteria awal.', current: 'Berkasmu sedang ditinjau recruiter.' },
    assessment: { done: 'Tes atau tugas dinyatakan lolos.', current: 'Menunggu atau sedang mengerjakan tes dan tugas.' },
    interview: { done: 'Tahap wawancara selesai.', current: 'Tahap wawancara sedang berjalan.' },
    offering: { done: 'Kamu diterima untuk posisi ini.', current: 'Recruiter sedang menyiapkan penawaran kerja.' },
};
const LEVEL = { required: 'Wajib', important: 'Penting', preferred: 'Nilai tambah', nice: 'Nilai tambah', nice_to_have: 'Nilai tambah', optional: 'Opsional' };

document.addEventListener('DOMContentLoaded', async () => {
    const user = JH.requireAuth('applicant');
    if (!user) return;
    if (user.role === 'admin') { window.location.replace(JH.homeFor(user)); return; }

    const el = (id) => document.getElementById(id);
    const shell = el('dock-shell');
    const listEl = el('dock-list');
    const detailCol = el('dock-detail-col');
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isWide = () => window.matchMedia('(min-width: 1024px)').matches;

    const state = {
        apps: [],
        loaded: false,
        cat: 'all',
        q: '',
        sort: 'updated',
        openId: null,
        coMore: false, // deskripsi perusahaan di tab Informasi sedang dibuka penuh
        tab: 'journey',
        pushed: false,
        details: new Map(),
        detailError: null,
        recommendations: null,
        busyCancel: false,
        chat: null,
    };

    const appById = (id) => state.apps.find((a) => a.id === Number(id));
    const fullApp = (id) => state.details.get(Number(id)) || appById(id);
    const unreadOf = (a) => Number(a?.unread_messages) || 0;

    /* ================================================================ turunan tampilan */
    function badge(a) {
        if (isCanceled(a)) return '<span class="ap-badge ap-badge-mute">Dibatalkan</span>';
        if (isRejected(a)) return '<span class="ap-badge ap-badge-err">Tidak dilanjutkan</span>';
        if (isHired(a)) return '<span class="ap-badge ap-badge-ok">Diterima</span>';
        if (isOffer(a)) return '<span class="ap-badge ap-badge-warn">Penawaran</span>';
        if (currentStage(a) === 'interview' && latestSchedule(a)) return '<span class="ap-badge ap-badge-warn">Wawancara terjadwal</span>';
        return `<span class="ap-badge ap-badge-info">${esc(util.stageLabel(currentStage(a)))}</span>`;
    }

    // Kalimat langkah berikutnya hanya dari status yang benar-benar ada di backend
    function nextStep(a) {
        if (isCanceled(a)) return { icon: 'info', text: 'Kamu membatalkan lamaran ini.' };
        if (isRejected(a)) return { icon: 'x', text: `Tidak dilanjutkan di tahap ${util.stageLabel(rejection(a).stoppedAt)}.`, tone: 'err' };
        if (isHired(a)) return { icon: 'check', text: 'Selamat, kamu diterima. Recruiter akan menghubungimu untuk langkah selanjutnya.', tone: 'ok' };
        const stage = currentStage(a);
        const steps = stageSteps(a);
        if (stage === 'screening' || stage === 'submitted') {
            return steps[0].state === 'done'
                ? { icon: 'arrow', text: 'Berkasmu memenuhi kriteria awal. Menunggu recruiter melanjutkan ke tahap berikutnya.' }
                : { icon: 'arrow', text: 'Berkasmu sedang ditinjau recruiter.' };
        }
        if (stage === 'assessment') return { icon: 'arrow', text: 'Menunggu informasi tes atau tugas dari recruiter.' };
        if (stage === 'interview') {
            const sch = latestSchedule(a);
            return sch?.datetime
                ? { icon: 'video', text: `Wawancara ${sch.type === 'offline' ? 'tatap muka' : 'online'} ${util.formatDate(sch.datetime, true)}.` }
                : { icon: 'arrow', text: 'Menunggu jadwal wawancara dari recruiter.' };
        }
        if (stage === 'offering') return { icon: 'arrow', text: 'Recruiter sedang menyiapkan penawaran kerja. Kami akan memberitahumu bila ada pembaruan.' };
        return { icon: 'arrow', text: 'Menunggu pembaruan dari recruiter.' };
    }

    function progressLabel(a) {
        const p = progress(a);
        if (p.kind === 'hired') return 'Semua tahap selesai';
        if (p.kind === 'rejected') return `Berhenti di tahap ${p.index} dari ${p.total} · <b>${esc(util.stageLabel(p.stage))}</b>`;
        if (p.kind === 'canceled') return `Dibatalkan di tahap ${p.index} dari ${p.total}`;
        return `Tahap ${p.index} dari ${p.total} · <b>${esc(util.stageLabel(p.stage))}</b>`;
    }

    function miniSteps(a) {
        const steps = stageSteps(a);
        return `<div class="dk-steps" aria-hidden="true">${steps.map((s, i) => `${i ? `<b class="${steps[i - 1].state === 'done' && s.state !== 'todo' && s.state !== 'skipped' ? 'is-done' : ''}"></b>` : ''}<i class="is-${s.state}"></i>`).join('')}</div>`;
    }

    function logo(name, url, cls = '') {
        return url
            ? `<span class="dk-logo ${cls}"><img src="${esc(url)}" alt="" loading="lazy"></span>`
            : `<span class="dk-logo ${cls}" aria-hidden="true">${esc(companyInitials(name))}</span>`;
    }

    /* ================================================================ daftar */
    function filtered() {
        const q = state.q.toLowerCase();
        let L = state.apps.filter((a) => state.cat === 'all' || category(a) === state.cat);
        if (q) {
            L = L.filter((a) => {
                const j = a.job_vacancy || {};
                return [j.title, j.company, j.location, util.stageLabel(currentStage(a))].join(' ').toLowerCase().includes(q);
            });
        }
        const by = {
            updated: (x, y) => new Date(updatedAt(y)) - new Date(updatedAt(x)),
            newest: (x, y) => new Date(y.created_at) - new Date(x.created_at),
            oldest: (x, y) => new Date(x.created_at) - new Date(y.created_at),
            unread: (x, y) => unreadOf(y) - unreadOf(x) || new Date(updatedAt(y)) - new Date(updatedAt(x)),
        }[state.sort];
        return [...L].sort(by);
    }

    function renderStats() {
        const counts = { all: state.apps.length, run: 0, offer: 0, rejected: 0, done: 0 };
        state.apps.forEach((a) => { counts[category(a)] += 1; });
        document.querySelectorAll('#dock-stats [data-cat]').forEach((b) => {
            b.setAttribute('aria-pressed', String(b.dataset.cat === state.cat));
            const n = b.querySelector('[data-count]');
            if (n) n.textContent = counts[b.dataset.cat];
        });
        const pick = el('dock-cat');
        if (pick) {
            [...pick.options].forEach((o) => { o.textContent = `${o.textContent.replace(/ \(\d+\)$/, '')} (${counts[o.value] ?? 0})`; });
            pick.value = state.cat;
        }
    }

    function cardHtml(a) {
        const j = a.job_vacancy || {};
        const n = nextStep(a);
        const unread = unreadOf(a);
        const selected = a.id === state.openId;
        return `
            <article class="dk-card" data-open="${a.id}" role="button" tabindex="0" aria-current="${selected}" aria-label="${esc(`${j.title || 'Lamaran'}, ${j.company || ''}`)}${unread ? `, ${unread} pesan belum dibaca` : ''}">
                ${logo(j.company)}
                <div class="dk-card-main">
                    <h3 class="dk-card-title">${esc(j.title || 'Posisi')}</h3>
                    <div class="dk-card-co">${esc(j.company || '')}</div>
                    <div class="dk-card-meta">
                        ${j.location ? `<span>${di('pin')}${esc(j.location)}</span>` : ''}
                        <span>${di('calendar')}Dilamar ${esc(util.formatDate(a.created_at))}</span>
                    </div>
                </div>
                <div class="dk-card-side">${badge(a)}${unread ? `<span class="dk-unread">${di('chat')}${unread} baru</span>` : ''}</div>
                <div class="dk-card-foot">
                    ${isCanceled(a) ? '' : miniSteps(a)}
                    <div class="dk-step-label">${progressLabel(a)} · Diperbarui ${esc(util.formatDate(updatedAt(a)))}</div>
                    <div class="dk-card-next ${n.tone ? `is-${n.tone}` : ''}">${di(n.icon)}<span>${esc(n.text)}</span></div>
                </div>
            </article>`;
    }

    function renderList() {
        renderStats();
        listEl.setAttribute('aria-busy', 'false');
        const L = filtered();
        el('dock-count-line').textContent = state.q ? `${L.length} lamaran cocok dengan "${state.q}"` : '';

        if (!state.apps.length) {
            listEl.innerHTML = `<div class="ap-empty"><b>Belum ada lamaran</b><span>Lamaran yang kamu kirim akan muncul di sini beserta tahap seleksinya.</span><a href="/catalog" class="ap-btn ap-btn-primary">Cari lowongan</a></div>`;
            return;
        }
        if (!L.length) {
            const label = { run: 'berjalan', offer: 'dalam tahap penawaran', rejected: 'tidak dilanjutkan', done: 'selesai' }[state.cat];
            listEl.innerHTML = state.q
                ? `<div class="ap-empty"><b>Tidak ada lamaran yang cocok</b><span>Coba kata kunci lain.</span><button type="button" class="ap-btn ap-btn-secondary" data-act="clear">Hapus pencarian</button></div>`
                : `<div class="ap-empty"><b>Tidak ada lamaran yang ${label}</b><span>Pilih kelompok lain di atas untuk melihat lamaranmu.</span><button type="button" class="ap-btn ap-btn-secondary" data-act="all">Tampilkan semua</button></div>`;
            return;
        }
        listEl.innerHTML = L.map(cardHtml).join('');
    }

    function renderAgenda() {
        const box = el('dock-agenda');
        const now = Date.now();
        const upcoming = state.apps
            .filter((a) => !isDone(a) && currentStage(a) === 'interview')
            .map((a) => ({ a, s: latestSchedule(a) }))
            .filter((x) => x.s?.datetime && new Date(x.s.datetime).getTime() >= now)
            .sort((x, y) => new Date(x.s.datetime) - new Date(y.s.datetime))[0];
        if (!upcoming) { box.classList.add('hidden'); return; }
        const j = upcoming.a.job_vacancy || {};
        box.innerHTML = `${di('calendar', 'w-[1.125rem] h-[1.125rem]')}<span>Wawancara berikutnya: <b>${esc(j.title || '')}</b>, ${esc(util.formatDate(upcoming.s.datetime, true))}.</span><button type="button" data-open="${upcoming.a.id}">Lihat</button>`;
        box.classList.remove('hidden');
    }

    /* ================================================================ detail: kerangka */
    function renderDetail() {
        const a = fullApp(state.openId);
        if (!a) { detailCol.innerHTML = ''; return; }
        const job = jobInfo(a);
        const co = a.company_profile || null;
        const unread = unreadOf(appById(a.id));
        const tabs = [
            ['journey', 'layers', 'Perjalanan Rekrutmen'],
            ['info', 'doc', 'Informasi Lamaran'],
            ['messages', 'chat', 'Pesan'],
        ];
        detailCol.innerHTML = `
            <article class="dk-detail" aria-labelledby="dock-dtitle">
                <div class="dk-bar">
                    <button type="button" class="dk-back" data-act="close">${di('back')}<span>Kembali ke daftar lamaran</span></button>
                    <div class="dk-bar-actions">
                        ${canCancel(a) ? `<button type="button" class="ap-btn ap-btn-danger ap-btn-sm" data-act="cancel" ${state.busyCancel ? 'disabled' : ''}>${state.busyCancel ? '<span class="ap-spin"></span>Membatalkan' : `${di('trash')}Batalkan lamaran`}</button>` : ''}
                        ${job.id ? `<button type="button" class="ap-btn ap-btn-secondary ap-btn-sm" data-act="share" data-job="${Number(job.id)}" data-title="${esc(job.title)}" aria-label="Bagikan lowongan">${di('share')}<span>Bagikan</span></button>` : ''}
                        ${job.id ? `<a href="/jobs/${Number(job.id)}" class="ap-btn ap-btn-secondary ap-btn-sm" aria-label="Lihat lowongan">${di('ext')}<span>Lihat lowongan</span></a>` : ''}
                    </div>
                </div>
                <header class="dk-hero">
                    <picture aria-hidden="true">
                        <source type="image/webp" srcset="/images/profile-banner-sm.webp 800w, /images/profile-banner.webp 1600w" sizes="(min-width: 1024px) 900px, 100vw">
                        <img src="/images/profile-banner.jpg" alt="" decoding="async">
                    </picture>
                    ${logo(co?.name || job.company, co?.logo_url, 'is-lg')}
                    <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-2.5">
                            <h2 id="dock-dtitle" tabindex="-1">${esc(job.title || 'Lamaran')}</h2>${badge(a)}
                        </div>
                        <div class="dk-hero-co">${esc(job.company)}${co?.is_verified ? `<span class="ap-badge ap-badge-ok">${di('check', 'w-3 h-3')}Terverifikasi</span>` : ''}</div>
                        <div class="dk-hero-meta">
                            ${job.location ? `<span>${di('pin')}${esc(job.location)}</span>` : ''}
                            <span>${di('calendar')}Dilamar ${esc(util.formatDate(a.created_at))}</span>
                            ${job.employment_type ? `<span>${di('briefcase')}${esc(util.EMPLOYMENT_LABELS?.[job.employment_type] || job.employment_type)}</span>` : ''}
                        </div>
                    </div>
                </header>
                <div class="dk-tabs" role="tablist" aria-label="Bagian detail lamaran">
                    ${tabs.map(([k, ic, label]) => `<button type="button" role="tab" class="dk-tab" id="dk-tab-${k}" data-tab="${k}" aria-selected="${state.tab === k}" aria-controls="dk-panel" tabindex="${state.tab === k ? 0 : -1}">${di(ic, 'w-[1.125rem] h-[1.125rem]')}${label}${k === 'messages' && unread ? `<span class="dk-tab-dot" aria-label="${unread} pesan belum dibaca">${unread}</span>` : ''}</button>`).join('')}
                    <span class="dk-tab-ind" id="dk-tab-ind" aria-hidden="true"></span>
                </div>
                <div class="dk-panel" id="dk-panel" role="tabpanel" aria-labelledby="dk-tab-${state.tab}" tabindex="-1">${panelHtml(a)}</div>
            </article>`;
        moveTabIndicator(false);
        if (state.tab === 'messages') mountChat(a);
    }

    function panelHtml(a) {
        if (state.tab === 'info') return infoPanel(a);
        if (state.tab === 'messages') return messagesPanel(a);
        return journeyPanel(a);
    }

    function moveTabIndicator(animate = true) {
        const ind = el('dk-tab-ind');
        const sel = detailCol.querySelector('.dk-tab[aria-selected="true"]');
        if (!ind || !sel) return;
        if (!animate || reduced) ind.style.transition = 'none';
        ind.style.width = `${sel.offsetWidth}px`;
        ind.style.transform = `translateX(${sel.offsetLeft}px)`;
        if (!animate || reduced) requestAnimationFrame(() => { ind.style.transition = ''; });
        // Di layar sempit deretan tab bisa digeser; pastikan tab aktif terlihat tanpa menggulir halaman
        const bar = sel.parentElement;
        if (bar.scrollWidth > bar.clientWidth) {
            bar.scrollTo({ left: Math.max(0, sel.offsetLeft - (bar.clientWidth - sel.offsetWidth) / 2), behavior: animate && !reduced ? 'smooth' : 'auto' });
        }
    }

    /* ================================================================ tab Perjalanan */
    function journeyPanel(a) {
        const steps = stageSteps(a);
        const p = progress(a);
        const n = nextStep(a);
        const rej = isRejected(a) ? rejection(a) : null;
        const canceledEntry = isCanceled(a) ? (a.pipeline_timeline?.stages || []).find((s) => s.stage === 'canceled') : null;

        const items = [`
            <li class="is-done"><span class="dk-tl-m">${di('check')}</span><div class="dk-tl-card">
                <div class="dk-tl-top"><b>Lamaran dikirim</b><time datetime="${esc(a.created_at)}">${esc(util.formatDate(a.created_at))}</time></div>
                <p>Lamaran diterima sistem dan diteruskan ke recruiter.</p></div></li>`];

        steps.forEach(({ key, state: st, entry }) => {
            const mark = st === 'done' ? di('check') : st === 'rejected' ? di('x') : st === 'current' ? di('arrow') : '';
            let when = '';
            let text = '';
            if (st === 'done') { when = util.formatDate(entry?.completed_at || entry?.entered_at); text = STAGE_TEXT[key].done; }
            else if (st === 'current') { when = entry?.entered_at ? `Sejak ${util.formatDate(entry.entered_at)}` : ''; text = STAGE_TEXT[key].current; }
            else if (st === 'rejected') { when = util.formatDate(entry?.completed_at || rej?.at); text = 'Lamaran tidak dilanjutkan di tahap ini.'; }
            else if (st === 'skipped') { text = 'Tidak dijalani.'; }
            else { text = 'Belum dimulai.'; }

            // Catatan tahap ditulis recruiter dan memang ditampilkan ke pelamar (label di Portal Recruiter menyebutkannya)
            const note = st === 'rejected' ? rej?.notes : String(entry?.notes || '').trim();
            const isMachine = /^Hasil Mesin Pemadanan/i.test(note || '');
            const sch = entry?.interview_schedule;
            const schHtml = sch && !rej && !isCanceled(a) ? `
                <div class="ap-box mt-2"><h5>Jadwal wawancara</h5>
                    <dl class="ap-kv">
                        ${sch.datetime ? `<dt>Waktu</dt><dd>${esc(util.formatDate(sch.datetime, true))}</dd>` : ''}
                        <dt>Tipe</dt><dd>${sch.type === 'offline' ? 'Tatap muka' : 'Online'}</dd>
                        ${sch.interviewer ? `<dt>Pewawancara</dt><dd>${esc(sch.interviewer)}</dd>` : ''}
                        ${sch.meeting_url && sch.type !== 'offline' ? `<dt>Tautan</dt><dd>${esc(sch.meeting_url)}</dd>` : ''}
                    </dl>
                    ${sch.meeting_url && /^https?:\/\//i.test(sch.meeting_url) ? `<a class="ap-btn ap-btn-primary ap-btn-sm mt-3" href="${esc(sch.meeting_url)}" target="_blank" rel="noopener noreferrer">${di('video')}Buka tautan pertemuan</a>` : ''}
                </div>` : '';
            items.push(`
                <li class="is-${st}"${st === 'current' ? ' aria-current="step"' : ''}><span class="dk-tl-m">${mark}</span><div class="dk-tl-card">
                    <div class="dk-tl-top"><b>${esc(util.stageLabel(key))}</b>${when ? `<time>${esc(when)}</time>` : ''}</div>
                    <p>${esc(text)}</p>
                    ${note && !isMachine ? `<div class="dk-quote"><b class="block text-[.75rem] text-[var(--ap-ink-2)] mb-0.5">${st === 'rejected' ? 'Alasan dari recruiter' : 'Catatan recruiter'}</b>${esc(note)}</div>` : ''}
                    ${schHtml}
                </div></li>`);
        });

        if (canceledEntry) {
            items.push(`<li class="is-skipped"><span class="dk-tl-m">${di('x')}</span><div class="dk-tl-card">
                <div class="dk-tl-top"><b>Dibatalkan</b><time>${esc(util.formatDate(canceledEntry.entered_at))}</time></div>
                <p>Kamu membatalkan lamaran ini.</p></div></li>`);
        }

        const flow = steps.map(({ key, state: st }) => `<div class="is-${st}"><span>${st === 'done' ? di('check') : st === 'rejected' ? di('x') : ''}</span>${esc(util.stageLabel(key))}</div>`).join('');
        const job = jobInfo(a);

        return `
            <div class="dk-cols">
                <div class="dk-stack">
                    <section class="dk-box" aria-labelledby="dk-h-tl">
                        <h3 class="dk-box-h" id="dk-h-tl"><span>${di('layers')}Tahapan Rekrutmen</span><small>${isCanceled(a) ? 'Dibatalkan' : isHired(a) ? 'Selesai' : `Tahap ${p.index} dari ${p.total}`}</small></h3>
                        <ol class="dk-tl">${items.join('')}</ol>
                    </section>
                    <div class="dk-note">${di(n.icon === 'video' ? 'video' : 'calendar')}<div><b class="block mb-0.5">Langkah selanjutnya</b>${esc(n.text)}</div></div>
                    ${rej ? adviceHtml(a) : ''}
                </div>
                <aside class="dk-stack">
                    <section class="dk-box" aria-labelledby="dk-h-flow">
                        <h3 class="dk-box-h" id="dk-h-flow"><span>Progres Rekrutmen</span></h3>
                        <div class="dk-flow">${flow}</div>
                        <p class="ap-fine mt-3 mb-0">Tahapan seleksi JobHarbour sama untuk semua lowongan. Progres ini bukan peluang diterima.</p>
                    </section>
                    ${jobBox(a)}
                    <section class="dk-box" aria-labelledby="dk-h-sum">
                        <h3 class="dk-box-h" id="dk-h-sum"><span>Ringkasan lamaran</span></h3>
                        <dl class="dk-kv">
                            <dt>${di('briefcase')}Posisi</dt><dd>${esc(job.title)}</dd>
                            <dt>${di('calendar')}Dilamar</dt><dd>${esc(util.formatDate(a.created_at))}</dd>
                            <dt>${di('clock')}Diperbarui</dt><dd>${esc(util.formatDate(updatedAt(a)))}</dd>
                            <dt>${di('sparkle')}Skor saat melamar</dt><dd class="ap-num">${Math.round(Number(a.match_score) || 0)}%</dd>
                            <dt>${di('file')}CV</dt><dd>${a.cv_file_path ? `<button type="button" class="ap-link bg-transparent border-0 p-0 cursor-pointer font-semibold" data-act="cv">Lihat CV</button>` : '<span class="ap-muted">Tidak melampirkan CV</span>'}</dd>
                        </dl>
                        ${a.cover_letter ? `<details class="mt-3 text-[.875rem]"><summary class="cursor-pointer font-semibold">Catatan lamaran</summary><p class="mt-2 mb-0 whitespace-pre-line text-[var(--ap-ink-2)]">${esc(a.cover_letter)}</p></details>` : ''}
                    </section>
                </aside>
            </div>`;
    }

    /** Informasi pekerjaan dan kontak perusahaan di samping linimasa. Hanya data yang dikirim API. */
    function jobBox(a) {
        const job = jobInfo(a);
        const co = a.company_profile || null;
        const website = co?.website && /^https?:\/\//i.test(co.website) ? co.website : null;
        const host = website ? website.replace(/^https?:\/\//i, '').replace(/\/$/, '') : '';
        const type = job.employment_type ? (util.EMPLOYMENT_LABELS?.[job.employment_type] || job.employment_type) : '';
        const rows = [
            ['building', job.company ? (website ? `<a class="ap-link" href="${esc(website)}" target="_blank" rel="noopener noreferrer">${esc(job.company)}${di('ext', 'w-3.5 h-3.5 inline ml-1 -mt-0.5')}</a>` : esc(job.company)) : ''],
            ['briefcase', esc(job.title)],
            ['pin', esc(job.location)],
            ['clock', esc(type)],
            ['calendar', job.posted_at ? `Diposting ${esc(util.formatDate(job.posted_at))}` : ''],
        ].filter(([, v]) => v);
        return `
            <section class="dk-box" aria-labelledby="dk-h-job">
                <h3 class="dk-box-h" id="dk-h-job"><span>Informasi Pekerjaan</span></h3>
                <ul class="dk-facts-list">${rows.map(([ic, v]) => `<li>${di(ic)}<span>${v}</span></li>`).join('')}</ul>
            </section>
            ${website ? `
            <section class="dk-box" aria-labelledby="dk-h-contact">
                <h3 class="dk-box-h" id="dk-h-contact"><span>Kontak Perusahaan</span></h3>
                <ul class="dk-facts-list"><li>${di('globe')}<a class="ap-link" href="${esc(website)}" target="_blank" rel="noopener noreferrer">${esc(host)}</a></li></ul>
                <p class="ap-fine mt-2 mb-0">Untuk pertanyaan seputar lamaran ini, gunakan tab Pesan.</p>
            </section>` : ''}`;
    }

    async function shareJob(btn) {
        const url = `${location.origin}/jobs/${Number(btn.dataset.job)}`;
        const title = btn.dataset.title || 'Lowongan JobHarbour';
        try {
            if (navigator.share) { await navigator.share({ title, url }); return; }
            await navigator.clipboard.writeText(url);
            toast('Tautan lowongan disalin.', 'success');
        } catch (err) {
            if (err?.name !== 'AbortError') toast('Tautan gagal dibagikan. Salin dari tombol Lihat lowongan.', 'error');
        }
    }

    function adviceHtml(a) {
        const missing = (Array.isArray(a.missing_skills) ? a.missing_skills : []).filter(Boolean);
        const hasSkills = (user.skills || []).length > 0;
        let recs;
        if (state.recommendations === null) recs = '<p class="ap-fine">Mencari lowongan yang cocok...</p>';
        else if (!hasSkills) recs = '<p class="ap-fine">Lengkapi skill di <a class="ap-link" href="/profile#skill">profil</a> agar kami bisa merekomendasikan lowongan.</p>';
        else if (!state.recommendations.length) recs = '<p class="ap-fine">Belum ada lowongan terbuka lain dengan skor minimal 50%. <a class="ap-link" href="/catalog">Lihat semua lowongan</a></p>';
        else recs = state.recommendations.map(({ job, score }) => `<a href="/jobs/${Number(job.id)}" class="flex justify-between gap-3 py-2 border-t border-[var(--ap-line)] text-[.875rem] no-underline text-[var(--ap-ink)] hover:text-[var(--ap-sea)]"><span class="min-w-0 truncate">${esc(job.title)} <span class="ap-meta">· ${esc(job.company || '')}</span></span><b class="ap-num text-[var(--ap-sea)]">${score}%</b></a>`).join('');
        return `
            <section class="dk-box">
                <h3 class="dk-box-h"><span>${di('flag')}Langkah berikutnya untukmu</span></h3>
                ${missing.length
                    ? `<p class="m-0 mb-2 text-[.875rem]">Skill yang diminta posisi ini dan belum ada di profilmu saat melamar:</p><div class="ap-tags mb-3">${missing.map((s) => `<span class="ap-tag">${esc(s)}</span>`).join('')}</div>`
                    : '<p class="m-0 mb-2 text-[.875rem]">Skill di profilmu sudah memenuhi syarat lowongan ini. Keputusan diambil dari tahap seleksi lain.</p>'}
                <a href="/profile#skill" class="ap-btn ap-btn-secondary ap-btn-sm">${di('edit')}Perbarui skill di profil</a>
                <p class="ap-fine mt-3 mb-1">Lowongan lain yang cocok dengan skillmu sekarang:</p>
                ${recs}
            </section>`;
    }

    /* ================================================================ tab Informasi */
    function infoPanel(a) {
        if (!state.details.has(a.id)) {
            return state.detailError
                ? `<div class="ap-alert" role="alert">${di('alert', 'w-4 h-4 mt-0.5')}<span>Informasi lowongan gagal dimuat. ${esc(state.detailError)}</span><button type="button" data-act="retry-detail">Coba lagi</button></div>`
                : `<div class="grid gap-3" aria-busy="true"><div class="ap-skel h-5 w-1/3"></div><div class="ap-skel h-3 w-full"></div><div class="ap-skel h-3 w-5/6"></div><div class="ap-skel h-3 w-2/3"></div></div>`;
        }
        const job = jobInfo(a);
        const co = a.company_profile;
        const matched = new Set((a.matched_skills || []).map((s) => String(s?.skill || s?.name || s).toLowerCase()));
        const skills = requirementSkills(job.requirements);
        const salary = job.salary_min || job.salary_max ? util.formatSalaryRange(job.salary_min, job.salary_max) : 'Tidak dicantumkan';
        const website = co?.website && /^https?:\/\//i.test(co.website) ? co.website : null;

        // Tiap judul memulai bagian baru (Tanggung Jawab, Kualifikasi, ...) yang dipisah garis tipis
        const groups = descriptionSections(job.description);
        const prose = groups.length
            ? groups.map((g) => {
                const ic = g.title ? sectionIconName(g.title) : null;
                return `<div class="dk-sec">${g.title ? `<h4>${ic ? di(ic) : ''}<span>${esc(g.title)}</span></h4>` : ''}${g.items.map((b) => (b.type === 'ul'
                    ? `<ul>${b.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`
                    : `<p>${esc(b.text)}</p>`)).join('')}</div>`;
            }).join('')
            : '<p class="ap-muted">Recruiter tidak menuliskan deskripsi untuk lowongan ini.</p>';

        return `
            <div class="dk-cols">
                <div class="dk-stack">
                    <div class="dk-note">${di('info')}<span>${job.historical
                        ? `Isi lowongan seperti saat kamu melamar (${esc(util.formatDate(job.captured_at || a.created_at))}). Perubahan lowongan setelah itu tidak memengaruhi lamaranmu.`
                        : 'Lamaran ini dikirim sebelum JobHarbour menyimpan salinan lowongan, jadi yang tampil adalah isi lowongan saat ini.'}</span></div>
                    <section class="dk-box" aria-labelledby="dk-h-desc">
                        <h3 class="dk-box-h" id="dk-h-desc"><span>${di('doc')}Deskripsi Pekerjaan</span></h3>
                        <div class="dk-prose">${prose}</div>
                    </section>
                    <section class="dk-box" aria-labelledby="dk-h-skill">
                        <h3 class="dk-box-h" id="dk-h-skill"><span>${di('layers')}Skill yang Dibutuhkan</span></h3>
                        ${skills.length
                            ? `<div class="dk-chips">${skills.map((s) => `<span class="dk-chip">${matched.has(s.name.toLowerCase()) ? di('check') : ''}${esc(s.name)}${LEVEL[s.level] ? `<small>${LEVEL[s.level]}</small>` : ''}</span>`).join('')}</div>
                               ${matched.size ? `<p class="ap-fine mt-3 mb-0">${di('check', 'w-3.5 h-3.5 inline text-[var(--ap-ok)]')} menandai skill yang cocok dengan profilmu saat melamar.</p>` : ''}`
                            : '<p class="ap-muted m-0">Lowongan ini tidak mencantumkan syarat skill.</p>'}
                    </section>
                </div>
                <aside class="dk-stack">
                    <section class="dk-box" aria-labelledby="dk-h-co">
                        <h3 class="dk-box-h" id="dk-h-co"><span>${di('building')}Tentang Perusahaan</span></h3>
                        ${co ? `
                            <div class="dk-co">${logo(co.name, co.logo_url)}<div class="min-w-0"><b>${esc(co.name)}</b>${co.is_verified ? `<span class="ap-badge ap-badge-ok">Terverifikasi</span>` : ''}</div></div>
                            ${co.description
                                ? `<p class="dk-co-desc${state.coMore ? ' is-open' : ''}" id="dk-co-desc">${esc(co.description)}</p>
                                   ${co.description.length > 160 ? `<button type="button" class="dk-more" data-act="co-more" aria-expanded="${state.coMore ? 'true' : 'false'}" aria-controls="dk-co-desc">${state.coMore ? 'Tampilkan lebih sedikit' : 'Selengkapnya'}</button>` : ''}`
                                : '<p class="dk-co-desc">Perusahaan belum menulis deskripsi.</p>'}
                            ${co.industry || co.size || co.founded_year || co.city ? `<div class="dk-facts">
                                ${co.industry ? `<div>Industri<b>${esc(co.industry)}</b></div>` : ''}
                                ${co.size ? `<div>Ukuran<b>${esc(co.size)} karyawan</b></div>` : ''}
                                ${co.founded_year ? `<div>Berdiri<b>${Number(co.founded_year)}</b></div>` : ''}
                                ${co.city ? `<div>Kota<b>${esc(co.city)}</b></div>` : ''}
                            </div>` : ''}
                            ${website ? `<a class="ap-link inline-flex items-center gap-1.5 mt-3 text-[.875rem]" href="${esc(website)}" target="_blank" rel="noopener noreferrer">${di('globe')}${esc(website.replace(/^https?:\/\//i, '').replace(/\/$/, ''))}</a>` : ''}`
                        : `<div class="dk-co">${logo(job.company)}<div class="min-w-0"><b>${esc(job.company || 'Perusahaan')}</b><p>Profil perusahaan belum tersedia. Lowongan ini tidak dikelola akun recruiter di JobHarbour.</p></div></div>`}
                    </section>
                    <section class="dk-box" aria-labelledby="dk-h-job">
                        <h3 class="dk-box-h" id="dk-h-job"><span>${di('info')}Informasi Lowongan</span></h3>
                        <dl class="dk-kv">
                            <dt>${di('briefcase')}Tipe</dt><dd>${esc(util.EMPLOYMENT_LABELS?.[job.employment_type] || job.employment_type || '-')}</dd>
                            <dt>${di('pin')}Lokasi</dt><dd>${esc(job.location || '-')}</dd>
                            <dt>${di('wallet')}Gaji</dt><dd>${esc(salary)}</dd>
                            <dt>${di('calendar')}Diposting</dt><dd>${job.posted_at ? esc(util.formatDate(job.posted_at)) : '-'}</dd>
                            <dt>${di('clock')}Batas lamaran</dt><dd>${job.expires_at ? esc(util.formatDate(job.expires_at)) : 'Tidak dicantumkan'}</dd>
                        </dl>
                        ${job.id ? `<a href="/jobs/${Number(job.id)}" class="ap-btn ap-btn-secondary w-full mt-4">${di('ext')}Lihat lowongan</a>` : ''}
                    </section>
                </aside>
            </div>`;
    }

    /* ================================================================ tab Pesan */
    function messagesPanel(a) {
        const job = jobInfo(a);
        const co = a.company_profile;
        const teamName = `Tim Rekrutmen ${co?.name || job.company || ''}`.trim();
        return `
            <div class="dk-cols">
                <section class="dk-chat" aria-label="Percakapan dengan ${esc(teamName)}">
                    <div class="dk-chat-head">${logo(co?.name || job.company, co?.logo_url)}<div class="min-w-0"><b>${esc(teamName)}</b><small>Percakapan untuk lamaran ${esc(job.title)}</small></div></div>
                    <div class="dk-thread" id="dk-thread" role="log" aria-live="polite" aria-busy="true" tabindex="0">
                        <div class="grid gap-3 w-full" aria-hidden="true"><div class="ap-skel h-12 w-2/3"></div><div class="ap-skel h-10 w-1/2 justify-self-end"></div><div class="ap-skel h-14 w-3/5"></div></div>
                    </div>
                    <div id="dk-compose-host"></div>
                </section>
                <aside class="dk-stack">
                    <section class="dk-box">
                        <h3 class="dk-box-h"><span>${di('info')}Tentang Pesan</span></h3>
                        <p class="m-0 text-[.875rem] text-[var(--ap-ink-2)] leading-relaxed">Pesan ini hanya bisa dibaca kamu dan recruiter yang mengelola lowongan ini. Status lamaran tetap berubah lewat tahapan seleksi, bukan lewat pesan.</p>
                    </section>
                    <section class="dk-box">
                        <h3 class="dk-box-h"><span>Topik yang biasa dibahas</span></h3>
                        <div class="dk-topics">
                            <div class="dk-topic"><span>${di('calendar')}</span><div><b>Jadwal dan wawancara</b>Undangan, perubahan jadwal, atau tautan pertemuan.</div></div>
                            <div class="dk-topic"><span>${di('file')}</span><div><b>Permintaan dokumen</b>Kirim berkas lewat lampiran (PDF, DOC, JPG, PNG, maks. 5 MB).</div></div>
                            <div class="dk-topic"><span>${di('award')}</span><div><b>Penawaran kerja</b>Detail penawaran dan dokumen terkait.</div></div>
                            <div class="dk-topic"><span>${di('help')}</span><div><b>Pertanyaanmu</b>Tanyakan proses atau kejelasan tahap seleksi.</div></div>
                        </div>
                    </section>
                </aside>
            </div>`;
    }

    function initialsOf(name) { return util.initials ? util.initials(name || '') : companyInitials(name); }

    function threadHtml(c, a) {
        if (c.error) return `<div class="dk-chat-empty" role="alert">${di('alert')}<b>Pesan gagal dimuat</b><span>${esc(c.error)}</span><button type="button" class="ap-btn ap-btn-secondary ap-btn-sm" data-act="chat-retry">Coba lagi</button></div>`;
        if (!c.items.length) {
            return `<div class="dk-chat-empty">${di('chat')}<b>Belum ada pesan</b><span>${c.meta?.can_send === false
                ? esc(c.meta.closed_reason || 'Percakapan ini tidak bisa dikirimi pesan.')
                : 'Kirim pertanyaan tentang proses seleksi atau tunggu kabar dari tim rekrutmen. Pesan baru juga muncul di lonceng pemberitahuan.'}</span></div>`;
        }
        const co = a.company_profile;
        const job = jobInfo(a);
        let lastDay = '';
        const out = [];
        if (c.hasMore) out.push(`<button type="button" class="ap-btn ap-btn-ghost ap-btn-sm self-center" data-act="chat-older" ${c.loadingOlder ? 'disabled' : ''}>${c.loadingOlder ? '<span class="ap-spin"></span>Memuat' : 'Muat pesan sebelumnya'}</button>`);
        const lastMine = [...c.items].reverse().find((m) => m.mine);
        c.items.forEach((m) => {
            const day = dayKey(m.created_at);
            if (day !== lastDay) {
                lastDay = day;
                const d = new Date(m.created_at);
                out.push(`<div class="dk-day">${esc(d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }))}</div>`);
            }
            if (c.firstUnreadId && m.id === c.firstUnreadId) out.push('<div class="dk-new-sep" role="separator">Pesan baru</div>');
            const time = new Date(m.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            const avatar = m.mine
                ? `<span class="dk-avatar" aria-hidden="true">${esc(initialsOf(user.name))}</span>`
                : (co?.logo_url ? `<span class="dk-avatar" aria-hidden="true"><img src="${esc(co.logo_url)}" alt=""></span>` : `<span class="dk-avatar" aria-hidden="true">${esc(companyInitials(co?.name || job.company))}</span>`);
            const att = m.attachment;
            const ext = att ? String(att.name || '').split('.').pop().toUpperCase().slice(0, 4) : '';
            out.push(`
                <div class="dk-msg ${m.mine ? 'is-mine' : ''}">
                    ${avatar}
                    <div class="dk-msg-body">
                        <div class="dk-msg-meta">${m.mine ? `<time>${esc(time)}</time><b>Kamu</b>` : `<b>${esc(m.sender?.display || 'Tim Rekrutmen')}</b><time>${esc(time)}</time>`}${KIND_LABELS[m.kind] ? `<span class="dk-kind">${esc(KIND_LABELS[m.kind])}</span>` : ''}</div>
                        ${m.body ? `<div class="dk-bubble">${esc(m.body)}</div>` : ''}
                        ${att ? `<div class="dk-file"><span class="dk-file-ic">${esc(ext || 'FILE')}</span><div class="min-w-0"><b title="${esc(att.name)}">${esc(att.name)}</b><small>${esc(fileSize(att.size))}</small></div><button type="button" class="dk-round" data-dl="${m.id}" data-name="${esc(att.name)}" aria-label="Unduh ${esc(att.name)}">${di('download')}</button></div>` : ''}
                        ${m.mine && m === lastMine && m.read_at ? '<span class="dk-read">Dibaca</span>' : ''}
                    </div>
                </div>`);
        });
        return out.join('');
    }

    function fileSize(bytes) {
        const b = Number(bytes) || 0;
        return b >= 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
    }

    function composerHtml(c) {
        if (!c.meta) return '';
        if (!c.meta.can_send) return `<div class="dk-closed">${di('lock')}<span>${esc(c.meta.closed_reason || 'Percakapan ini ditutup.')}</span></div>`;
        const kinds = (c.meta.kinds || []).filter((k) => k !== 'general');
        return `
            <form class="dk-compose" id="dk-compose" novalidate>
                ${c.file ? `<div class="dk-attach">${di('clip')}<b>${esc(c.file.name)}</b><small class="ap-meta">${esc(fileSize(c.file.size))}</small><button type="button" data-act="chat-unattach" aria-label="Hapus lampiran">${di('x', 'w-3.5 h-3.5')}</button></div>` : ''}
                ${c.sending && c.file ? `<div class="dk-bar-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${c.progress}"><i style="--p:${c.progress}%"></i></div>` : ''}
                <div class="dk-compose-row">
                    <label class="dk-round" title="Lampirkan berkas" aria-label="Lampirkan berkas">${di('clip')}<input type="file" id="dk-file" class="sr-only" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" ${c.sending ? 'disabled' : ''}></label>
                    <label class="sr-only" for="dk-input">Tulis pesan</label>
                    <textarea id="dk-input" rows="1" maxlength="2000" placeholder="Tulis pesan..." ${c.sending ? 'disabled' : ''}>${esc(c.draft || '')}</textarea>
                    <button type="submit" class="dk-round is-send" aria-label="Kirim pesan" ${c.sending ? 'disabled' : ''}>${c.sending ? '<span class="ap-spin"></span>' : di('send')}</button>
                </div>
                <div class="dk-compose-opts">
                    ${kinds.length ? `<label class="inline-flex items-center gap-2">Topik <select id="dk-kind"><option value="">Umum</option>${kinds.map((k) => `<option value="${k}" ${c.kind === k ? 'selected' : ''}>${esc(KIND_LABELS[k] || k)}</option>`).join('')}</select></label>` : '<span></span>'}
                    <span id="dk-compose-msg" role="status">${c.sendError ? `<span class="text-[var(--ap-err)]">${esc(c.sendError)}</span>` : coarse ? '' : 'Enter untuk kirim, Shift+Enter untuk baris baru'}</span>
                </div>
            </form>`;
    }

    function renderThread({ stick = false } = {}) {
        const c = state.chat;
        const a = fullApp(state.openId);
        const thread = el('dk-thread');
        if (!c || !a || !thread || c.appId !== a.id) return;
        const nearBottom = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 80;
        thread.setAttribute('aria-busy', String(c.loading));
        if (!c.loading) thread.innerHTML = threadHtml(c, a);
        if (stick || nearBottom) thread.scrollTop = thread.scrollHeight;
    }

    function renderComposer({ focus = false } = {}) {
        const host = el('dk-compose-host');
        if (!host || !state.chat) return;
        host.innerHTML = composerHtml(state.chat);
        autosize();
        if (focus) el('dk-input')?.focus();
    }

    function autosize() {
        const t = el('dk-input');
        if (!t) return;
        t.style.height = 'auto';
        if (t.value) t.style.height = `${Math.min(t.scrollHeight, 160)}px`; else t.style.height = '';
    }

    function mountChat(a) {
        if (!state.chat || state.chat.appId !== a.id) {
            state.chat = { appId: a.id, items: [], meta: null, loading: true, error: null, hasMore: false, sending: false, progress: 0, file: null, draft: '', kind: '', firstUnreadId: null, sendError: null };
            loadMessages(a.id);
        } else {
            renderThread({ stick: true });
            renderComposer();
        }
    }

    async function loadMessages(appId) {
        const c = state.chat;
        try {
            const res = await messages.list(appId);
            if (!state.chat || state.chat.appId !== appId) return;
            c.items = Array.isArray(res.data) ? res.data : [];
            c.meta = res.meta || {};
            c.hasMore = !!res.meta?.has_more;
            c.firstUnreadId = c.meta.unread_count ? (c.items.find((m) => !m.mine && !m.read_at)?.id || null) : null;
            c.error = null;
        } catch (err) {
            c.error = err?.message || 'Periksa koneksi lalu coba lagi.';
        }
        c.loading = false;
        renderThread({ stick: true });
        renderComposer();
        if (c.meta?.unread_count) markRead(appId);
    }

    async function loadOlder() {
        const c = state.chat;
        if (!c || c.loadingOlder || !c.items.length) return;
        c.loadingOlder = true;
        renderThread();
        const thread = el('dk-thread');
        const prevHeight = thread?.scrollHeight || 0;
        try {
            const res = await messages.list(c.appId, { before: c.items[0].id });
            c.items = mergeMessages(c.items, res.data || []);
            c.hasMore = !!res.meta?.has_more;
        } catch (err) {
            toast(err?.message || 'Gagal memuat pesan sebelumnya.', 'error');
        }
        c.loadingOlder = false;
        renderThread();
        if (thread) thread.scrollTop = thread.scrollHeight - prevHeight;
    }

    async function pollMessages() {
        const c = state.chat;
        if (!c || c.loading || c.error || state.tab !== 'messages' || document.visibilityState !== 'visible') return;
        const last = c.items[c.items.length - 1]?.id || 0;
        try {
            const res = await messages.list(c.appId, last ? { after: last } : undefined);
            if (!state.chat || state.chat.appId !== c.appId) return;
            const incoming = (res.data || []).filter((m) => !c.items.some((x) => x.id === m.id));
            const canSendBefore = c.meta?.can_send;
            c.meta = { ...c.meta, ...(res.meta || {}) };
            if (incoming.length) {
                c.items = mergeMessages(c.items, incoming);
                renderThread();
                if (incoming.some((m) => !m.mine)) markRead(c.appId);
            }
            if (canSendBefore !== c.meta.can_send) renderComposer();
        } catch (e) { /* pembaruan berkala diam saat gagal; dicoba lagi di putaran berikutnya */ }
    }

    async function markRead(appId) {
        try {
            await messages.read(appId);
            const a = appById(appId);
            if (a) a.unread_messages = 0;
            const d = state.details.get(appId);
            if (d) d.unread_messages = 0;
            renderList();
            detailCol.querySelector('.dk-tab[data-tab="messages"] .dk-tab-dot')?.remove();
            window.dispatchEvent(new CustomEvent('jh:notifications-refresh'));
        } catch (e) { /* tidak mengganggu percakapan */ }
    }

    function pickFile(file) {
        const c = state.chat;
        if (!c || !file) return;
        const ext = String(file.name).split('.').pop().toLowerCase();
        if (!FILE_EXT.includes(ext)) { c.sendError = 'Lampiran harus berformat PDF, DOC, DOCX, JPG, atau PNG.'; renderComposer(); return; }
        if (file.size > MAX_FILE) { c.sendError = 'Ukuran lampiran maksimal 5 MB.'; renderComposer(); return; }
        c.file = file;
        c.sendError = null;
        renderComposer({ focus: true });
    }

    async function sendMessage() {
        const c = state.chat;
        if (!c || c.sending) return;
        const body = (el('dk-input')?.value || '').trim();
        c.draft = el('dk-input')?.value || '';
        c.kind = el('dk-kind')?.value || '';
        if (!body && !c.file) { c.sendError = 'Tulis pesan atau lampirkan berkas.'; renderComposer({ focus: true }); return; }
        c.sending = true;
        c.progress = 0;
        c.sendError = null;
        renderComposer();
        try {
            const res = await messages.send(c.appId, { body, kind: c.kind, file: c.file }, c.file ? (p) => {
                c.progress = Math.round(p * 100);
                const bar = document.querySelector('#dk-compose .dk-bar-prog');
                if (bar) { bar.setAttribute('aria-valuenow', String(c.progress)); bar.querySelector('i')?.style.setProperty('--p', `${c.progress}%`); }
            } : undefined);
            if (state.chat !== c) return;
            if (res?.data) c.items = mergeMessages(c.items, [res.data]);
            c.draft = '';
            c.kind = '';
            c.file = null;
            c.firstUnreadId = null;
            c.sending = false;
            renderThread({ stick: true });
            renderComposer({ focus: !coarse });
        } catch (err) {
            c.sending = false;
            c.sendError = err?.message || 'Pesan gagal dikirim. Coba lagi.';
            if (err?.status === 409) c.meta = { ...c.meta, can_send: false, closed_reason: err.message };
            renderComposer({ focus: true });
        }
    }

    /* ================================================================ buka, tutup, tab, URL */
    function syncUrl(mode = 'replace') {
        const url = state.openId ? `/my-dock?lamaran=${state.openId}&tab=${TAB_URL[state.tab]}` : '/my-dock';
        try {
            if (mode === 'push') { history.pushState({ dock: true }, '', url); state.pushed = true; }
            else history.replaceState(history.state, '', url);
        } catch (e) { /* abaikan */ }
    }

    function open(id, { tab = null, push = true, focus = true } = {}) {
        const a = appById(id);
        if (!a) return;
        const wasOpen = state.openId !== null;
        const changed = state.openId !== a.id;
        state.openId = a.id;
        state.coMore = false;
        if (tab) state.tab = tab;
        else if (changed) state.tab = 'journey';
        state.detailError = null;
        shell.classList.remove('is-leaving'); // lamaran lain dibuka saat panel sedang keluar
        if (!wasOpen) settle();
        shell.classList.add('is-open');
        renderList();
        renderDetail();
        if (push) syncUrl(wasOpen ? 'replace' : 'push');
        if (!state.details.has(a.id)) loadDetail(a.id);
        if (isRejected(a)) loadRecommendations();
        if (!isWide()) window.scrollTo({ top: Math.max(0, shell.getBoundingClientRect().top + window.scrollY - 76), behavior: 'auto' });
        else if (shell.getBoundingClientRect().top < 0) window.scrollTo({ top: shell.getBoundingClientRect().top + window.scrollY - 76, behavior: reduced ? 'auto' : 'smooth' });
        if (focus) el('dock-dtitle')?.focus({ preventScroll: true });
    }

    /** Kolom daftar memudar singkat saat lebarnya berubah (buka atau tutup lamaran), supaya tidak terasa meloncat. */
    function settle() {
        if (reduced) return;
        shell.classList.remove('is-settle');
        void shell.offsetWidth;
        shell.classList.add('is-settle');
        clearTimeout(settle.t);
        settle.t = setTimeout(() => shell.classList.remove('is-settle'), 320);
    }

    function closeView(then) {
        if (!state.openId) return;
        // Panel detail keluar dulu (singkat), baru dilepas; dibatalkan bila lamaran lain dibuka di tengahnya
        if (!reduced && !shell.classList.contains('is-leaving')) {
            const leaving = state.openId;
            shell.classList.add('is-leaving');
            setTimeout(() => {
                shell.classList.remove('is-leaving');
                if (state.openId === leaving) { finishClose(); settle(); then?.(); }
            }, 160);
            return;
        }
        finishClose();
        then?.();
    }

    function finishClose() {
        const back = state.openId;
        state.openId = null;
        state.chat = null;
        shell.classList.remove('is-open');
        detailCol.innerHTML = '';
        renderList();
        const card = document.querySelector(`[data-open="${back}"]`);
        card?.focus({ preventScroll: !isWide() ? false : true });
    }

    function close() {
        if (state.pushed) { state.pushed = false; history.back(); return; }
        closeView(() => syncUrl());
    }

    function setTab(tab, { focusTab = false } = {}) {
        if (!state.openId || state.tab === tab) return;
        state.tab = tab;
        const a = fullApp(state.openId);
        detailCol.querySelectorAll('.dk-tab').forEach((t) => {
            const on = t.dataset.tab === tab;
            t.setAttribute('aria-selected', String(on));
            t.tabIndex = on ? 0 : -1;
        });
        const panel = el('dk-panel');
        panel.setAttribute('aria-labelledby', `dk-tab-${tab}`);
        panel.innerHTML = panelHtml(a);
        panel.style.animation = 'none';
        void panel.offsetWidth;
        panel.style.animation = '';
        moveTabIndicator(true);
        if (tab === 'messages') mountChat(a);
        if (focusTab) detailCol.querySelector(`.dk-tab[data-tab="${tab}"]`)?.focus();
        syncUrl();
    }

    async function loadDetail(id) {
        try {
            const res = await applications.show(id);
            const base = appById(id) || {};
            state.details.set(Number(id), { ...base, ...(res.data || {}), unread_messages: res.data?.unread_messages ?? base.unread_messages });
            state.detailError = null;
        } catch (err) {
            state.detailError = err?.message || 'Periksa koneksi lalu coba lagi.';
        }
        if (state.openId === Number(id)) {
            const keepChat = state.tab === 'messages';
            if (keepChat) {
                // Perbarui kepala dan logo tanpa mengulang percakapan yang sedang dibaca
                const draft = el('dk-input')?.value;
                if (state.chat && draft !== undefined) state.chat.draft = draft;
            }
            renderDetail();
        }
    }

    async function loadRecommendations() {
        if (state.recommendations !== null) return;
        const skills = user.skills || [];
        if (!skills.length) { state.recommendations = []; if (state.openId && state.tab === 'journey') renderDetail(); return; }
        try {
            const res = await jobs.list({ per_page: 50, status: 'open' });
            const applied = new Set(state.apps.filter((a) => !isCanceled(a)).map((a) => Number(a.job_vacancy_id)));
            state.recommendations = (Array.isArray(res.data) ? res.data : [])
                .filter((job) => !applied.has(Number(job.id)))
                .map((job) => ({ job, score: Math.round(matchmaking.calculate(skills, job.requirements || []).score) }))
                .filter((r) => r.score >= RECOMMEND_MIN_SCORE)
                .sort((x, y) => y.score - x.score)
                .slice(0, RECOMMEND_LIMIT);
        } catch (e) {
            state.recommendations = [];
        }
        if (state.openId && state.tab === 'journey') renderDetail();
    }

    async function cancel() {
        const a = appById(state.openId);
        if (!a || state.busyCancel) return;
        const ok = await confirm({
            title: 'Batalkan lamaran ini?',
            message: `Lamaranmu untuk ${a.job_vacancy?.title || 'lowongan ini'} akan dibatalkan dan tidak bisa diurungkan. Kamu bisa melamar lagi setelahnya.`,
            confirmText: 'Ya, batalkan',
            cancelText: 'Kembali',
            danger: true,
        });
        if (!ok) return;
        state.busyCancel = true;
        renderDetail();
        try {
            await applications.cancel(a.id);
            toast('Lamaran dibatalkan.', 'success');
            state.busyCancel = false;
            state.details.delete(a.id);
            await load({ keepOpen: true });
        } catch (err) {
            state.busyCancel = false;
            renderDetail();
            showError(err, 'Gagal membatalkan lamaran.');
        }
    }

    /* ================================================================ muat data */
    function readUrl() {
        const p = new URLSearchParams(window.location.search);
        return { id: Number(p.get('lamaran')) || null, tab: URL_TAB[p.get('tab')] || null };
    }

    async function load({ keepOpen = false, silent = false } = {}) {
        if (!silent) listEl.setAttribute('aria-busy', 'true');
        try {
            // Pemeriksaan berkala selalu meminta data terbaru; muat pertama boleh memakai simpanan singkat
            const res = await applications.list({ fresh: silent || keepOpen });
            state.apps = Array.isArray(res.data) ? res.data : [];
            state.loaded = true;
            renderAgenda();
            renderList();
            if (keepOpen && state.openId) {
                if (appById(state.openId)) { loadDetail(state.openId); renderDetail(); } else { closeView(() => syncUrl()); }
                return;
            }
            if (silent) {
                // Perbarui angka pesan belum dibaca di tab yang terbuka tanpa mengganggu isinya
                const a = appById(state.openId);
                const dot = detailCol.querySelector('.dk-tab[data-tab="messages"]');
                if (a && dot && state.tab !== 'messages' && unreadOf(a) && !dot.querySelector('.dk-tab-dot')) {
                    dot.insertAdjacentHTML('beforeend', `<span class="dk-tab-dot" aria-label="${unreadOf(a)} pesan belum dibaca">${unreadOf(a)}</span>`);
                }
                return;
            }
            const want = readUrl();
            if (want.id && appById(want.id)) {
                open(want.id, { tab: want.tab || 'journey', push: false, focus: false });
                syncUrl();
            } else if (want.id) {
                toast('Lamaran itu tidak ditemukan di akunmu.', 'error');
                syncUrl();
            }
        } catch (err) {
            if (silent) return;
            listEl.setAttribute('aria-busy', 'false');
            listEl.innerHTML = `<div class="ap-alert" role="alert">${di('alert', 'w-4 h-4 mt-0.5')}<span>Gagal memuat lamaran. ${esc(err?.message || 'Periksa koneksi lalu coba lagi.')}</span><button type="button" data-act="retry">Coba lagi</button></div>`;
        }
    }

    /* ================================================================ event */
    el('dock-stats').addEventListener('click', (e) => {
        const b = e.target.closest('[data-cat]');
        if (!b) return;
        state.cat = b.dataset.cat;
        renderList();
    });
    el('dock-cat').addEventListener('change', (e) => { state.cat = e.target.value; renderList(); });
    el('dock-search').addEventListener('input', (e) => { state.q = e.target.value.trim(); renderList(); });
    el('dock-sort').addEventListener('change', (e) => { state.sort = e.target.value; renderList(); });

    document.addEventListener('click', (e) => {
        const dl = e.target.closest('[data-dl]');
        if (dl) {
            downloadProtected(messages.attachmentUrl(dl.dataset.dl), dl.dataset.name || 'lampiran').catch((err) => showError(err, 'Gagal mengunduh lampiran.'));
            return;
        }
        const tabBtn = e.target.closest('.dk-tab[data-tab]');
        if (tabBtn) { setTab(tabBtn.dataset.tab); return; }
        const t = e.target.closest('[data-open],[data-act]');
        if (!t) return;
        if (t.dataset.open) { open(t.dataset.open, { push: true }); return; }
        const act = t.dataset.act;
        if (act === 'close') close();
        else if (act === 'cancel') cancel();
        else if (act === 'share') shareJob(e.target.closest('[data-act]'));
        else if (act === 'co-more') {
            state.coMore = !state.coMore;
            const d = el('dk-co-desc');
            d?.classList.toggle('is-open', state.coMore);
            t.setAttribute('aria-expanded', String(state.coMore));
            t.textContent = state.coMore ? 'Tampilkan lebih sedikit' : 'Selengkapnya';
        }
        else if (act === 'retry') { listEl.innerHTML = ''; load(); }
        else if (act === 'retry-detail') { state.detailError = null; renderDetail(); loadDetail(state.openId); }
        else if (act === 'clear') { el('dock-search').value = ''; state.q = ''; renderList(); }
        else if (act === 'all') { state.cat = 'all'; renderList(); }
        else if (act === 'cv') applications.downloadCv(state.openId).catch((err) => showError(err, 'Gagal membuka CV.'));
        else if (act === 'chat-retry' && state.chat) { state.chat.loading = true; state.chat.error = null; renderThread(); loadMessages(state.chat.appId); }
        else if (act === 'chat-older') loadOlder();
        else if (act === 'chat-unattach' && state.chat) { state.chat.draft = el('dk-input')?.value || ''; state.chat.file = null; renderComposer({ focus: true }); }
    });

    document.addEventListener('submit', (e) => {
        if (e.target.id === 'dk-compose') { e.preventDefault(); sendMessage(); }
    });
    document.addEventListener('input', (e) => {
        if (e.target.id === 'dk-input' && state.chat) {
            state.chat.draft = e.target.value;
            if (state.chat.sendError) { state.chat.sendError = null; const m = el('dk-compose-msg'); if (m) m.textContent = coarse ? '' : 'Enter untuk kirim, Shift+Enter untuk baris baru'; }
            autosize();
        }
    });
    document.addEventListener('change', (e) => {
        if (e.target.id === 'dk-file') { if (state.chat) state.chat.draft = el('dk-input')?.value || ''; pickFile(e.target.files?.[0]); }
        if (e.target.id === 'dk-kind' && state.chat) state.chat.kind = e.target.value;
    });

    document.addEventListener('keydown', (e) => {
        if (e.target.id === 'dk-input' && e.key === 'Enter' && !e.shiftKey && !coarse && !e.isComposing) {
            e.preventDefault();
            sendMessage();
            return;
        }
        if (e.target.matches?.('.dk-tab')) {
            const order = ['journey', 'info', 'messages'];
            const i = order.indexOf(e.target.dataset.tab);
            const go = { ArrowRight: order[(i + 1) % 3], ArrowLeft: order[(i + 2) % 3], Home: order[0], End: order[2] }[e.key];
            if (go) { e.preventDefault(); setTab(go, { focusTab: true }); return; }
        }
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-open][role="button"]')) { e.preventDefault(); open(e.target.dataset.open, { push: true }); return; }
        const typing = e.target.matches?.('input, textarea, select');
        if (e.key === 'Escape' && state.openId && !typing && !document.getElementById('jh-confirm-modal')) close();
    });

    window.addEventListener('popstate', () => {
        const want = readUrl();
        state.pushed = false;
        if (want.id && appById(want.id)) {
            if (want.id !== state.openId) open(want.id, { tab: want.tab || 'journey', push: false });
            else if (want.tab && want.tab !== state.tab) setTab(want.tab);
        } else if (state.openId) closeView();
    });

    window.addEventListener('resize', () => moveTabIndicator(false));
    setInterval(pollMessages, CHAT_POLL_MS);
    setInterval(() => { if (document.visibilityState === 'visible' && state.loaded) load({ silent: true }); }, LIST_POLL_MS);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pollMessages(); });

    await load();
});
