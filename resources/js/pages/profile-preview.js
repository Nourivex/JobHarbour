/**
 * Pratinjau Profil: tampilan baca saja dari /auth/me dan /profile/{section}.
 * Bagian yang kosong tidak ditampilkan; tidak ada isi contoh.
 */
import JH, { auth, profile, util } from '../api.js';
import { EMPLOYMENT, LINKS, KINDS, LINK_ICON, skillList, formatMonth, duration, headline, safeUrl, urlHost, pIcon } from '../profile-ui.js';
import { toBullets } from '../cv-ats.js';

const esc = util.escapeHtml;
const el = (id) => document.getElementById(id);
const SECTIONS = ['experiences', 'educations', 'achievements', 'links'];

const card = (icon, title, body) => `<section class="pf-card"><div class="pf-card-head"><span class="pf-card-ic">${pIcon(icon)}</span><div class="pf-card-title"><h2>${esc(title)}</h2></div></div>${body}</section>`;

function render(u, d) {
    el('pv-initials').textContent = util.initials(u.name || '?');
    el('pv-name').textContent = u.name || 'Tanpa nama';
    const h = headline(d.experiences);
    el('pv-headline').textContent = h;
    el('pv-headline').hidden = !h;
    el('pv-contact').innerHTML = [u.location && ['pin', u.location], u.email && ['mail', u.email], u.phone && ['phone', u.phone]]
        .filter(Boolean).map(([ic, v]) => `<li>${pIcon(ic)}<span>${esc(v)}</span></li>`).join('');
    document.title = `${u.name || 'Profil'} - Pratinjau Profil - JobHarbour`;

    const main = [];
    if (String(u.bio || '').trim()) main.push(card('user', 'Ringkasan', `<p class="m-0 text-[.9375rem] leading-relaxed whitespace-pre-line">${esc(u.bio.trim())}</p>`));
    if (d.experiences.length) {
        main.push(card('briefcase', 'Pengalaman', `<ul class="pf-tl">${d.experiences.map((x) => {
            const b = toBullets(x.description);
            const long = duration(x.start_date, x.is_current ? null : x.end_date);
            return `<li class="pf-tl-item${x.is_current ? ' is-current' : ''}" style="grid-template-columns:22px minmax(0,1fr)"><span class="pf-tl-dot" aria-hidden="true"></span><div class="min-w-0">
                <h3 class="pf-item-title">${esc(x.title)}</h3><p class="pf-item-sub">${esc([x.company, x.location].filter(Boolean).join(' · '))}</p>
                <div class="pf-item-meta"><span>${pIcon('calendar', 'w-3.5 h-3.5')}${esc(`${formatMonth(x.start_date)} - ${x.is_current ? 'Sekarang' : formatMonth(x.end_date)}`)}${long ? ` · ${esc(long)}` : ''}</span>${EMPLOYMENT[x.employment_type] ? `<span class="ap-badge ap-badge-info">${esc(EMPLOYMENT[x.employment_type])}</span>` : ''}</div>
                ${b.length ? `<ul class="pf-item-body">${b.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</div></li>`;
        }).join('')}</ul>`));
    }
    if (d.educations.length) {
        main.push(card('cap', 'Pendidikan', `<div class="pf-list">${d.educations.map((x) => `<article class="pf-item" style="grid-template-columns:44px minmax(0,1fr)"><span class="pf-item-ic">${pIcon('cap')}</span><div class="min-w-0">
            <h3 class="pf-item-title">${esc(x.institution)}</h3><p class="pf-item-sub">${esc([x.degree, x.field_of_study].filter(Boolean).join(' · '))}</p>
            <div class="pf-item-meta">${x.start_year || x.end_year ? `<span>${esc(x.start_year ? `${x.start_year} - ${x.end_year || 'Sekarang'}` : `Lulus ${x.end_year}`)}</span>` : ''}${x.grade ? `<span>Nilai ${esc(x.grade)}</span>` : ''}</div></div></article>`).join('')}</div>`));
    }
    if (d.achievements.length) {
        main.push(card('award', 'Sertifikat dan Prestasi', `<div class="pf-list">${d.achievements.map((x) => {
            const url = safeUrl(x.url);
            return `<article class="pf-item" style="grid-template-columns:44px minmax(0,1fr)"><span class="pf-item-ic">${pIcon('award')}</span><div class="min-w-0">
                <h3 class="pf-item-title">${esc(x.title)}</h3><div class="pf-item-meta"><span class="ap-badge ap-badge-mute">${esc(KINDS[x.kind] || x.kind)}</span>${x.issuer ? `<span>${esc(x.issuer)}</span>` : ''}${x.date ? `<span>${esc(formatMonth(x.date))}</span>` : ''}</div>
                ${url ? `<a class="pf-link-host mt-2" href="${esc(url)}" target="_blank" rel="noopener noreferrer"><span>Lihat bukti</span>${pIcon('ext')}</a>` : ''}</div></article>`;
        }).join('')}</div>`));
    }

    const side = [];
    const skills = skillList(u.skills);
    if (skills.length) side.push(card('layers', 'Skill', `<ul class="pf-chips">${skills.map((s) => `<li class="pf-chip" style="padding-right:14px;animation:none">${esc(s)}</li>`).join('')}</ul>`));
    if (d.links.length) {
        side.push(card('link', 'Tautan', `<div class="pf-list">${d.links.map((x) => {
            const url = safeUrl(x.url);
            return url ? `<a class="pf-item" style="grid-template-columns:44px minmax(0,1fr);text-decoration:none" href="${esc(url)}" target="_blank" rel="noopener noreferrer"><span class="pf-item-ic">${pIcon(LINK_ICON[x.label] || 'link')}</span><div class="min-w-0"><b class="pf-item-title block">${esc(LINKS[x.label] || x.label)}</b><span class="pf-link-host"><span>${esc(urlHost(url))}</span>${pIcon('ext')}</span></div></a>` : '';
        }).join('')}</div>`));
    }

    el('pv-main').innerHTML = main.join('') || `<div class="pf-empty">${pIcon('user')}<span>Profilmu masih kosong.</span><a class="ap-btn ap-btn-primary ap-btn-sm" href="/profile">Lengkapi profil</a></div>`;
    el('pv-side').innerHTML = side.join('');
}

async function init() {
    const user = JH.requireAuth('applicant');
    if (!user) return;
    document.querySelectorAll('[data-pi]').forEach((n) => { n.innerHTML = pIcon(n.dataset.pi); });
    try {
        const [me, ...lists] = await Promise.all([auth.me(), ...SECTIONS.map((s) => profile.sections.list(s))]);
        const d = {};
        SECTIONS.forEach((s, i) => { d[s] = lists[i].data || []; });
        render(me, d);
    } catch (err) {
        console.error(err);
        el('pv-name').textContent = user.name || 'Profil';
        el('pv-body').hidden = true;
        const box = el('pv-state');
        box.hidden = false;
        box.innerHTML = `<div class="ap-alert" role="alert">${pIcon('alert')}<span>Data profil gagal dimuat. Muat ulang halaman untuk mencoba lagi.</span></div>`;
    }
    el('pv-root').setAttribute('aria-busy', 'false');
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
