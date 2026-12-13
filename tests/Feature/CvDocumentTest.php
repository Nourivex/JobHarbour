<?php

namespace Tests\Feature;

use App\Models\Application;
use App\Models\CvDocument;
use App\Models\JobVacancy;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Dokumen CV di profil pelamar dan pemakaiannya saat melamar.
 */
class CvDocumentTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Storage::fake('public');
        foreach (['andi@test.com' => 'applicant', 'budi@test.com' => 'applicant', 'rec@test.com' => 'recruiter'] as $email => $role) {
            User::create(['name' => 'User Test', 'email' => $email, 'password' => Hash::make('secret123'), 'role' => $role]);
        }
    }

    private function auth(string $email): array
    {
        $token = $this->postJson('/api/auth/login', ['email' => $email, 'password' => 'secret123'])->json('data.token');

        return ['Authorization' => "Bearer {$token}"];
    }

    private function pdf(string $name = 'cv.pdf', int $kb = 100): UploadedFile
    {
        return UploadedFile::fake()->create($name, $kb, 'application/pdf');
    }

    public function test_upload_list_download_and_delete(): void
    {
        $h = $this->auth('andi@test.com');

        $res = $this->withHeaders($h)->post('/api/profile/cv-documents', ['file' => $this->pdf('CV Andi.pdf')], ['Accept' => 'application/json'])
            ->assertStatus(201)->assertJsonPath('data.name', 'CV Andi')->assertJsonMissingPath('data.path');
        $id = $res->json('data.id');
        $doc = CvDocument::find($id);
        Storage::disk('local')->assertExists($doc->path);

        $this->withHeaders($h)->getJson('/api/profile/cv-documents')->assertJsonCount(1, 'data');
        $this->withHeaders($h)->get("/api/profile/cv-documents/{$id}/file")->assertStatus(200)->assertHeader('content-type', 'application/pdf');

        $this->withHeaders($h)->deleteJson("/api/profile/cv-documents/{$id}")->assertStatus(200);
        Storage::disk('local')->assertMissing($doc->path);
    }

    public function test_rejects_non_pdf_oversize_and_other_owner(): void
    {
        $h = $this->auth('andi@test.com');
        $this->withHeaders($h)->post('/api/profile/cv-documents', ['file' => UploadedFile::fake()->create('cv.docx', 50, 'application/msword')], ['Accept' => 'application/json'])->assertStatus(422);
        $this->withHeaders($h)->post('/api/profile/cv-documents', ['file' => $this->pdf('besar.pdf', 3000)], ['Accept' => 'application/json'])->assertStatus(422);

        $id = $this->withHeaders($h)->post('/api/profile/cv-documents', ['file' => $this->pdf()], ['Accept' => 'application/json'])->json('data.id');
        $budi = $this->auth('budi@test.com');
        $this->flushHeaders()->withHeaders($budi)->get("/api/profile/cv-documents/{$id}/file", ['Accept' => 'application/json'])->assertStatus(404);
        $this->withHeaders($budi)->deleteJson("/api/profile/cv-documents/{$id}")->assertStatus(404);
        $this->withHeaders($this->auth('rec@test.com'))->getJson('/api/profile/cv-documents')->assertStatus(403);
    }

    public function test_apply_with_profile_cv_copies_the_file(): void
    {
        $recruiter = User::where('email', 'rec@test.com')->first();
        $job = JobVacancy::create([
            'title' => 'Backend Engineer', 'company' => 'PT Uji', 'description' => 'API.', 'location' => 'Tegal',
            'requirements' => [['skill' => 'PHP', 'level' => 'required', 'weight' => 3]], 'status' => 'open', 'posted_by' => $recruiter->id,
        ]);
        $h = $this->auth('andi@test.com');
        $docId = $this->withHeaders($h)->post('/api/profile/cv-documents', ['file' => $this->pdf()], ['Accept' => 'application/json'])->json('data.id');

        // Dokumen milik orang lain ditolak
        $budi = $this->auth('budi@test.com');
        $this->flushHeaders()->withHeaders($budi)->postJson('/api/applications', ['job_id' => $job->id, 'candidate_skills' => ['PHP'], 'cv_document_id' => $docId])
            ->assertStatus(422)->assertJsonStructure(['errors' => ['cv_document_id']]);

        $this->flushHeaders()->withHeaders($h)->postJson('/api/applications', ['job_id' => $job->id, 'candidate_skills' => ['PHP'], 'cv_document_id' => $docId])
            ->assertStatus(201)->assertJsonPath('data.matchmaking_result.match_score', 100);

        $app = Application::where('job_vacancy_id', $job->id)->firstOrFail();
        Storage::disk('public')->assertExists($app->cv_file_path);

        // Menghapus dokumen profil tidak merusak CV lamaran
        $this->withHeaders($h)->deleteJson("/api/profile/cv-documents/{$docId}")->assertStatus(200);
        Storage::disk('public')->assertExists($app->cv_file_path);
    }
}
