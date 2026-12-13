<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\JobVacancy;
use App\Models\SavedJob;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/**
 * Lowongan tersimpan pelamar: simpan, daftar, hapus, kepemilikan, dan lowongan yang tidak lagi publik.
 */
class SavedJobTest extends TestCase
{
    use RefreshDatabase;

    protected User $recruiter;

    protected JobVacancy $job;

    protected function setUp(): void
    {
        parent::setUp();
        $this->recruiter = $this->makeUser('recruiter@test.com', 'recruiter');
        $this->makeUser('andi@test.com', 'applicant');
        $this->makeUser('budi@test.com', 'applicant');
        $this->job = $this->makeJob('Backend Engineer');
    }

    private function makeUser(string $email, string $role): User
    {
        return User::create(['name' => ucfirst($role).' Test', 'email' => $email, 'password' => Hash::make('secret123'), 'role' => $role]);
    }

    private function makeJob(string $title, array $extra = []): JobVacancy
    {
        return JobVacancy::create(array_merge([
            'title' => $title, 'company' => 'PT Uji', 'description' => 'Deskripsi.', 'location' => 'Tegal',
            'requirements' => [['skill' => 'PHP', 'level' => 'required', 'weight' => 3]],
            'status' => 'open', 'posted_by' => $this->recruiter->id, 'is_demo' => false,
        ], $extra));
    }

    private function auth(string $email): array
    {
        $token = $this->postJson('/api/auth/login', ['email' => $email, 'password' => 'secret123'])->json('data.token');

        return ['Authorization' => "Bearer {$token}"];
    }

    public function test_applicant_saves_lists_and_removes_job(): void
    {
        $headers = $this->auth('andi@test.com');

        $this->withHeaders($headers)->postJson('/api/saved-jobs', ['job_id' => $this->job->id])
            ->assertStatus(201)->assertJsonPath('data.job_id', $this->job->id);

        // Menyimpan ulang tidak membuat data ganda
        $this->withHeaders($headers)->postJson('/api/saved-jobs', ['job_id' => $this->job->id])->assertStatus(200);
        $this->assertSame(1, SavedJob::count());

        $this->withHeaders($headers)->getJson('/api/saved-jobs')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.available', true)
            ->assertJsonPath('data.0.job.title', 'Backend Engineer');

        $this->withHeaders($headers)->deleteJson("/api/saved-jobs/{$this->job->id}")->assertStatus(200);
        $this->withHeaders($headers)->deleteJson("/api/saved-jobs/{$this->job->id}")->assertStatus(404);
        $this->withHeaders($headers)->getJson('/api/saved-jobs')->assertJsonCount(0, 'data');
    }

    public function test_job_responses_carry_company_logo_of_the_posting_recruiter(): void
    {
        $company = Company::create(['owner_id' => $this->recruiter->id, 'name' => 'PT Uji', 'logo_path' => 'company-logos/1/logo.png']);
        $orphan = $this->makeJob('Lowongan Tanpa Recruiter', ['posted_by' => null]);
        $logo = "/api/companies/{$company->id}/logo?v=".$company->updated_at->timestamp;

        $list = collect($this->getJson('/api/jobs?per_page=50')->assertStatus(200)->json('data'))->keyBy('id');
        $this->assertSame($logo, $list[$this->job->id]['company_logo_url']);
        $this->assertArrayHasKey('company_logo_url', $list[$orphan->id]);
        $this->assertNull($list[$orphan->id]['company_logo_url']);

        $this->getJson("/api/jobs/{$this->job->id}")->assertJsonPath('data.company_logo_url', $logo);

        $headers = $this->auth('andi@test.com');
        $this->withHeaders($headers)->postJson('/api/saved-jobs', ['job_id' => $this->job->id]);
        $this->withHeaders($headers)->getJson('/api/saved-jobs')->assertJsonPath('data.0.job.company_logo_url', $logo);
    }

    public function test_saved_jobs_are_private_to_their_owner(): void
    {
        $this->withHeaders($this->auth('andi@test.com'))->postJson('/api/saved-jobs', ['job_id' => $this->job->id])->assertStatus(201);

        $budi = $this->auth('budi@test.com');
        $this->flushHeaders()->withHeaders($budi)->getJson('/api/saved-jobs')->assertJsonCount(0, 'data');
        // Budi tidak bisa menghapus simpanan milik Andi
        $this->withHeaders($budi)->deleteJson("/api/saved-jobs/{$this->job->id}")->assertStatus(404);
        $this->assertSame(1, SavedJob::count());
    }

    public function test_requires_applicant_login_and_valid_public_job(): void
    {
        $this->postJson('/api/saved-jobs', ['job_id' => $this->job->id])->assertStatus(401);
        $this->withHeaders($this->auth('recruiter@test.com'))->getJson('/api/saved-jobs')->assertStatus(403);

        $headers = $this->auth('andi@test.com');
        $this->flushHeaders()->withHeaders($headers)->postJson('/api/saved-jobs', [])->assertStatus(422);
        $this->withHeaders($headers)->postJson('/api/saved-jobs', ['job_id' => 99999])->assertStatus(404);

        $draft = $this->makeJob('Draft', ['status' => 'draft']);
        $this->withHeaders($headers)->postJson('/api/saved-jobs', ['job_id' => $draft->id])->assertStatus(404);
    }

    public function test_job_that_is_no_longer_public_is_marked_unavailable(): void
    {
        $headers = $this->auth('andi@test.com');
        $this->withHeaders($headers)->postJson('/api/saved-jobs', ['job_id' => $this->job->id])->assertStatus(201);

        $this->job->forceFill(['moderation_status' => 'removed'])->save();

        $this->withHeaders($headers)->getJson('/api/saved-jobs')
            ->assertJsonPath('data.0.available', false)
            ->assertJsonPath('data.0.job.title', 'Backend Engineer')
            ->assertJsonMissingPath('data.0.job.description');
    }
}
