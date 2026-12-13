/**
 * Halaman CV ATS: data dari /auth/me dan /profile/{section}; pratinjau disusun oleh cv-ats.js.
 * Ekspor memakai dialog cetak browser (Simpan sebagai PDF), sehingga teks PDF tetap bisa dibaca ATS.
 */
import JH, { auth, profile, util } from '../api.js';
import { icon } from '../job-ui.js';
import { buildCvHtml, cvChecks, availableSections, SECTION_LABELS } from '../cv-ats.js';

const el = (id) => document.getElementById(id);
const esc = util.escapeHtml;
const SECTIONS = ['experiences', 'educations', 'achievements', 'links'];

const state = { data: null, show: {} };

function render() {
    el('cv-sheet').innerHTML = buildCvHtml(state.data, state.show);
    const has = availableSections(state.data);
    el('cvb-toggles').innerHTML = Object.entries(SECTION_LABELS).map(([k, label]) => `
        <label class="ap-check ${has[k] ? '' : 'opacity-60'}">
            <input type="checkbox" data-toggle="${k}" ${has[k] && state.show[k] !== false ? 'checked' : ''} ${has[k] ? '' : 'disabled'}>
            <span>${esc(label)}</span>${has[k] ? '' : '<span class="n">kosong</span>'}
        </label>`).join('');
    el('cvb-check').innerHTML = cvChecks(state.data).map((c) => `
        <li class="flex items-start gap-2">
            <span class="w-5 h-5 mt-px rounded-full grid place-items-center shrink-0 ${c.ok ? 'bg-[var(--ap-ok-bg)] text-[var(--ap-ok)]' : 'bg-[var(--ap-warn-bg)] text-[var(--ap-warn)]'}">${c.ok ? icon('check', 'w-3 h-3') : '!'}</span>
            ${c.ok ? `<span class="ap-muted">${esc(c.label)}</span>` : `<a class="ap-link" href="${c.fix}">${esc(c.label)}</a>`}
        </li>`).join('');
}

async function init() {
    const user = JH.requireAuth('applicant');
    if (!user) return;

    try {
        const [me, ...lists] = await Promise.all([auth.me(), ...SECTIONS.map((s) => profile.sections.list(s))]);
        state.data = { user: me };
        SECTIONS.forEach((s, i) => { state.data[s] = lists[i].data || []; });
    } catch (err) {
        console.error(err);
        el('cv-sheet').hidden = true;
        // Panel pengaturan kosong tanpa data, jadi ikut disembunyikan
        el('cvb-toggles').closest('section').hidden = true;
        el('cvb-check-box').hidden = true;
        const box = el('cvb-state');
        box.hidden = false;
        box.innerHTML = `<div class="ap-alert" role="alert">${icon('alert')}<span>Data profil gagal dimuat, jadi CV belum bisa disusun. Muat ulang halaman untuk mencoba lagi.</span></div>`;
        el('cvb-print').disabled = true;
        el('cvb-root').setAttribute('aria-busy', 'false');
        return;
    }

    render();
    el('cvb-root').setAttribute('aria-busy', 'false');

    el('cvb-toggles').addEventListener('change', (e) => {
        const k = e.target.dataset.toggle;
        if (!k) return;
        state.show[k] = e.target.checked;
        render();
        document.querySelector(`[data-toggle="${k}"]`)?.focus();
    });

    el('cvb-print').addEventListener('click', () => {
        const prev = document.title;
        // Nama file PDF bawaan dari judul halaman
        document.title = `CV ${state.data.user.name || 'Pelamar'}`;
        document.body.classList.add('ap-print-cv');
        window.print();
        document.body.classList.remove('ap-print-cv');
        document.title = prev;
    });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
