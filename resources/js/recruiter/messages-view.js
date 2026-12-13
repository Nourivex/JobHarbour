/**
 * Percakapan dengan pelamar untuk satu lamaran (Portal Recruiter).
 * Dipakai di tab Pesan halaman kandidat dan di halaman Pesan. Data dari /api/applications/{id}/messages;
 * pesan baru diambil berkala selama percakapan terbuka dan halaman terlihat. Mengirim pesan tidak mengubah tahap.
 */
import { messages, downloadProtected, toast } from '../api.js';
import { esc, icon, initials, hydrateIcons, formatBytes } from './ui.js';
import { KIND_LABELS, dayKey, mergeMessages } from '../dock-ui.js';

const POLL_MS = 10000;
const MAX_FILE = 5 * 1024 * 1024;
const FILE_EXT = ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png'];
const coarse = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/**
 * Pasang percakapan di `root`. Mengembalikan { destroy } untuk menghentikan pembaruan berkala.
 * onRead(applicationId) dipanggil setelah pesan pelamar ditandai dibaca.
 */
export function mountThread(root, { applicationId, applicantName = 'Pelamar', onRead = () => {}, onSent = () => {} }) {
    const s = { items: [], meta: null, loading: true, error: null, hasMore: false, sending: false, progress: 0, file: null, draft: '', kind: '', sendError: null, firstUnreadId: null, alive: true };

    root.innerHTML = `
        <section class="wm-chat" aria-label="Percakapan dengan ${esc(applicantName)}">
            <div class="wm-thread" role="log" aria-live="polite" aria-busy="true" tabindex="0">
                <div class="grid gap-3 w-full" aria-hidden="true"><div class="h-12 w-2/3 rounded-xl animate-skeleton ws-skel"></div><div class="h-10 w-1/2 justify-self-end rounded-xl animate-skeleton ws-skel"></div></div>
            </div>
            <div class="wm-compose-host"></div>
        </section>`;
    const thread = root.querySelector('.wm-thread');
    const host = root.querySelector('.wm-compose-host');

    function bubbles() {
        if (s.error) {
            return `<div class="wm-empty" role="alert">${icon('circle-alert', 'w-7 h-7')}<b>Pesan gagal dimuat</b><span>${esc(s.error)}</span><button type="button" class="ws-btn ws-btn-secondary ws-btn-sm" data-wm="retry">Coba lagi</button></div>`;
        }
        if (!s.items.length) {
            return `<div class="wm-empty">${icon('messages-square', 'w-7 h-7')}<b>Belum ada pesan</b><span>${s.meta?.can_send === false
                ? esc(s.meta.closed_reason || 'Percakapan ini ditutup.')
                : `Kirim pesan pertama ke ${esc(applicantName)}. Pelamar mendapat pemberitahuan dan bisa membalas dari halaman Lamaran.`}</span></div>`;
        }
        const out = [];
        if (s.hasMore) out.push(`<button type="button" class="ws-btn ws-btn-ghost ws-btn-sm self-center" data-wm="older" ${s.loadingOlder ? 'disabled' : ''}>${s.loadingOlder ? 'Memuat...' : 'Muat pesan sebelumnya'}</button>`);
        let lastDay = '';
        const lastMine = [...s.items].reverse().find((m) => m.mine);
        s.items.forEach((m) => {
            const day = dayKey(m.created_at);
            if (day !== lastDay) {
                lastDay = day;
                out.push(`<div class="wm-day">${esc(new Date(m.created_at).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }))}</div>`);
            }
            if (s.firstUnreadId === m.id) out.push('<div class="wm-new" role="separator">Pesan baru</div>');
            const time = new Date(m.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            const att = m.attachment;
            const ext = att ? String(att.name || '').split('.').pop().toUpperCase().slice(0, 4) : '';
            out.push(`
                <div class="wm-msg ${m.mine ? 'is-mine' : ''}">
                    <span class="wm-ava" aria-hidden="true">${esc(initials(m.mine ? 'Tim Rekrutmen' : (m.sender?.name || applicantName)))}</span>
                    <div class="wm-body">
                        <div class="wm-meta">${m.mine ? `<time>${esc(time)}</time><b>Kamu</b><span class="ws-meta">sebagai ${esc(m.sender?.display || 'Tim Rekrutmen')}</span>` : `<b>${esc(m.sender?.name || applicantName)}</b><time>${esc(time)}</time>`}${KIND_LABELS[m.kind] ? `<span class="wm-kind">${esc(KIND_LABELS[m.kind])}</span>` : ''}</div>
                        ${m.body ? `<div class="wm-bubble">${esc(m.body)}</div>` : ''}
                        ${att ? `<div class="wm-file"><span class="wm-file-ic">${esc(ext || 'FILE')}</span><div class="min-w-0"><b title="${esc(att.name)}">${esc(att.name)}</b><small>${esc(formatBytes(att.size))}</small></div><button type="button" class="ws-icon-btn" data-wm-dl="${m.id}" data-name="${esc(att.name)}" aria-label="Unduh ${esc(att.name)}">${icon('download')}</button></div>` : ''}
                        ${m.mine && m === lastMine ? `<span class="wm-read">${m.read_at ? 'Dibaca' : 'Terkirim'}</span>` : ''}
                    </div>
                </div>`);
        });
        return out.join('');
    }

    function renderThread(stick = false) {
        const near = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 80;
        thread.setAttribute('aria-busy', String(s.loading));
        if (!s.loading) thread.innerHTML = bubbles();
        if (stick || near) thread.scrollTop = thread.scrollHeight;
    }

    function renderComposer(focus = false) {
        if (!s.meta) { host.innerHTML = ''; return; }
        if (!s.meta.can_send) {
            host.innerHTML = `<div class="wm-closed">${icon('lock')}<span>${esc(s.meta.closed_reason || 'Percakapan ditutup.')}</span></div>`;
            return;
        }
        const kinds = (s.meta.kinds || []).filter((k) => k !== 'general');
        host.innerHTML = `
            <form class="wm-compose" novalidate>
                ${s.file ? `<div class="wm-attach">${icon('paperclip')}<b>${esc(s.file.name)}</b><span class="ws-meta">${esc(formatBytes(s.file.size))}</span><button type="button" data-wm="unattach" aria-label="Hapus lampiran">${icon('x', 'w-3.5 h-3.5')}</button></div>` : ''}
                ${s.sending && s.file ? `<div class="wm-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.progress}"><i style="width:${s.progress}%"></i></div>` : ''}
                <div class="wm-row">
                    <label class="wm-round" title="Lampirkan berkas" aria-label="Lampirkan berkas">${icon('paperclip', 'w-[18px] h-[18px]')}<input type="file" class="sr-only" data-wm="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" ${s.sending ? 'disabled' : ''}></label>
                    <textarea rows="1" maxlength="2000" class="wm-input" aria-label="Tulis pesan" placeholder="Tulis pesan..." ${s.sending ? 'disabled' : ''}>${esc(s.draft)}</textarea>
                    <button type="submit" class="wm-round is-send" aria-label="Kirim pesan" ${s.sending ? 'disabled' : ''}>${s.sending ? '<span class="wm-spin"></span>' : icon('send', 'w-[18px] h-[18px]')}</button>
                </div>
                <div class="wm-opts">
                    ${kinds.length ? `<label class="inline-flex items-center gap-2">Topik <select data-wm="kind" class="wm-select"><option value="">Umum</option>${kinds.map((k) => `<option value="${k}" ${s.kind === k ? 'selected' : ''}>${esc(KIND_LABELS[k] || k)}</option>`).join('')}</select></label>` : '<span></span>'}
                    <span role="status">${s.sendError ? `<span class="text-[var(--ws-danger)]">${esc(s.sendError)}</span>` : coarse ? '' : 'Enter untuk kirim, Shift+Enter untuk baris baru'}</span>
                </div>
            </form>`;
        autosize();
        if (focus) host.querySelector('.wm-input')?.focus();
    }

    function autosize() {
        const t = host.querySelector('.wm-input');
        if (!t) return;
        t.style.height = 'auto';
        if (t.value) t.style.height = `${Math.min(t.scrollHeight, 160)}px`; else t.style.height = '';
    }

    async function markRead() {
        try { await messages.read(applicationId); onRead(applicationId); window.dispatchEvent(new CustomEvent('jh:notifications-refresh')); } catch (e) { /* tidak mengganggu */ }
    }

    async function load() {
        s.loading = true;
        s.error = null;
        try {
            const res = await messages.list(applicationId);
            if (!s.alive) return;
            s.items = res.data || [];
            s.meta = res.meta || {};
            s.hasMore = !!s.meta.has_more;
            s.firstUnreadId = s.meta.unread_count ? (s.items.find((m) => !m.mine && !m.read_at)?.id || null) : null;
        } catch (err) {
            s.error = err?.message || 'Periksa koneksi lalu coba lagi.';
        }
        s.loading = false;
        renderThread(true);
        renderComposer();
        if (s.meta?.unread_count) markRead();
    }

    async function poll() {
        if (!s.alive || s.loading || s.error || document.visibilityState !== 'visible') return;
        const last = s.items[s.items.length - 1]?.id || 0;
        try {
            const res = await messages.list(applicationId, last ? { after: last } : undefined);
            if (!s.alive) return;
            const incoming = (res.data || []).filter((m) => !s.items.some((x) => x.id === m.id));
            const before = s.meta?.can_send;
            s.meta = { ...s.meta, ...(res.meta || {}) };
            // Status baca pesan sendiri ikut diperbarui dengan memuat ulang halaman terakhir sesekali
            if (incoming.length) {
                s.items = mergeMessages(s.items, incoming);
                renderThread();
                if (incoming.some((m) => !m.mine)) markRead();
            }
            if (before !== s.meta.can_send) renderComposer();
        } catch (e) { /* dicoba lagi pada putaran berikutnya */ }
    }

    async function send() {
        if (s.sending) return;
        const input = host.querySelector('.wm-input');
        s.draft = input?.value || '';
        s.kind = host.querySelector('[data-wm="kind"]')?.value || '';
        const body = s.draft.trim();
        if (!body && !s.file) { s.sendError = 'Tulis pesan atau lampirkan berkas.'; renderComposer(true); return; }
        s.sending = true;
        s.sendError = null;
        s.progress = 0;
        renderComposer();
        try {
            const res = await messages.send(applicationId, { body, kind: s.kind, file: s.file }, s.file ? (p) => {
                s.progress = Math.round(p * 100);
                const bar = host.querySelector('.wm-prog');
                if (bar) { bar.setAttribute('aria-valuenow', String(s.progress)); bar.querySelector('i').style.width = `${s.progress}%`; }
            } : undefined);
            if (!s.alive) return;
            if (res?.data) s.items = mergeMessages(s.items, [res.data]);
            Object.assign(s, { draft: '', kind: '', file: null, sending: false, firstUnreadId: null });
            renderThread(true);
            renderComposer(!coarse);
            onSent(applicationId);
        } catch (err) {
            s.sending = false;
            s.sendError = err?.message || 'Pesan gagal dikirim.';
            if (err?.status === 409) s.meta = { ...s.meta, can_send: false, closed_reason: err.message };
            renderComposer(true);
        }
    }

    async function older() {
        if (s.loadingOlder || !s.items.length) return;
        s.loadingOlder = true;
        renderThread();
        const prev = thread.scrollHeight;
        try {
            const res = await messages.list(applicationId, { before: s.items[0].id });
            s.items = mergeMessages(s.items, res.data || []);
            s.hasMore = !!res.meta?.has_more;
        } catch (err) { toast(err?.message || 'Gagal memuat pesan sebelumnya.', 'error'); }
        s.loadingOlder = false;
        renderThread();
        thread.scrollTop = thread.scrollHeight - prev;
    }

    function onClick(e) {
        const dl = e.target.closest('[data-wm-dl]');
        if (dl) { downloadProtected(messages.attachmentUrl(dl.dataset.wmDl), dl.dataset.name || 'lampiran').catch((err) => toast(err?.message || 'Gagal mengunduh lampiran.', 'error')); return; }
        const act = e.target.closest('[data-wm]')?.dataset.wm;
        if (act === 'retry') { renderThread(); load(); }
        else if (act === 'older') older();
        else if (act === 'unattach') { s.draft = host.querySelector('.wm-input')?.value || ''; s.file = null; renderComposer(true); }
    }
    function onChange(e) {
        if (e.target.dataset.wm === 'file') {
            const f = e.target.files?.[0];
            s.draft = host.querySelector('.wm-input')?.value || '';
            if (!f) return;
            const ext = String(f.name).split('.').pop().toLowerCase();
            if (!FILE_EXT.includes(ext)) s.sendError = 'Lampiran harus berformat PDF, DOC, DOCX, JPG, atau PNG.';
            else if (f.size > MAX_FILE) s.sendError = 'Ukuran lampiran maksimal 5 MB.';
            else { s.file = f; s.sendError = null; }
            renderComposer(true);
        }
        if (e.target.dataset.wm === 'kind') s.kind = e.target.value;
    }
    function onInput(e) { if (e.target.classList.contains('wm-input')) { s.draft = e.target.value; autosize(); } }
    function onKey(e) {
        if (e.target.classList.contains('wm-input') && e.key === 'Enter' && !e.shiftKey && !coarse && !e.isComposing) { e.preventDefault(); send(); }
    }
    function onSubmit(e) { e.preventDefault(); send(); }

    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('input', onInput);
    root.addEventListener('keydown', onKey);
    root.addEventListener('submit', onSubmit);
    const timer = setInterval(poll, POLL_MS);
    const onVis = () => { if (document.visibilityState === 'visible') poll(); };
    document.addEventListener('visibilitychange', onVis);
    hydrateIcons(root);
    load();

    return {
        destroy() {
            s.alive = false;
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVis);
            root.removeEventListener('click', onClick);
            root.removeEventListener('change', onChange);
            root.removeEventListener('input', onInput);
            root.removeEventListener('keydown', onKey);
            root.removeEventListener('submit', onSubmit);
        },
    };
}
