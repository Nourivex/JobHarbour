/**
 * Halaman Pesan Portal Recruiter: daftar percakapan dari /api/conversations dan isi percakapan terpilih.
 * URL ?a={id lamaran} menandai percakapan yang terbuka. Di layar sempit daftar dan isi tampil bergantian.
 */
import { bootShell, setNavCounts, setMessageCount } from '../../recruiter/shell.js';
import { data } from '../../recruiter/data.js';
import { messages } from '../../api.js';
import { mountThread } from '../../recruiter/messages-view.js';
import { esc, icon, initials, hydrateIcons, relativeTime, emptyState, errorMessage } from '../../recruiter/ui.js';

const $ = (id) => document.getElementById(id);
const LIST_POLL_MS = 60000;
const state = { items: [], q: '', filter: 'all', openId: Number(new URLSearchParams(location.search).get('a')) || null, loaded: false, error: null };
let thread = null;

const STATUS_NOTE = { canceled: 'Lamaran dibatalkan pelamar' };

function visible() {
    const q = state.q.trim().toLowerCase();
    return state.items.filter((c) => {
        if (state.filter === 'unread' && !c.unread_count) return false;
        if (!q) return true;
        return [c.applicant?.name, c.job?.title].some((v) => String(v || '').toLowerCase().includes(q));
    });
}

function renderList() {
    const box = $('wm-list');
    if (state.error) {
        box.innerHTML = emptyState({ iconName: 'circle-alert', title: 'Percakapan gagal dimuat', text: esc(state.error), action: '<button type="button" class="ws-btn ws-btn-secondary ws-btn-sm" data-act="retry">Coba lagi</button>' });
        hydrateIcons(box);
        return;
    }
    if (!state.loaded) return;
    const rows = visible();
    if (!rows.length) {
        box.innerHTML = state.items.length
            ? `<p class="p-5 ws-meta text-center">${state.filter === 'unread' ? 'Tidak ada pesan yang belum dibaca.' : 'Tidak ada percakapan yang cocok.'}</p>`
            : emptyState({ iconName: 'messages-square', title: 'Belum ada percakapan', text: 'Percakapan muncul di sini setelah kamu atau pelamar mengirim pesan dari halaman kandidat.' });
        hydrateIcons(box);
        return;
    }
    box.innerHTML = rows.map((c) => {
        const last = c.last_message;
        const preview = last ? `${last.mine ? 'Kamu: ' : ''}${last.preview || ''}` : '';
        return `
            <button type="button" class="wm-conv ${c.unread_count ? 'is-unread' : ''}" data-open="${c.application_id}" ${c.application_id === state.openId ? 'aria-current="true"' : ''}>
                <span class="wm-ava" aria-hidden="true">${esc(initials(c.applicant?.name || 'P'))}</span>
                <span class="wm-conv-main">
                    <span class="wm-conv-top"><b>${esc(c.applicant?.name || 'Pelamar')}</b>${last ? `<time datetime="${esc(last.created_at)}">${esc(relativeTime(last.created_at))}</time>` : ''}</span>
                    <span class="wm-conv-sub">${esc(c.job?.title || '-')}${STATUS_NOTE[c.status] ? ` · ${esc(STATUS_NOTE[c.status])}` : ''}</span>
                    <span class="wm-conv-last">${esc(preview)}</span>
                </span>
                ${c.unread_count ? `<span class="wm-unread" aria-label="${c.unread_count} pesan belum dibaca">${c.unread_count}</span>` : ''}
            </button>`;
    }).join('');
}

function openConversation(id, { push = true } = {}) {
    thread?.destroy();
    thread = null;
    state.openId = id;
    const page = $('wm-page');
    page.classList.toggle('has-open', !!id);
    const p = new URLSearchParams(location.search);
    if (id) p.set('a', id); else p.delete('a');
    const url = `${location.pathname}${p.toString() ? `?${p}` : ''}`;
    if (push) history.pushState({ a: id }, '', url); else history.replaceState({ a: id }, '', url);
    renderList();

    const pane = $('wm-pane');
    if (!id) {
        pane.innerHTML = `<div class="wm-chat"><div class="wm-empty">${icon('messages-square', 'w-7 h-7')}<b>Pilih percakapan</b><span>Pilih percakapan di sebelah kiri untuk membaca dan membalas pesan pelamar.</span></div></div>`;
        return;
    }
    const c = state.items.find((x) => x.application_id === id);
    const name = c?.applicant?.name || 'Pelamar';
    pane.innerHTML = `
        <div class="wm-pane-head">
            <button type="button" class="ws-icon-btn wm-back" data-act="back" aria-label="Kembali ke daftar percakapan">${icon('arrow-left')}</button>
            <div class="min-w-0 flex-1">
                <h2 class="ws-h2 truncate">${esc(name)}</h2>
                <p class="ws-meta truncate">${c ? esc(c.job?.title || '-') : 'Lamaran #' + esc(String(id))}</p>
            </div>
            <a href="/recruiter/candidates/${id}" class="ws-btn ws-btn-secondary ws-btn-sm">${icon('user-round')}Lihat kandidat</a>
        </div>
        <div id="wm-thread" class="flex flex-col flex-1 min-h-0"></div>`;
    thread = mountThread($('wm-thread'), {
        applicationId: id,
        applicantName: name,
        onRead: () => {
            const row = state.items.find((x) => x.application_id === id);
            if (row) row.unread_count = 0;
            updateTotals();
            renderList();
        },
        onSent: () => loadList(true),
    });
}

function updateTotals() {
    setMessageCount(state.items.reduce((n, c) => n + (c.unread_count || 0), 0));
}

async function loadList(silent = false) {
    try {
        const res = await messages.conversations();
        state.items = res.data || [];
        state.error = null;
        state.loaded = true;
        updateTotals();
    } catch (err) {
        if (silent) return;
        state.error = errorMessage(err);
    }
    renderList();
}

document.addEventListener('DOMContentLoaded', async () => {
    const ctx = await bootShell({ page: 'messages', roles: ['recruiter'] });
    if (!ctx) return;

    data.applications().then(setNavCounts).catch(() => {});
    await loadList();
    if (state.openId) openConversation(state.openId, { push: false });

    $('wm-list').addEventListener('click', (e) => {
        if (e.target.closest('[data-act="retry"]')) { state.error = null; loadList(); return; }
        const b = e.target.closest('[data-open]');
        if (b) openConversation(Number(b.dataset.open), { push: !state.openId });
    });
    $('wm-pane').addEventListener('click', (e) => {
        if (e.target.closest('[data-act="back"]')) {
            if (history.state?.a) history.back(); else openConversation(null, { push: false });
        }
    });
    $('wm-search').addEventListener('input', (e) => { state.q = e.target.value; renderList(); });
    $('wm-filter').addEventListener('click', (e) => {
        const b = e.target.closest('[data-filter]');
        if (!b) return;
        state.filter = b.dataset.filter;
        $('wm-filter').querySelectorAll('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        renderList();
    });
    window.addEventListener('popstate', () => {
        const id = Number(new URLSearchParams(location.search).get('a')) || null;
        if (id !== state.openId) openConversation(id, { push: false });
    });
    setInterval(() => { if (document.visibilityState === 'visible') loadList(true); }, LIST_POLL_MS);
});
