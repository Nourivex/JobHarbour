// Logika halaman Profil (resources/js/profile-ui.js). Jalankan: npm run test:js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    completion, duration, headline, recommendSkills, skillCatalog, fileSize, safeUrl, urlHost, formatMonth, skillList,
} from '../../resources/js/profile-ui.js';

const user = { phone: '0812', location: 'Bandung', bio: 'Backend developer yang fokus pada REST API.', skills: ['PHP', 'Laravel', { name: 'MySQL' }] };
const data = { experiences: [{ id: 1 }], educations: [{ id: 1 }], links: [{ id: 1 }] };

test('kelengkapan 100% hanya bila semua isi utama ada', () => {
    const r = completion({ user, data, cvs: [{ id: 1 }] });
    assert.equal(r.done, 7);
    assert.equal(r.pct, 100);
});

test('kelengkapan menghitung yang kosong sebagai belum', () => {
    const r = completion({ user: { ...user, bio: 'pendek' }, data: { ...data, links: [] }, cvs: [] });
    assert.equal(r.done, 4);
    assert.equal(r.pct, 57);
    assert.deepEqual(r.checks.filter((c) => !c.ok).map((c) => c.key), ['bio', 'links', 'cv']);
});

test('data yang gagal dimuat membuat persentase tidak ditampilkan', () => {
    assert.equal(completion({ user, data, errors: { links: true }, cvs: [] }).pct, null);
    assert.equal(completion({ user, data, cvError: true }).pct, null);
});

test('lama bekerja menghitung bulan awal dan akhir', () => {
    assert.equal(duration('2025-02', '2025-02'), '1 bulan');
    assert.equal(duration('2024-01', '2024-12'), '1 tahun');
    assert.equal(duration('2025-02', null, new Date(2026, 11, 8)), '1 tahun 11 bulan');
    assert.equal(duration('2025-06', '2025-01'), '');
    assert.equal(duration('', '2025-01'), '');
});

test('headline memakai pengalaman yang berjalan, lalu yang paling baru', () => {
    assert.equal(headline([]), '');
    assert.equal(headline([{ title: 'A', end_date: '2023-01' }, { title: 'B', is_current: true }]), 'B');
    assert.equal(headline([{ title: 'Lama', end_date: '2022-05' }, { title: 'Baru', end_date: '2024-03' }]), 'Baru');
});

test('tautan hanya http atau https', () => {
    assert.equal(safeUrl('javascript:alert(1)'), '');
    assert.equal(safeUrl('https://github.com/x'), 'https://github.com/x');
    assert.equal(urlHost('https://www.github.com/x/'), 'github.com/x');
});

const jobs = [
    { id: 1, requirements: [{ name: 'Docker' }, { name: 'PHP' }, { name: 'Git' }] },
    { id: 2, requirements: [{ name: 'Docker' }, { name: 'Laravel' }] },
];

test('rekomendasi skill dari lowongan, tanpa skill yang sudah dimiliki', () => {
    const r = recommendSkills({ skills: ['php', 'Laravel'], jobs });
    assert.deepEqual(r.map((x) => [x.name, x.count]), [['Docker', 2], ['Git', 1]]);
    assert.equal(r[0].gain, null);
});

test('rekomendasi memakai fungsi skor yang disuntikkan', () => {
    const score = (skills, reqs) => Math.round((reqs.filter((q) => skills.includes(q.name)).length / reqs.length) * 100);
    const r = recommendSkills({ skills: [], jobs: [jobs[1]], score, limit: 1 });
    assert.deepEqual(r, [{ name: 'Docker', count: 1, gain: 50 }]);
});

test('katalog skill urut dari yang paling sering dan tanpa duplikat', () => {
    assert.deepEqual(skillCatalog(jobs), ['Docker', 'Git', 'Laravel', 'PHP']);
});

test('format kecil lainnya', () => {
    assert.equal(fileSize(192), '1 KB');
    assert.equal(fileSize(1.5 * 1024 * 1024), '1,5 MB');
    assert.equal(formatMonth('2025-02'), 'Feb 2025');
    assert.deepEqual(skillList(['A', { name: 'B' }, '', null]), ['A', 'B']);
});
