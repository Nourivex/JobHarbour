<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\JobVacancy;
use App\Models\SavedJob;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

/**
 * Lowongan tersimpan milik pelamar yang sedang masuk.
 * Semua query dibatasi user_id dari token, jadi pelamar tidak bisa melihat atau menghapus simpanan orang lain.
 */
class SavedJobController extends Controller
{
    use ApiResponse;

    /**
     * Method  : GET
     * Endpoint: /api/saved-jobs
     * Lowongan yang sudah tidak tampil publik tetap dikembalikan dengan available = false,
     * agar pelamar tahu kenapa lowongan itu hilang dari katalog.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->attributes->get('auth_user') ?? $request->user();

        $saved = SavedJob::with('job')->where('user_id', $user->id)->latest()->get()
            ->filter(fn (SavedJob $s) => $s->job !== null);
        JobVacancy::attachCompanyLogos($saved->pluck('job'));

        $items = $saved
            ->map(function (SavedJob $s) {
                $visible = $s->job->isPubliclyVisible();

                return [
                    'id' => $s->id,
                    'job_id' => $s->job_vacancy_id,
                    'saved_at' => $s->created_at?->toIso8601String(),
                    'available' => $visible,
                    'job' => $visible ? $s->job : [
                        'id' => $s->job->id,
                        'title' => $s->job->title,
                        'company' => $s->job->company,
                    ],
                ];
            })->values();

        return $this->successResponse($items, 'Daftar lowongan tersimpan berhasil diambil.', 200, ['total' => $items->count()]);
    }

    /**
     * Method  : POST
     * Endpoint: /api/saved-jobs
     * Body    : { "job_id": 1 }
     * Menyimpan dua kali tidak membuat data ganda: respons 200 dengan simpanan yang sudah ada.
     */
    public function store(Request $request): JsonResponse
    {
        $user = $request->attributes->get('auth_user') ?? $request->user();

        $validator = Validator::make($request->all(), [
            'job_id' => 'required|integer|min:1',
        ], [
            'job_id.required' => 'Pilih lowongan yang ingin disimpan.',
        ]);
        if ($validator->fails()) {
            return $this->validationErrorResponse($validator->errors(), 'Lowongan belum dipilih.');
        }

        $job = JobVacancy::find($request->integer('job_id'));
        if (! $job || ! $job->isPubliclyVisible()) {
            return $this->notFoundResponse('Lowongan tidak ditemukan.');
        }

        $saved = SavedJob::firstOrCreate(['user_id' => $user->id, 'job_vacancy_id' => $job->id]);
        $data = ['id' => $saved->id, 'job_id' => $job->id, 'saved_at' => $saved->created_at?->toIso8601String()];

        return $saved->wasRecentlyCreated
            ? $this->createdResponse($data, 'Lowongan disimpan.')
            : $this->successResponse($data, 'Lowongan ini sudah ada di daftar simpanan.');
    }

    /**
     * Method  : DELETE
     * Endpoint: /api/saved-jobs/{jobId}
     */
    public function destroy(Request $request, int $jobId): JsonResponse
    {
        $user = $request->attributes->get('auth_user') ?? $request->user();

        $deleted = SavedJob::where('user_id', $user->id)->where('job_vacancy_id', $jobId)->delete();
        if (! $deleted) {
            return $this->notFoundResponse('Lowongan ini tidak ada di daftar simpanan.');
        }

        return $this->successResponse(['job_id' => $jobId], 'Lowongan dihapus dari simpanan.');
    }
}
