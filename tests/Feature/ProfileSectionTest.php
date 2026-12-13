<?php

namespace Tests\Feature;

use App\Models\Experience;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/**
 * Bagian profil profesional pelamar: pengalaman, pendidikan, tautan, prestasi.
 */
class ProfileSectionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['andi@test.com' => 'applicant', 'budi@test.com' => 'applicant', 'rec@test.com' => 'recruiter'] as $email => $role) {
            User::create(['name' => 'User Test', 'email' => $email, 'password' => Hash::make('secret123'), 'role' => $role]);
        }
    }

    private function auth(string $email): array
    {
        $token = $this->postJson('/api/auth/login', ['email' => $email, 'password' => 'secret123'])->json('data.token');

        return ['Authorization' => "Bearer {$token}"];
    }

    public function test_applicant_manages_experience_lifecycle(): void
    {
        $h = $this->auth('andi@test.com');

        $id = $this->withHeaders($h)->postJson('/api/profile/experiences', [
            'title' => 'Backend Developer Intern', 'company' => 'PT Uji', 'employment_type' => 'internship',
            'start_date' => '2025-02', 'end_date' => '2025-07', 'description' => 'Membangun REST API.',
        ])->assertStatus(201)->assertJsonPath('data.is_current', false)->assertJsonMissingPath('data.user_id')->json('data.id');

        // Masih berlangsung: tanggal selesai dikosongkan walau dikirim
        $this->withHeaders($h)->putJson("/api/profile/experiences/{$id}", [
            'title' => 'Backend Developer', 'company' => 'PT Uji', 'start_date' => '2025-02', 'is_current' => true, 'end_date' => '2025-07',
        ])->assertStatus(200)->assertJsonPath('data.is_current', true)->assertJsonPath('data.end_date', null);

        $this->withHeaders($h)->getJson('/api/profile/experiences')->assertStatus(200)->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Backend Developer');

        $this->withHeaders($h)->deleteJson("/api/profile/experiences/{$id}")->assertStatus(200);
        $this->withHeaders($h)->getJson('/api/profile/experiences')->assertJsonCount(0, 'data');
    }

    public function test_validation_rules_per_section(): void
    {
        $h = $this->auth('andi@test.com');

        $this->withHeaders($h)->postJson('/api/profile/experiences', ['title' => 'X', 'company' => 'Y', 'start_date' => '2025-05', 'end_date' => '2025-01'])
            ->assertStatus(422)->assertJsonStructure(['errors' => ['end_date']]);
        $this->withHeaders($h)->postJson('/api/profile/experiences', ['title' => 'X', 'company' => 'Y', 'start_date' => '2025-05'])
            ->assertStatus(422)->assertJsonStructure(['errors' => ['end_date']]);
        $this->withHeaders($h)->postJson('/api/profile/educations', ['institution' => 'UHN', 'degree' => 'S9'])
            ->assertStatus(422)->assertJsonStructure(['errors' => ['degree']]);
        $this->withHeaders($h)->postJson('/api/profile/educations', ['institution' => 'UHN', 'degree' => 'S1', 'start_year' => 2023, 'end_year' => 2020])
            ->assertStatus(422)->assertJsonStructure(['errors' => ['end_year']]);
        $this->withHeaders($h)->postJson('/api/profile/links', ['label' => 'github', 'url' => 'javascript:alert(1)'])
            ->assertStatus(422)->assertJsonStructure(['errors' => ['url']]);

        $this->withHeaders($h)->postJson('/api/profile/educations', ['institution' => 'Universitas Harkat Negeri', 'degree' => 'S1', 'field_of_study' => 'Informatika', 'start_year' => 2023])->assertStatus(201);
        $this->withHeaders($h)->postJson('/api/profile/links', ['label' => 'github', 'url' => 'https://github.com/contoh'])->assertStatus(201);
        $this->withHeaders($h)->postJson('/api/profile/achievements', ['kind' => 'certification', 'title' => 'Dicoding Back-End', 'date' => '2025-09'])->assertStatus(201);
    }

    public function test_sections_are_private_to_owner(): void
    {
        $id = $this->withHeaders($this->auth('andi@test.com'))->postJson('/api/profile/links', ['label' => 'github', 'url' => 'https://github.com/andi'])->json('data.id');

        $budi = $this->auth('budi@test.com');
        $this->flushHeaders()->withHeaders($budi)->getJson('/api/profile/links')->assertJsonCount(0, 'data');
        $this->withHeaders($budi)->putJson("/api/profile/links/{$id}", ['label' => 'github', 'url' => 'https://github.com/budi'])->assertStatus(404);
        $this->withHeaders($budi)->deleteJson("/api/profile/links/{$id}")->assertStatus(404);
        $this->assertDatabaseHas('profile_links', ['id' => $id, 'url' => 'https://github.com/andi']);
    }

    public function test_requires_applicant_and_enforces_limit(): void
    {
        $this->getJson('/api/profile/experiences')->assertStatus(401);
        $this->withHeaders($this->auth('rec@test.com'))->getJson('/api/profile/experiences')->assertStatus(403);
        $this->flushHeaders()->withHeaders($this->auth('andi@test.com'))->getJson('/api/profile/hobbies')->assertStatus(404);

        $andi = User::where('email', 'andi@test.com')->first();
        for ($i = 0; $i < 20; $i++) {
            Experience::create(['user_id' => $andi->id, 'title' => "Posisi {$i}", 'company' => 'PT', 'start_date' => '2024-01', 'end_date' => '2024-02']);
        }
        $this->postJson('/api/profile/experiences', ['title' => 'Lagi', 'company' => 'PT', 'start_date' => '2024-01', 'is_current' => true])
            ->assertStatus(422)->assertJsonPath('error_code', 'SECTION_LIMIT_REACHED');
    }
}
