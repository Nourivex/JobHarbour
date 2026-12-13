<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Application;
use App\Models\PipelineTimeline;
use App\Models\UserNotification;
use App\Traits\ApiResponse;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

/**
 * Class PipelineController
 *
 * Mengelola fungsionalitas Recruitment Pipeline Service: Pelacakan Linimasa & Tahapan Seleksi Pelamar.
 * Bagian dari Layanan Microservice: Recruitment Pipeline Service (Penanggung Jawab: MUHAMMAD AFFIF - 24225046).
 *
 * Pokok Bahasan Pembelajaran Mahasiswa:
 * 1. Method PATCH (Partial Update): Berbeda dari PUT yang mengganti seluruh resource, PATCH digunakan untuk
 *    memperbarui status sebagian field resource (dalam hal ini, memajukan tahapan seleksi kandidat).
 * 2. Alur Transisi Status Seleksi Bertahap (Recruitment Pipeline Lifecycle):
 *    Screening  -->  Assessment  -->  Interview  -->  Offering / Rejected
 * 3. Pencatatan Jejak Waktu Kronologis (Audit Trail / Timeline History):
 *    Setiap pergantian tahap mencatat waktu masuk (entered_at), waktu selesai (completed_at),
 *    catatan recruiter (notes), serta detail jadwal wawancara (interview_schedule).
 * 4. Transparansi Seleksi bagi Pelamar: Pelamar dapat memantau status secara langsung melalui Method GET.
 */
class PipelineController extends Controller
{
    use ApiResponse;

    /**
     * Recruitment Pipeline Service: Recruiter memperbarui status atau memajukan tahapan seleksi pelamar.
     *
     * Method  : PATCH
     * Endpoint: /api/pipelines/{applicationId}/status
     * Headers : Authorization: Bearer <token_recruiter>, Content-Type: application/json
     *
     * @param  Request       $request        Data tahapan baru, status, catatan, dan jadwal wawancara
     * @param  int           $applicationId  ID berkas lamaran yang diperbarui
     * @return JsonResponse                 JSON envelope konfirmasi pembaruan tahap seleksi
     */
    public function updateStatus(Request $request, int $applicationId): JsonResponse
    {
        // 1. Ambil data recruiter yang sedang terotentikasi
        $currentUser = $request->attributes->get('auth_user') ?? $request->user();

        // 2. Pemeriksaan peran: Hanya Recruiter atau Admin yang berhak memajukan tahapan seleksi
        if (! $currentUser || ($currentUser->role !== 'recruiter' && $currentUser->role !== 'admin')) {
            return $this->forbiddenResponse('Akses dilarang. Hanya akun Recruiter yang memiliki wewenang memperbarui tahapan seleksi pelamar.');
        }

        // 3. Validasi input tahapan
        $validator = Validator::make($request->all(), [
            'stage' => 'required|string|in:screening,assessment,interview,offering,rejected',
            'status' => 'nullable|string|in:in_progress,passed,rejected',
            'notes' => 'nullable|string|max:1000',
            'interview_schedule' => 'nullable|array',
            'interview_schedule.datetime' => 'nullable|date',
            'interview_schedule.type' => 'nullable|string|in:online,offline',
            'interview_schedule.meeting_url' => 'nullable|string',
            'interview_schedule.interviewer' => 'nullable|string',
        ], [
            'stage.required' => 'Tahapan seleksi (stage) wajib dipilih.',
            'stage.in' => 'Pilihan tahapan yang sah: screening, assessment, interview, offering, rejected.',
            'status.in' => 'Pilihan status tahap yang sah: in_progress, passed, rejected.',
        ]);

        if ($validator->fails()) {
            return $this->validationErrorResponse($validator->errors(), 'Data tahapan seleksi yang dikirim tidak valid.');
        }

        // 4. Cari berkas lamaran beserta lowongan terkait
        $application = Application::with('jobVacancy')->find($applicationId);

        if (! $application) {
            return $this->notFoundResponse("Data lamaran dengan nomor ID {$applicationId} tidak ditemukan.");
        }

        // 5. Proteksi IDOR (Insecure Direct Object Reference):
        //    Memastikan recruiter yang mengubah status adalah pemilik sah lowongan pekerjaan terkait
        if ($currentUser->role !== 'admin' && $application->jobVacancy && $application->jobVacancy->posted_by !== $currentUser->id) {
            return $this->forbiddenResponse(
                'Akses ditolak. Anda bukan pemilik dari lowongan pekerjaan ini sehingga tidak berhak mengubah tahapan seleksi kandidat.',
                'IDOR_FORBIDDEN'
            );
        }

        // 5. Ambil atau buat record linimasa pipeline jika belum tersedia
        $pipeline = PipelineTimeline::firstOrCreate(
            ['application_id' => $applicationId],
            [
                'current_stage' => 'screening',
                'stages' => [
                    [
                        'stage' => 'screening',
                        'status' => 'in_progress',
                        'entered_at' => now()->toIso8601String(),
                        'completed_at' => null,
                        'notes' => 'Berkas lamaran diterima dan memasuki tahap screening awal.',
                    ],
                ],
            ]
        );

        $newStage = $request->input('stage');
        $stageStatus = $request->input('status', 'in_progress');
        $notes = $request->input('notes');
        $interviewSchedule = $request->input('interview_schedule');

        // 6. Validasi Aturan Transisi Tahapan Seleksi (Forward-only & No Rollback)
        // Aturan: Tahapan hanya boleh bergerak maju atau beralih ke 'rejected'.
        // Pelamar yang sudah di status 'rejected' tidak dapat dialihkan kembali ke tahapan lain.
        $stageRanks = [
            'screening' => 1,
            'assessment' => 2,
            'interview' => 3,
            'offering' => 4,
        ];

        if ($pipeline->current_stage === 'rejected' && $newStage !== 'rejected') {
            return $this->errorResponse(
                'Tahapan seleksi pelamar sudah berada pada status ditolak (rejected) dan tidak dapat dialihkan ke tahapan lain.',
                422,
                ['stage' => ['Kandidat telah ditolak dan tidak dapat dipindahkan kembali ke tahapan proses seleksi.']],
                'INVALID_STAGE_TRANSITION'
            );
        }

        if ($newStage !== 'rejected' && $newStage !== $pipeline->current_stage) {
            $currentRank = $stageRanks[$pipeline->current_stage] ?? 0;
            $newRank = $stageRanks[$newStage] ?? 0;

            if ($newRank < $currentRank) {
                return $this->errorResponse(
                    "Perpindahan tahapan seleksi tidak valid. Tahapan hanya dapat bergerak maju (Screening -> Assessment -> Interview -> Offering) atau beralih ke ditolak (rejected), tanpa rollback.",
                    422,
                    ['stage' => ["Tidak dapat memindahkan tahapan mundur dari '{$pipeline->current_stage}' ke '{$newStage}'."]],
                    'INVALID_STAGE_TRANSITION'
                );
            }
        }

        $stages = $pipeline->stages ?? [];

        // 7. Jika berpindah ke tahapan baru, selesaikan (tutup waktu) tahap sebelumnya.
        //    Maju ke tahap berikutnya berarti tahap itu lolos; ditolak berarti kandidat berhenti di tahap itu,
        //    sehingga tahap yang masih berjalan ditandai 'rejected', bukan 'passed'.
        //    Tahap yang sebelumnya sudah ditandai lolos tetap 'passed'.
        if ($pipeline->current_stage !== $newStage) {
            foreach ($stages as &$stg) {
                if ($stg['stage'] === $pipeline->current_stage && empty($stg['completed_at'])) {
                    $stg['completed_at'] = now()->toIso8601String();
                    if ($stg['status'] === 'in_progress') {
                        $stg['status'] = $newStage === 'rejected' ? 'rejected' : 'passed';
                    }
                }
            }
            unset($stg);

            // Tambahkan entri tahapan baru ke dalam array linimasa
            $newEntry = [
                'stage' => $newStage,
                'status' => $stageStatus,
                'entered_at' => now()->toIso8601String(),
                'completed_at' => ($stageStatus === 'passed' || $newStage === 'rejected') ? now()->toIso8601String() : null,
                'notes' => $notes,
            ];

            // Jika tahapan adalah wawancara (interview), lampirkan informasi jadwal
            if ($newStage === 'interview' && ! empty($interviewSchedule)) {
                $newEntry['interview_schedule'] = $interviewSchedule;
            }

            $stages[] = $newEntry;
        } else {
            // Jika masih di tahap yang sama, cukup perbarui catatan atau status tahap saat ini
            $lastIndex = count($stages) - 1;
            if ($lastIndex >= 0) {
                $stages[$lastIndex]['status'] = $stageStatus;
                if ($notes) {
                    $stages[$lastIndex]['notes'] = $notes;
                }
                if ($stageStatus === 'passed' || $newStage === 'rejected') {
                    $stages[$lastIndex]['completed_at'] = now()->toIso8601String();
                }
                if ($newStage === 'interview' && ! empty($interviewSchedule)) {
                    $stages[$lastIndex]['interview_schedule'] = array_merge(
                        $stages[$lastIndex]['interview_schedule'] ?? [],
                        $interviewSchedule
                    );
                }
            }
        }

        $previousStage = $pipeline->current_stage;

        // 7. Simpan pembaruan ke tabel database
        $pipeline->current_stage = $newStage;
        $pipeline->stages = $stages;
        $pipeline->save();

        // 8. Sinkronisasikan status utama berkas lamaran
        $application->status = $newStage;
        $application->save();

        // 8b. Beri tahu pelamar lewat lonceng pemberitahuan (tanpa catatan internal recruiter)
        $this->notifyApplicant($application, $previousStage, $newStage, $stageStatus, $interviewSchedule);

        // 9. Kembalikan response HTTP 200 OK dengan data riwayat linimasa terbaru
        return $this->successResponse([
            'application_id' => $application->id,
            'job' => [
                'title' => $application->jobVacancy->title ?? '',
                'company' => $application->jobVacancy->company ?? '',
            ],
            'current_stage' => $pipeline->current_stage,
            'stage_status' => $stageStatus,
            'stages' => $pipeline->stages,
            'updated_at' => $pipeline->updated_at->toIso8601String(),
        ], "Tahapan proses seleksi pelamar berhasil diperbarui ke tahap '{$newStage}'.");
    }

    /**
     * Recruitment Pipeline Service: Pelamar melihat riwayat linimasa proses lamaran kerjanya.
     *
     * Method  : GET
     * Endpoint: /api/pipelines/{applicationId}
     * Headers : Authorization: Bearer <token_pelamar>
     *
     * @param  int           $applicationId  ID berkas lamaran yang ingin dilihat riwayatnya
     * @param  Request       $request        Objek HTTP Request
     * @return JsonResponse                 JSON envelope riwayat linimasa proses seleksi
     */
    public function showTimeline(int $applicationId, Request $request): JsonResponse
    {
        $currentUser = $request->attributes->get('auth_user') ?? $request->user();

        // 1. Ambil data lamaran beserta relasi lowongan dan pengguna
        $application = Application::with([
            'jobVacancy:id,title,company,location,posted_by',
            'applicant:id,name,email',
            'pipelineTimeline',
        ])->find($applicationId);

        if (! $application) {
            return $this->notFoundResponse("Data lamaran dengan nomor ID {$applicationId} tidak ditemukan.");
        }

        // 2. Pemeriksaan otorisasi (Proteksi IDOR), sama dengan GET /api/applications/{id}:
        //    pelamar hanya lamarannya sendiri, recruiter hanya lamaran pada lowongan yang ia terbitkan.
        if ($currentUser && $currentUser->role === 'applicant' && $application->user_id !== $currentUser->id) {
            return $this->forbiddenResponse('Akses dilarang. Anda tidak memiliki izin untuk memantau linimasa lamaran kandidat lain.', 'IDOR_FORBIDDEN');
        }
        if ($currentUser && $currentUser->role === 'recruiter' && $application->jobVacancy?->posted_by !== $currentUser->id) {
            return $this->forbiddenResponse('Akses dilarang. Anda bukan pemilik lowongan dari lamaran ini.', 'IDOR_FORBIDDEN');
        }

        $pipeline = $application->pipelineTimeline;

        // Ambil daftar riwayat tahapan
        $stages = $pipeline?->stages ?? [
            [
                'stage' => 'screening',
                'status' => 'in_progress',
                'entered_at' => $application->created_at->toIso8601String(),
                'completed_at' => null,
                'notes' => 'Berkas lamaran dalam proses peninjauan awal.',
            ],
        ];

        // 3. Hitung ringkasan statistik linimasa proses seleksi
        $firstEntered = ! empty($stages[0]['entered_at']) ? Carbon::parse($stages[0]['entered_at']) : $application->created_at;
        $totalDays = max(1, (int) $firstEntered->diffInDays(now()));
        $completedCount = count(array_filter($stages, fn ($s) => ! empty($s['completed_at'])));

        // 4. Kembalikan response HTTP 200 OK dengan detail linimasa yang transparan
        return $this->successResponse([
            'application_id' => $application->id,
            'job' => [
                'id' => $application->jobVacancy->id ?? null,
                'title' => $application->jobVacancy->title ?? '',
                'company' => $application->jobVacancy->company ?? '',
                'location' => $application->jobVacancy->location ?? '',
            ],
            'applicant' => [
                'name' => $application->applicant->name ?? '',
                'match_score' => $application->match_score,
                'match_category' => $application->match_category,
            ],
            'current_stage' => $pipeline?->current_stage ?? 'screening',
            'stages' => $stages,
            'timeline_summary' => [
                'days_active' => $totalDays,
                'stages_completed' => $completedCount,
                'stages_total' => 4, // 4 Tahapan Utama: Screening, Assessment, Interview, Offering
            ],
        ], 'Riwayat linimasa proses lamaran berhasil dimuat.');
    }

    /**
     * Pemberitahuan ke pelamar saat tahapnya berubah, jadwal wawancara diatur, atau diterima.
     */
    private function notifyApplicant(Application $application, ?string $from, string $to, string $status, ?array $schedule): void
    {
        $job = $application->jobVacancy;
        $where = trim(($job->title ?? 'Lowongan').' · '.($job->company ?? ''), ' ·');
        $when = ! empty($schedule['datetime'])
            ? \Illuminate\Support\Carbon::parse($schedule['datetime'])->timezone(config('app.timezone'))->locale('id')->translatedFormat('l, j F Y H.i')
            : null;

        [$type, $title] = match (true) {
            $to === 'offering' && $status === 'passed' => ['application.hired', 'Selamat, kamu diterima bekerja'],
            $to === 'rejected' && $from !== 'rejected' => ['application.rejected', 'Lamaranmu belum dilanjutkan'],
            $to === 'interview' && $from !== 'interview' => ['application.interview', 'Kamu diundang wawancara'],
            $to === 'interview' && ! empty($schedule) => ['application.interview_rescheduled', 'Jadwal wawancaramu diperbarui'],
            $to === 'offering' && $from !== 'offering' => ['application.offering', 'Kamu menerima penawaran kerja'],
            $to === 'assessment' && $from !== 'assessment' => ['application.assessment', 'Lamaranmu lanjut ke tahap Assessment'],
            default => [null, null],
        };

        if ($type) {
            // Rute /my-dock tetap; parameter lamaran membuka detail lamaran yang bersangkutan
            UserNotification::send($application->user_id, $type, $title, $when ? "{$where} · {$when}" : $where, '/my-dock?lamaran='.$application->id);
        }
    }
}
