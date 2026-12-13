<?php

namespace Tests\Feature;

use App\Models\JobVacancy;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/**
 * Navigasi tiga menu Portal Pelamar: rute tetap tersedia dan menu aktif sesuai halaman.
 * Halaman dirender di server, jadi penanda aria-current bisa diperiksa langsung dari HTML.
 */
class ApplicantNavigationTest extends TestCase
{
    use RefreshDatabase;

    private function job(): JobVacancy
    {
        $recruiter = User::create([
            'name' => 'Recruiter Test',
            'email' => 'recruiter@test.com',
            'password' => Hash::make('secret123'),
            'role' => 'recruiter',
        ]);

        return JobVacancy::create([
            'title' => 'Backend Engineer',
            'company' => 'PT Maju Jaya',
            'description' => 'Membangun REST API.',
            'location' => 'Tegal',
            'requirements' => [['skill' => 'PHP', 'weight' => 3, 'level' => 'required']],
            'status' => 'open',
            'posted_by' => $recruiter->id,
        ]);
    }

    /** Teks menu yang ditandai aria-current="page" di navigasi desktop. */
    private function activeMenus(string $html): array
    {
        preg_match_all('/<a href="[^"]*"[^>]*class="nav-link"[^>]*aria-current="page"[^>]*>([^<]+)<\/a>/', $html, $m);

        return array_map('trim', $m[1]);
    }

    public function test_lamaran_route_my_dock_is_still_available(): void
    {
        $this->get('/my-dock')->assertStatus(200)->assertSee('Lamaran');
    }

    public function test_lowongan_menu_is_active_on_catalog_job_detail_and_apply(): void
    {
        $job = $this->job();

        foreach (['/catalog', "/jobs/{$job->id}", "/apply?job={$job->id}"] as $url) {
            $html = $this->get($url)->assertStatus(200)->getContent();
            $this->assertSame(['Lowongan'], $this->activeMenus($html), "Menu aktif salah di {$url}");
        }
    }

    public function test_lamaran_and_profil_menus_are_active_on_their_pages(): void
    {
        $this->assertSame(['Lamaran'], $this->activeMenus($this->get('/my-dock')->getContent()));
        $this->assertSame(['Profil'], $this->activeMenus($this->get('/profile')->getContent()));
    }

    public function test_applicant_navigation_has_three_menus_and_hides_cara_kerja_after_login(): void
    {
        $html = $this->get('/catalog')->getContent();

        $this->assertStringContainsString('href="/my-dock" data-jh-role-applicant', $html);
        $this->assertStringContainsString('href="/profile" data-jh-role-applicant', $html);
        // "Cara Kerja" hanya untuk tamu (disembunyikan oleh app.js setelah login)
        $this->assertMatchesRegularExpression('/<a href="\/#cara-kerja" data-jh-guest-only class="nav-link">/', $html);
    }
}
