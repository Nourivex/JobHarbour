/**
 * Logika halaman Lamaran (/my-dock) yang tidak menyentuh DOM, supaya bisa diuji di Node.
 * Semua status diturunkan dari data backend (pipeline_timeline); tidak ada tahap atau tanggal yang dikarang.
 */

/** Tahapan pipeline JobHarbour (sama untuk semua perusahaan, mengikuti PipelineController). */
export const STAGES = ['screening', 'assessment', 'interview', 'offering'];

export const stagesOf = (a) => (Array.isArray(a?.pipeline_timeline?.stages) ? a.pipeline_timeline.stages : []);
export const currentStage = (a) => String(a?.pipeline_timeline?.current_stage || a?.status || 'screening').toLowerCase();
export const lastStage = (a) => { const s = stagesOf(a); return s[s.length - 1] || null; };
export const isCanceled = (a) => a?.status === 'canceled' || currentStage(a) === 'canceled';
export const isRejected = (a) => a?.status === 'rejected' || currentStage(a) === 'rejected';
export const isHired = (a) => { const l = lastStage(a); return currentStage(a) === 'offering' && l?.stage === 'offering' && l?.status === 'passed'; };
export const isOffer = (a) => currentStage(a) === 'offering' && !isHired(a) && !isRejected(a) && !isCanceled(a);
export const isDone = (a) => isCanceled(a) || isRejected(a) || isHired(a);
export const updatedAt = (a) => a?.pipeline_timeline?.updated_at || a?.updated_at || a?.created_at;
export const canCancel = (a) => ['submitted', 'screening'].includes(a?.status) && !isDone(a);

/**
 * Kelompok untuk ringkasan dan saringan: berjalan, penawaran, ditolak, selesai (diterima atau dibatalkan).
 */
export function category(a) {
    if (isRejected(a)) return 'rejected';
    if (isHired(a) || isCanceled(a)) return 'done';
    if (isOffer(a)) return 'offer';
    return 'run';
}

/** Tahap tempat lamaran berhenti saat ditolak: entri sebelum entri "rejected". */
export function rejection(a) {
    const s = stagesOf(a);
    let i = -1;
    for (let k = s.length - 1; k >= 0; k--) { if (s[k].stage === 'rejected') { i = k; break; } }
    const entry = i >= 0 ? s[i] : null;
    const before = i > 0 ? s[i - 1].stage : 'screening';
    return {
        stoppedAt: STAGES.includes(before) ? before : 'screening',
        at: entry?.entered_at || a?.updated_at || null,
        notes: String(entry?.notes || '').trim(),
    };
}

export function latestSchedule(a) {
    const s = stagesOf(a);
    for (let i = s.length - 1; i >= 0; i--) if (s[i].stage === 'interview' && s[i].interview_schedule) return s[i].interview_schedule;
    return null;
}

/**
 * Keadaan setiap tahap untuk stepper dan linimasa:
 * done (lolos), current (sedang berjalan), rejected (berhenti di sini), skipped (tidak dijalani), todo (belum dimulai).
 */
export function stageSteps(a) {
    const s = stagesOf(a);
    const rej = isRejected(a);
    const can = isCanceled(a);
    const stopped = rej ? rejection(a).stoppedAt : null;
    const cur = currentStage(a);
    return STAGES.map((key) => {
        const entry = [...s].reverse().find((x) => x.stage === key) || null;
        let state = rej || can ? 'skipped' : 'todo';
        if (entry) {
            if (stopped === key || entry.status === 'rejected') state = 'rejected';
            else if (entry.status === 'passed') state = 'done';
            else if (can) state = 'skipped';
            else state = 'current';
        }
        // Data lama: tahap terakhir sebelum penolakan bisa tercatat "passed" sebelum perbaikan pipeline
        if (stopped === key) state = 'rejected';
        if (!entry && !rej && !can && key === cur) state = 'current';
        return { key, state, entry };
    });
}

/** Posisi lamaran di pipeline, misalnya { index: 2, total: 4, stage: 'assessment' }. */
export function progress(a) {
    const steps = stageSteps(a);
    const total = STAGES.length;
    if (isRejected(a)) {
        const at = rejection(a).stoppedAt;
        return { index: STAGES.indexOf(at) + 1, total, stage: at, kind: 'rejected' };
    }
    if (isHired(a)) return { index: total, total, stage: 'offering', kind: 'hired' };
    if (isCanceled(a)) {
        const reached = steps.filter((x) => x.entry).pop();
        return { index: reached ? STAGES.indexOf(reached.key) + 1 : 1, total, stage: reached?.key || 'screening', kind: 'canceled' };
    }
    const cur = STAGES.includes(currentStage(a)) ? currentStage(a) : 'screening';
    return { index: STAGES.indexOf(cur) + 1, total, stage: cur, kind: 'running' };
}

/**
 * Isi lowongan untuk detail lamaran: salinan saat melamar bila ada, selain itu data lowongan saat ini.
 * `historical` menandai sumbernya agar tampilan bisa jujur tentang keterbatasan data lama.
 */
export function jobInfo(a) {
    const live = a?.job_vacancy || {};
    const snap = a?.job_snapshot && typeof a.job_snapshot === 'object' ? a.job_snapshot : null;
    const pick = (k) => (snap && snap[k] !== undefined && snap[k] !== null ? snap[k] : live[k]);
    return {
        id: live.id ?? a?.job_vacancy_id ?? null,
        title: pick('title') || '',
        company: pick('company') || '',
        description: pick('description') || '',
        location: pick('location') || '',
        employment_type: pick('employment_type') || '',
        salary_min: pick('salary_min') || null,
        salary_max: pick('salary_max') || null,
        requirements: Array.isArray(pick('requirements')) ? pick('requirements') : [],
        expires_at: pick('expires_at') || null,
        posted_at: snap?.posted_at || live.published_at || live.created_at || null,
        source_url: live.source_url || live.application_url || null,
        historical: !!snap,
        captured_at: snap?.captured_at || null,
    };
}

/** Nama skill dari syarat lowongan (format { skill, weight, level } atau string). */
export function requirementSkills(requirements) {
    return (Array.isArray(requirements) ? requirements : [])
        .map((r) => (typeof r === 'string' ? { name: r, level: null } : { name: r?.skill || r?.name || '', level: r?.level || null }))
        .filter((r) => r.name);
}

/**
 * Memecah deskripsi teks bebas menjadi blok paragraf, daftar, dan judul pendek.
 * Tidak menebak isi: baris diawali "-", "*", "•", atau "1." menjadi butir; baris pendek diakhiri ":" menjadi judul.
 */
export function descriptionBlocks(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let para = [];
    let list = null;
    const flushPara = () => { if (para.length) { blocks.push({ type: 'p', text: para.join(' ') }); para = []; } };
    const flushList = () => { if (list) { blocks.push(list); list = null; } };
    lines.forEach((raw) => {
        const line = raw.trim();
        if (!line) { flushPara(); flushList(); return; }
        const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
        if (bullet) {
            flushPara();
            if (!list) list = { type: 'ul', items: [] };
            list.items.push(bullet[1]);
            return;
        }
        if (/^[^.!?]{2,60}:$/.test(line)) { flushPara(); flushList(); blocks.push({ type: 'h', text: line.slice(0, -1) }); return; }
        flushList();
        para.push(line);
    });
    flushPara();
    flushList();
    return blocks;
}

/** Blok deskripsi dikelompokkan per judul (Tanggung Jawab, Kualifikasi, ...). Bagian pertama boleh tanpa judul. */
export function descriptionSections(text) {
    const groups = [];
    descriptionBlocks(text).forEach((b) => {
        if (b.type === 'h' || !groups.length) groups.push({ title: b.type === 'h' ? b.text : null, items: [] });
        if (b.type !== 'h') groups[groups.length - 1].items.push(b);
    });
    return groups;
}

/** Nama ikon untuk judul bagian deskripsi, ditentukan dari teks judul yang ditulis recruiter. */
const SECTION_ICON = [
    [/tanggung jawab|tugas|job ?desc|pekerjaan/i, 'clipboard'],
    [/kualifikasi|persyaratan|syarat|kriteria|requirement/i, 'award'],
    [/benefit|fasilitas|keuntungan|yang kamu dapat|kompensasi/i, 'gift'],
    [/skill|keahlian|kemampuan/i, 'layers'],
    [/tentang|profil|tujuan/i, 'target'],
];
export const sectionIconName = (title) => SECTION_ICON.find(([re]) => re.test(String(title || '')))?.[1] || null;

export const KIND_LABELS = {
    interview: 'Undangan wawancara',
    document_request: 'Permintaan dokumen',
    offer: 'Penawaran kerja',
    question: 'Pertanyaan',
};

/** Kunci tanggal lokal (YYYY-MM-DD) untuk pemisah hari di percakapan. */
export function dayKey(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Gabungkan pesan baru ke daftar tanpa duplikat, urut menurut id. */
export function mergeMessages(list, incoming) {
    const map = new Map((list || []).map((m) => [m.id, m]));
    (incoming || []).forEach((m) => map.set(m.id, m));
    return [...map.values()].sort((x, y) => x.id - y.id);
}

/** Inisial perusahaan untuk logo pengganti, maksimal dua huruf, tanpa kata "PT", "CV", "Tbk". */
export function companyInitials(name) {
    const words = String(name || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/)
        .filter((w) => w && !/^(pt|cv|tbk|ud|persero)$/i.test(w));
    return (words.slice(0, 2).map((w) => w[0]).join('') || '?').toUpperCase();
}
