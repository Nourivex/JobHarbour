// Logika halaman Lamaran (resources/js/dock-ui.js). Jalankan: npm run test:js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    category, stageSteps, progress, rejection, jobInfo, requirementSkills, descriptionBlocks, mergeMessages, companyInitials, dayKey,
} from '../../resources/js/dock-ui.js';

const app = (current, stages, extra = {}) => ({ status: current, pipeline_timeline: { current_stage: current, stages }, ...extra });
const st = (stage, status) => ({ stage, status, entered_at: '2026-11-01T08:00:00Z', completed_at: status === 'in_progress' ? null : '2026-11-02T08:00:00Z' });

test('kelompok lamaran: berjalan, penawaran, ditolak, selesai', () => {
    assert.equal(category(app('screening', [st('screening', 'in_progress')])), 'run');
    assert.equal(category(app('offering', [st('screening', 'passed'), st('offering', 'in_progress')])), 'offer');
    assert.equal(category(app('offering', [st('screening', 'passed'), st('offering', 'passed')])), 'done');
    assert.equal(category(app('rejected', [st('screening', 'rejected'), st('rejected', 'rejected')])), 'rejected');
    assert.equal(category({ status: 'canceled', pipeline_timeline: { current_stage: 'screening', stages: [] } }), 'done');
});

test('tahap yang ditolak tidak ditandai lolos, tahap setelahnya tidak dijalani', () => {
    const a = app('rejected', [st('screening', 'passed'), st('assessment', 'rejected'), st('rejected', 'rejected')]);
    assert.deepEqual(stageSteps(a).map((s) => s.state), ['done', 'rejected', 'skipped', 'skipped']);
    assert.equal(rejection(a).stoppedAt, 'assessment');
    assert.deepEqual(progress(a), { index: 2, total: 4, stage: 'assessment', kind: 'rejected' });
});

test('data lama: tahap sebelum penolakan tercatat passed tetap ditampilkan berhenti', () => {
    const a = app('rejected', [st('screening', 'passed'), st('interview', 'passed'), st('rejected', 'rejected')]);
    assert.equal(stageSteps(a)[2].state, 'rejected');
});

test('posisi tahap untuk lamaran berjalan', () => {
    const a = app('interview', [st('screening', 'passed'), st('assessment', 'passed'), st('interview', 'in_progress')]);
    assert.deepEqual(stageSteps(a).map((s) => s.state), ['done', 'done', 'current', 'todo']);
    assert.equal(progress(a).index, 3);
});

test('isi lowongan memakai salinan saat melamar bila ada', () => {
    const live = { id: 4, title: 'Judul Baru', description: 'Baru', company: 'PT A' };
    const withSnap = jobInfo({ job_vacancy: live, job_snapshot: { title: 'Judul Lama', description: 'Lama', captured_at: '2026-11-01' } });
    assert.equal(withSnap.title, 'Judul Lama');
    assert.equal(withSnap.company, 'PT A');
    assert.equal(withSnap.historical, true);
    assert.equal(jobInfo({ job_vacancy: live }).historical, false);
});

test('syarat skill dari format objek maupun teks', () => {
    assert.deepEqual(requirementSkills([{ skill: 'PHP', level: 'required' }, 'Docker', { name: '' }]), [
        { name: 'PHP', level: 'required' }, { name: 'Docker', level: null },
    ]);
});

test('deskripsi dipecah tanpa mengarang isi', () => {
    const blocks = descriptionBlocks('Kami mencari engineer.\nBekerja di tim kecil.\n\nTanggung jawab:\n- Membangun API\n- Menulis tes\n\n1. Satu');
    assert.deepEqual(blocks, [
        { type: 'p', text: 'Kami mencari engineer. Bekerja di tim kecil.' },
        { type: 'h', text: 'Tanggung jawab' },
        { type: 'ul', items: ['Membangun API', 'Menulis tes'] },
        { type: 'ul', items: ['Satu'] },
    ]);
    assert.deepEqual(descriptionBlocks(''), []);
});

test('pesan digabung tanpa duplikat dan urut menurut id', () => {
    const merged = mergeMessages([{ id: 2, body: 'b' }, { id: 1, body: 'a' }], [{ id: 2, body: 'b2' }, { id: 3, body: 'c' }]);
    assert.deepEqual(merged.map((m) => [m.id, m.body]), [[1, 'a'], [2, 'b2'], [3, 'c']]);
});

test('inisial perusahaan dan kunci hari', () => {
    assert.equal(companyInitials('PT Teknologi Maju Bahari'), 'TM');
    assert.equal(companyInitials(''), '?');
    assert.match(dayKey('2026-11-02T10:24:00'), /^2026-11-02$/);
    assert.equal(dayKey('bukan tanggal'), '');
});
