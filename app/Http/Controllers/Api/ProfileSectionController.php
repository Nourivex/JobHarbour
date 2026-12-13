<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Achievement;
use App\Models\Education;
use App\Models\Experience;
use App\Models\ProfileLink;
use App\Traits\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

/**
 * Bagian profil profesional pelamar: experiences, educations, links, achievements.
 * Satu controller untuk empat sumber daya yang polanya sama (daftar, tambah, ubah, hapus).
 * Setiap query dibatasi user_id dari token; data milik pelamar lain selalu 404.
 *
 * Endpoint: GET|POST /api/profile/{section}, PUT|DELETE /api/profile/{section}/{id}
 */
class ProfileSectionController extends Controller
{
    use ApiResponse;

    /** Batas jumlah isi per bagian agar profil tetap wajar dan tidak dipakai untuk spam. */
    public const MAX_ITEMS = 20;

    public const SECTIONS = ['experiences', 'educations', 'links', 'achievements'];

    private const LABELS = [
        'experiences' => 'Pengalaman',
        'educations' => 'Pendidikan',
        'links' => 'Tautan',
        'achievements' => 'Prestasi',
    ];

    private function model(string $section): string
    {
        return match ($section) {
            'experiences' => Experience::class,
            'educations' => Education::class,
            'links' => ProfileLink::class,
            'achievements' => Achievement::class,
        };
    }

    private function rules(string $section, Request $request): array
    {
        $month = 'date_format:Y-m';

        return match ($section) {
            'experiences' => [
                'title' => 'required|string|max:120',
                'company' => 'required|string|max:120',
                'employment_type' => 'nullable|in:full-time,part-time,contract,internship,freelance,organization',
                'location' => 'nullable|string|max:100',
                'start_date' => "required|{$month}|before_or_equal:".now()->format('Y-m'),
                'is_current' => 'boolean',
                'end_date' => $request->boolean('is_current') ? 'nullable' : "required|{$month}|after_or_equal:start_date",
                'description' => 'nullable|string|max:2000',
            ],
            'educations' => [
                'institution' => 'required|string|max:150',
                'degree' => 'required|in:SMA/SMK,D3,D4,S1,S2,S3,Lainnya',
                'field_of_study' => 'nullable|string|max:120',
                'start_year' => 'nullable|integer|min:1950|max:2100',
                'end_year' => 'nullable|integer|min:1950|max:2100'.($request->filled('start_year') ? '|gte:start_year' : ''),
                'grade' => 'nullable|string|max:20',
                'description' => 'nullable|string|max:1000',
            ],
            'links' => [
                'label' => 'required|in:linkedin,github,portfolio,website,other',
                'url' => 'required|url:http,https|max:255',
            ],
            'achievements' => [
                'kind' => 'required|in:certification,award,project,other',
                'title' => 'required|string|max:150',
                'issuer' => 'nullable|string|max:120',
                'date' => "nullable|{$month}",
                'url' => 'nullable|url:http,https|max:255',
                'description' => 'nullable|string|max:1000',
            ],
        };
    }

    private const MESSAGES = [
        'required' => 'Bagian ini wajib diisi.',
        'date_format' => 'Gunakan format bulan yang benar.',
        'start_date.before_or_equal' => 'Tanggal mulai tidak boleh di masa depan.',
        'end_date.after_or_equal' => 'Tanggal selesai harus sama atau setelah tanggal mulai.',
        'end_date.required' => 'Isi tanggal selesai, atau tandai masih berlangsung.',
        'end_year.gte' => 'Tahun selesai harus sama atau setelah tahun mulai.',
        'url' => 'Tautan harus diawali http:// atau https://.',
        'in' => 'Pilih salah satu opsi yang tersedia.',
        'max' => 'Isian terlalu panjang.',
    ];

    private function sorted(string $section, Builder $query): Builder
    {
        return match ($section) {
            'experiences' => $query->orderByDesc('is_current')->orderByDesc('start_date'),
            'educations' => $query->orderByRaw('end_year IS NULL DESC')->orderByDesc('end_year'),
            'achievements' => $query->orderByRaw('date IS NULL ASC')->orderByDesc('date'),
            default => $query->orderBy('id'),
        };
    }

    private function owner(Request $request)
    {
        return $request->attributes->get('auth_user') ?? $request->user();
    }

    public function index(Request $request, string $section): JsonResponse
    {
        $class = $this->model($section);
        $items = $this->sorted($section, $class::query()->where('user_id', $this->owner($request)->id))->get();

        return $this->successResponse($items, self::LABELS[$section].' berhasil diambil.', 200, ['total' => $items->count()]);
    }

    public function store(Request $request, string $section): JsonResponse
    {
        $user = $this->owner($request);
        $class = $this->model($section);

        $validator = Validator::make($request->all(), $this->rules($section, $request), self::MESSAGES);
        if ($validator->fails()) {
            return $this->validationErrorResponse($validator->errors(), 'Periksa kembali isian '.strtolower(self::LABELS[$section]).'.');
        }

        if ($class::where('user_id', $user->id)->count() >= self::MAX_ITEMS) {
            return $this->errorResponse('Maksimal '.self::MAX_ITEMS.' isian per bagian.', 422, null, 'SECTION_LIMIT_REACHED');
        }

        $data = $this->clean($section, $validator->validated());
        $item = $class::create($data + ['user_id' => $user->id]);

        return $this->createdResponse($item->fresh(), self::LABELS[$section].' ditambahkan.');
    }

    public function update(Request $request, string $section, int $id): JsonResponse
    {
        $class = $this->model($section);
        $item = $class::where('user_id', $this->owner($request)->id)->find($id);
        if (! $item) {
            return $this->notFoundResponse(self::LABELS[$section].' tidak ditemukan.');
        }

        $validator = Validator::make($request->all(), $this->rules($section, $request), self::MESSAGES);
        if ($validator->fails()) {
            return $this->validationErrorResponse($validator->errors(), 'Periksa kembali isian '.strtolower(self::LABELS[$section]).'.');
        }

        $item->fill($this->clean($section, $validator->validated()))->save();

        return $this->successResponse($item->fresh(), self::LABELS[$section].' diperbarui.');
    }

    public function destroy(Request $request, string $section, int $id): JsonResponse
    {
        $class = $this->model($section);
        $deleted = $class::where('user_id', $this->owner($request)->id)->where('id', $id)->delete();
        if (! $deleted) {
            return $this->notFoundResponse(self::LABELS[$section].' tidak ditemukan.');
        }

        return $this->successResponse(['id' => $id], self::LABELS[$section].' dihapus.');
    }

    /** Pengalaman yang masih berlangsung tidak menyimpan tanggal selesai. */
    private function clean(string $section, array $data): array
    {
        if ($section === 'experiences') {
            $data['is_current'] = (bool) ($data['is_current'] ?? false);
            if ($data['is_current']) {
                $data['end_date'] = null;
            }
        }

        return $data;
    }
}
