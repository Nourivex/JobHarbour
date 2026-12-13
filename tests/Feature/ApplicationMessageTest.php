<?php

namespace Tests\Feature;

use App\Models\Application;
use App\Models\ApplicationMessage;
use App\Models\Company;
use App\Models\JobVacancy;
use App\Models\PipelineTimeline;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Pesan lamaran antara pelamar dan recruiter pemilik lowongan, beserta otorisasi,
 * lampiran, pemberitahuan, dan perbaikan akses linimasa pipeline.
 */
class ApplicationMessageTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;
    private User $otherRecruiter;
    private User $applicant;
    private User $otherApplicant;
    private User $admin;
    private JobVacancy $job;
    private Application $application;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');

        $mk = fn (string $name, string $role) => User::create([
            'name' => $name, 'email' => strtolower(str_replace(' ', '.', $name)).'@test.id',
            'password' => Hash::make('secret123'), 'role' => $role,
        ]);
        $this->owner = $mk('Rina Recruiter', 'recruiter');
        $this->otherRecruiter = $mk('Lain Recruiter', 'recruiter');
        $this->applicant = $mk('Andi Pelamar', 'applicant');
        $this->otherApplicant = $mk('Budi Pelamar', 'applicant');
        $this->admin = $mk('Admin Satu', 'admin');

        Company::create(['owner_id' => $this->owner->id, 'name' => 'PT Maju Bahari', 'industry' => 'Teknologi', 'city' => 'Tegal']);

        $this->job = JobVacancy::create([
            'title' => 'Backend Engineer', 'company' => 'PT Maju Bahari', 'description' => 'Membangun API.',
            'location' => 'Tegal', 'quota' => 2, 'status' => 'open', 'posted_by' => $this->owner->id,
            'requirements' => [['skill' => 'PHP', 'weight' => 3, 'level' => 'required']],
        ]);
        $this->application = Application::create(['user_id' => $this->applicant->id, 'job_vacancy_id' => $this->job->id, 'status' => 'submitted']);
        PipelineTimeline::create(['application_id' => $this->application->id, 'current_stage' => 'screening', 'stages' => [
            ['stage' => 'screening', 'status' => 'in_progress', 'entered_at' => now()->toIso8601String(), 'completed_at' => null, 'notes' => null],
        ]]);
    }

    private function as(User $user): static
    {
        $token = app(JwtService::class)->generateToken($user);

        return $this->flushHeaders()->withHeaders(['Authorization' => "Bearer {$token}", 'Accept' => 'application/json']);
    }

    private function url(string $suffix = ''): string
    {
        return "/api/applications/{$this->application->id}/messages{$suffix}";
    }

    public function test_applicant_and_owner_recruiter_can_exchange_messages_in_order(): void
    {
        $this->as($this->applicant)->postJson($this->url(), ['body' => 'Halo, kapan wawancara?', 'kind' => 'question'])
            ->assertStatus(201)->assertJsonPath('data.mine', true)->assertJsonPath('data.sender.role', 'applicant');

        $this->as($this->owner)->postJson($this->url(), ['body' => 'Minggu depan.', 'kind' => 'interview'])
            ->assertStatus(201)->assertJsonPath('data.sender.display', 'Tim Rekrutmen PT Maju Bahari');

        $res = $this->as($this->applicant)->getJson($this->url())->assertStatus(200);
        $this->assertSame(['Halo, kapan wawancara?', 'Minggu depan.'], array_column($res->json('data'), 'body'));
        $this->assertSame([true, false], array_column($res->json('data'), 'mine'));
        $this->assertSame(1, $res->json('meta.unread_count'));

        $firstId = $res->json('data.0.id');
        $after = $this->as($this->owner)->getJson($this->url("?after={$firstId}"))->assertStatus(200);
        $this->assertCount(1, $after->json('data'));
    }

    public function test_sender_identity_comes_from_token_not_request(): void
    {
        $this->as($this->applicant)->postJson($this->url(), [
            'body' => 'Coba menyamar', 'sender_id' => $this->owner->id, 'sender_role' => 'recruiter',
        ])->assertStatus(201);

        $m = ApplicationMessage::first();
        $this->assertSame($this->applicant->id, $m->sender_id);
        $this->assertSame('applicant', $m->sender_role);

        // Jenis khusus recruiter tidak bisa dipakai pelamar
        $this->as($this->applicant)->postJson($this->url(), ['body' => 'x', 'kind' => 'offer'])->assertStatus(422);
    }

    public function test_outsiders_cannot_read_or_send(): void
    {
        foreach ([$this->otherApplicant, $this->otherRecruiter, $this->admin] as $outsider) {
            $this->as($outsider)->getJson($this->url())->assertStatus(403);
            $this->as($outsider)->postJson($this->url(), ['body' => 'masuk?'])->assertStatus(403);
            $this->as($outsider)->postJson($this->url('/read'))->assertStatus(403);
        }
        $this->flushHeaders()->getJson($this->url())->assertStatus(401);
        $this->assertSame(0, ApplicationMessage::count());
    }

    public function test_empty_message_is_rejected(): void
    {
        $this->as($this->applicant)->postJson($this->url(), ['body' => '   '])->assertStatus(422);
        $this->as($this->applicant)->postJson($this->url(), ['body' => str_repeat('a', 2001)])->assertStatus(422);
    }

    public function test_attachment_upload_validation_and_access(): void
    {
        $pdf = UploadedFile::fake()->create('Surat_Penawaran.pdf', 200, 'application/pdf');
        $res = $this->as($this->owner)->post($this->url(), ['kind' => 'offer', 'attachment' => $pdf])->assertStatus(201);
        $this->assertSame('Surat_Penawaran.pdf', $res->json('data.attachment.name'));
        $this->assertArrayNotHasKey('attachment_path', $res->json('data'));

        $id = $res->json('data.id');
        $download = $this->as($this->applicant)->get("/api/messages/{$id}/attachment")->assertStatus(200);
        $this->assertStringContainsString('no-store', (string) $download->headers->get('Cache-Control'));
        $this->assertSame('nosniff', $download->headers->get('X-Content-Type-Options'));
        $this->flushHeaders()->getJson("/api/messages/{$id}/attachment")->assertStatus(401);
        $this->as($this->owner)->get("/api/messages/{$id}/attachment")->assertStatus(200);
        $this->as($this->otherRecruiter)->getJson("/api/messages/{$id}/attachment")->assertStatus(403);
        $this->as($this->otherApplicant)->getJson("/api/messages/{$id}/attachment")->assertStatus(403);

        $exe = UploadedFile::fake()->create('virus.exe', 10, 'application/octet-stream');
        $this->as($this->applicant)->post($this->url(), ['attachment' => $exe])->assertStatus(422);
        $big = UploadedFile::fake()->create('besar.pdf', 6000, 'application/pdf');
        $this->as($this->applicant)->post($this->url(), ['attachment' => $big])->assertStatus(422);
    }

    public function test_notifications_are_coalesced_and_cleared_on_read(): void
    {
        $this->as($this->owner)->postJson($this->url(), ['body' => 'Satu']);
        $this->as($this->owner)->postJson($this->url(), ['body' => 'Dua']);

        $notes = UserNotification::where('user_id', $this->applicant->id)->where('type', 'message.new')->get();
        $this->assertCount(1, $notes);
        $this->assertSame("/my-dock?lamaran={$this->application->id}&tab=pesan", $notes[0]->link);
        $this->assertStringNotContainsString('Satu', (string) $notes[0]->body);

        $this->as($this->applicant)->getJson('/api/applications')->assertJsonPath('data.0.unread_messages', 2);
        $this->as($this->applicant)->postJson($this->url('/read'))->assertStatus(200)->assertJsonPath('data.marked', 2);
        $this->as($this->applicant)->getJson('/api/applications')->assertJsonPath('data.0.unread_messages', 0);
        $this->assertNotNull($notes[0]->fresh()->read_at);

        // Setelah dibaca, pesan berikutnya membuat pemberitahuan baru
        $this->as($this->owner)->postJson($this->url(), ['body' => 'Tiga']);
        $this->assertSame(2, UserNotification::where('user_id', $this->applicant->id)->where('type', 'message.new')->count());

        // Balasan pelamar memberi tahu recruiter dengan tautan ke halaman kandidat
        $this->as($this->applicant)->postJson($this->url(), ['body' => 'Terima kasih']);
        $this->assertSame("/recruiter/candidates/{$this->application->id}?tab=messages",
            UserNotification::where('user_id', $this->owner->id)->where('type', 'message.new')->value('link'));
    }

    public function test_messages_do_not_change_pipeline_status(): void
    {
        $this->as($this->owner)->postJson($this->url(), ['body' => 'Penawaran menyusul', 'kind' => 'offer'])->assertStatus(201);

        $this->assertSame('submitted', $this->application->fresh()->status);
        $this->assertSame('screening', $this->application->pipelineTimeline->fresh()->current_stage);
    }

    public function test_conversation_is_closed_for_canceled_application_and_unmanaged_job(): void
    {
        $this->application->update(['status' => 'canceled']);
        $this->as($this->applicant)->postJson($this->url(), ['body' => 'Halo'])->assertStatus(409);
        $this->as($this->applicant)->getJson($this->url())->assertStatus(200)->assertJsonPath('meta.can_send', false);

        $external = JobVacancy::create(['title' => 'Dari agregator', 'company' => 'PT Luar', 'description' => 'x', 'status' => 'open', 'posted_by' => null]);
        $extApp = Application::create(['user_id' => $this->applicant->id, 'job_vacancy_id' => $external->id, 'status' => 'submitted']);
        $this->as($this->applicant)->postJson("/api/applications/{$extApp->id}/messages", ['body' => 'Halo'])->assertStatus(409);
    }

    public function test_conversation_list_only_shows_own_applications(): void
    {
        $this->as($this->applicant)->postJson($this->url(), ['body' => 'Halo']);

        $this->as($this->owner)->getJson('/api/conversations')->assertStatus(200)
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.unread_count', 1)
            ->assertJsonPath('data.0.applicant.name', 'Andi Pelamar')->assertJsonPath('meta.total_unread', 1);
        $this->as($this->otherRecruiter)->getJson('/api/conversations')->assertStatus(200)->assertJsonCount(0, 'data');
        $this->as($this->otherApplicant)->getJson('/api/conversations')->assertStatus(200)->assertJsonCount(0, 'data');
    }

    public function test_pipeline_timeline_is_limited_to_owner_recruiter(): void
    {
        $this->as($this->otherRecruiter)->getJson("/api/pipelines/{$this->application->id}")->assertStatus(403);
        $this->as($this->otherApplicant)->getJson("/api/pipelines/{$this->application->id}")->assertStatus(403);
        $this->as($this->owner)->getJson("/api/pipelines/{$this->application->id}")->assertStatus(200);
        $this->as($this->applicant)->getJson("/api/pipelines/{$this->application->id}")->assertStatus(200);
    }

    public function test_rejection_marks_running_stage_rejected_not_passed(): void
    {
        $this->as($this->owner)->patchJson("/api/pipelines/{$this->application->id}/status", ['stage' => 'rejected', 'notes' => 'Belum sesuai'])
            ->assertStatus(200);

        $stages = $this->application->pipelineTimeline->fresh()->stages;
        $this->assertSame('rejected', $stages[0]['status']);
        $this->assertSame('rejected', end($stages)['stage']);
    }

    public function test_applying_stores_job_snapshot_and_notifies_recruiter(): void
    {
        $res = $this->as($this->otherApplicant)->postJson('/api/applications', ['job_id' => $this->job->id, 'candidate_skills' => ['PHP']])
            ->assertStatus(201);
        $app = Application::find($res->json('data.application_id'));

        $this->assertSame('Backend Engineer', $app->job_snapshot['title']);
        $this->assertSame('Membangun API.', $app->job_snapshot['description']);

        $note = UserNotification::where('user_id', $this->owner->id)->where('type', 'application.new')->first();
        $this->assertNotNull($note);
        $this->assertSame("/recruiter/candidates/{$app->id}", $note->link);

        // Perubahan lowongan setelah melamar tidak mengubah salinannya
        $this->job->update(['title' => 'Judul Baru']);
        $show = $this->as($this->otherApplicant)->getJson("/api/applications/{$app->id}")->assertStatus(200);
        $show->assertJsonPath('data.job_snapshot.title', 'Backend Engineer');
        $show->assertJsonPath('data.company_profile.name', 'PT Maju Bahari');
        $this->assertArrayNotHasKey('email', $show->json('data.company_profile'));
    }
}
