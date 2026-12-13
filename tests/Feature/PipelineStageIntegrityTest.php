<?php

namespace Tests\Feature;

use App\Models\Application;
use App\Models\JobVacancy;
use App\Models\PipelineTimeline;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/**
 * Riwayat tahap seleksi harus mencerminkan keadaan sebenarnya:
 * kandidat yang ditolak tidak boleh terlihat lolos di tahap yang belum selesai.
 */
class PipelineStageIntegrityTest extends TestCase
{
    use RefreshDatabase;

    protected Application $application;

    protected function setUp(): void
    {
        parent::setUp();

        $recruiter = $this->makeUser('recruiter@test.com', 'recruiter');
        $applicant = $this->makeUser('pelamar@test.com', 'applicant');

        $job = JobVacancy::create([
            'title' => 'Backend Engineer',
            'company' => 'PT Maju Jaya',
            'description' => 'Membangun REST API.',
            'location' => 'Tegal',
            'requirements' => [['skill' => 'PHP', 'weight' => 3, 'level' => 'required']],
            'status' => 'open',
            'posted_by' => $recruiter->id,
        ]);

        $this->application = Application::create([
            'user_id' => $applicant->id,
            'job_vacancy_id' => $job->id,
            'match_score' => 40,
            'match_category' => 'under_qualified',
            'matched_skills' => [],
            'missing_skills' => ['PHP'],
            'status' => 'screening',
        ]);

        PipelineTimeline::create([
            'application_id' => $this->application->id,
            'current_stage' => 'screening',
            'stages' => [[
                'stage' => 'screening',
                'status' => 'in_progress',
                'entered_at' => now()->subDay()->toIso8601String(),
                'completed_at' => null,
                'notes' => null,
            ]],
        ]);
    }

    private function makeUser(string $email, string $role): User
    {
        return User::create([
            'name' => ucfirst($role).' Test',
            'email' => $email,
            'password' => Hash::make('secret123'),
            'role' => $role,
        ]);
    }

    private function recruiter(): array
    {
        $token = $this->postJson('/api/auth/login', ['email' => 'recruiter@test.com', 'password' => 'secret123'])->json('data.token');

        return ['Authorization' => "Bearer {$token}"];
    }

    private function move(array $payload)
    {
        return $this->withHeaders($this->recruiter())
            ->patchJson("/api/pipelines/{$this->application->id}/status", $payload);
    }

    private function stages(): array
    {
        return PipelineTimeline::where('application_id', $this->application->id)->first()->stages;
    }

    public function test_rejecting_marks_the_running_stage_as_rejected_not_passed(): void
    {
        $this->move(['stage' => 'rejected', 'notes' => 'Belum memenuhi syarat wajib PHP.'])->assertStatus(200);

        $stages = $this->stages();
        $this->assertSame('screening', $stages[0]['stage']);
        $this->assertSame('rejected', $stages[0]['status']);
        $this->assertNotNull($stages[0]['completed_at']);
        $this->assertSame('rejected', end($stages)['stage']);
        $this->assertSame('rejected', $this->application->fresh()->status);
    }

    public function test_moving_forward_still_marks_the_previous_stage_as_passed(): void
    {
        $this->move(['stage' => 'assessment'])->assertStatus(200);

        $stages = $this->stages();
        $this->assertSame('passed', $stages[0]['status']);
        $this->assertSame('assessment', $stages[1]['stage']);
        $this->assertSame('in_progress', $stages[1]['status']);
    }

    public function test_rejection_after_progress_keeps_earlier_passed_stages(): void
    {
        $this->move(['stage' => 'assessment'])->assertStatus(200);
        $this->move(['stage' => 'rejected', 'notes' => 'Hasil tes belum memenuhi standar.'])->assertStatus(200);

        $stages = $this->stages();
        $this->assertSame('passed', $stages[0]['status'], 'Seleksi berkas memang lolos sebelum ditolak.');
        $this->assertSame('assessment', $stages[1]['stage']);
        $this->assertSame('rejected', $stages[1]['status'], 'Kandidat berhenti di tahap tes, bukan lolos.');
    }

    public function test_rejected_candidate_cannot_be_moved_to_another_stage(): void
    {
        $this->move(['stage' => 'rejected'])->assertStatus(200);

        $this->move(['stage' => 'interview'])
            ->assertStatus(422)
            ->assertJsonPath('error_code', 'INVALID_STAGE_TRANSITION');
    }
}
