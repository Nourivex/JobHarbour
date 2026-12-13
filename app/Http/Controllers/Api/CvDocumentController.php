<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CvDocument;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Dokumen CV yang disimpan pelamar di profil.
 * Berkas ada di disk privat; daftar, unduh, dan hapus selalu dibatasi pemilik token.
 */
class CvDocumentController extends Controller
{
    use ApiResponse;

    public const MAX_DOCUMENTS = 5;

    private function owner(Request $request)
    {
        return $request->attributes->get('auth_user') ?? $request->user();
    }

    /**
     * Method  : GET
     * Endpoint: /api/profile/cv-documents
     */
    public function index(Request $request): JsonResponse
    {
        $docs = CvDocument::where('user_id', $this->owner($request)->id)->latest()->get();

        return $this->successResponse($docs, 'Dokumen CV berhasil diambil.', 200, ['total' => $docs->count(), 'max' => self::MAX_DOCUMENTS]);
    }

    /**
     * Method  : POST (multipart/form-data)
     * Endpoint: /api/profile/cv-documents
     * Body    : file (PDF, maks 2 MB), name (opsional)
     */
    public function store(Request $request): JsonResponse
    {
        $user = $this->owner($request);

        $validator = Validator::make($request->all(), [
            'file' => 'required|file|mimes:pdf|max:2048',
            'name' => 'nullable|string|max:150',
        ], [
            'file.required' => 'Pilih berkas CV (PDF).',
            'file.mimes' => 'CV harus berformat PDF.',
            'file.max' => 'Ukuran CV maksimal 2 MB.',
        ]);
        if ($validator->fails()) {
            return $this->validationErrorResponse($validator->errors(), 'CV gagal diunggah.');
        }

        if (CvDocument::where('user_id', $user->id)->count() >= self::MAX_DOCUMENTS) {
            return $this->errorResponse('Maksimal '.self::MAX_DOCUMENTS.' dokumen CV. Hapus salah satu lebih dulu.', 422, null, 'CV_LIMIT_REACHED');
        }

        $file = $request->file('file');
        $name = trim((string) $request->input('name')) ?: pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME);
        $path = $file->store("cv_documents/{$user->id}", CvDocument::DISK);

        $doc = CvDocument::create([
            'user_id' => $user->id,
            'name' => mb_substr($name, 0, 150),
            'path' => $path,
            'size' => $file->getSize(),
        ]);

        return $this->createdResponse($doc, 'CV disimpan di profil.');
    }

    /**
     * Method  : GET
     * Endpoint: /api/profile/cv-documents/{id}/file
     */
    public function file(Request $request, int $id): JsonResponse|BinaryFileResponse
    {
        $doc = CvDocument::where('user_id', $this->owner($request)->id)->find($id);
        if (! $doc || ! Storage::disk(CvDocument::DISK)->exists($doc->path)) {
            return $this->notFoundResponse('Dokumen CV tidak ditemukan.');
        }

        return response()->download(Storage::disk(CvDocument::DISK)->path($doc->path), $doc->name.'.pdf', [
            'Content-Type' => 'application/pdf',
        ]);
    }

    /**
     * Method  : DELETE
     * Endpoint: /api/profile/cv-documents/{id}
     * Lamaran yang sudah dikirim tidak terpengaruh karena memakai salinan berkasnya sendiri.
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $doc = CvDocument::where('user_id', $this->owner($request)->id)->find($id);
        if (! $doc) {
            return $this->notFoundResponse('Dokumen CV tidak ditemukan.');
        }
        $doc->delete();

        return $this->successResponse(['id' => $id], 'Dokumen CV dihapus.');
    }
}
