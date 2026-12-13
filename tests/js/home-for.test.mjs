// Tujuan setelah login per peran (homeFor). Jalankan: npm run test:js
import { test } from 'node:test';
import assert from 'node:assert/strict';

// api.js mendaftarkan window.JH saat dimuat; cukup objek kosong di Node
globalThis.window = {};
const { homeFor } = await import('../../resources/js/api.js');

test('pelamar diarahkan ke Lowongan (/catalog)', () => {
    assert.equal(homeFor({ role: 'applicant' }), '/catalog');
});

test('recruiter tetap diarahkan ke /recruiter', () => {
    assert.equal(homeFor({ role: 'recruiter' }), '/recruiter');
});

test('admin tetap diarahkan ke /admin', () => {
    assert.equal(homeFor({ role: 'admin' }), '/admin');
});

test('tanpa sesi diarahkan ke katalog', () => {
    assert.equal(homeFor(null), '/catalog');
});
