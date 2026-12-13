// Penyusun CV ATS (resources/js/cv-ats.js). Jalankan: npm run test:js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCvHtml, cvChecks, toBullets, formatMonth, availableSections } from '../../resources/js/cv-ats.js';

const full = {
    user: { name: 'Andi Pratama', email: 'andi@contoh.id', phone: '0812', location: 'Tegal', bio: 'Backend developer yang fokus pada REST API dan Laravel.', skills: ['PHP', 'Laravel', { name: 'MySQL' }] },
    experiences: [{ title: 'Backend Intern', company: 'PT Uji', employment_type: 'internship', start_date: '2025-02', end_date: null, is_current: true, description: '- Membangun API\n* Menulis test' }],
    educations: [{ institution: 'Universitas Harkat Negeri', degree: 'S1', field_of_study: 'Informatika', start_year: 2023, end_year: null }],
    achievements: [],
    links: [{ label: 'github', url: 'https://github.com/andi/' }, { label: 'other', url: 'javascript:alert(1)' }],
};

test('bagian kosong tidak ditampilkan dan tidak ada data karangan', () => {
    const html = buildCvHtml(full);
    assert.match(html, /<h2>Pengalaman<\/h2>/);
    assert.doesNotMatch(html, /Sertifikat dan Prestasi/);
    assert.equal(availableSections(full).achievements, false);
});

test('satu kolom tanpa tabel, gambar, atau ikon', () => {
    const html = buildCvHtml(full);
    assert.doesNotMatch(html, /<(table|img|svg)\b/);
});

test('tanggal konsisten dan pengalaman berjalan tertulis Sekarang', () => {
    assert.equal(formatMonth('2025-02'), 'Feb 2025');
    assert.match(buildCvHtml(full), /Feb 2025 - Sekarang/);
});

test('uraian jadi poin tanpa tanda ganda', () => {
    assert.deepEqual(toBullets('- Membangun API\n* Menulis test\n\n'), ['Membangun API', 'Menulis test']);
});

test('isi di-escape dan tautan non-http dibuang', () => {
    const html = buildCvHtml({ ...full, user: { ...full.user, name: '<script>x</script>' } });
    assert.doesNotMatch(html, /<script>/);
    assert.doesNotMatch(html, /javascript:/);
    assert.match(html, /github\.com\/andi/);
});

test('bagian bisa dimatikan', () => {
    assert.doesNotMatch(buildCvHtml(full, { skills: false }), /<h2>Keahlian<\/h2>/);
});

test('pemeriksaan menandai uraian pengalaman yang kosong', () => {
    const data = { ...full, experiences: [{ ...full.experiences[0], description: '' }] };
    const check = cvChecks(data).find((c) => c.label.startsWith('Setiap pengalaman'));
    assert.equal(check.ok, false);
    assert.ok(cvChecks(full).every((c) => c.ok));
});
