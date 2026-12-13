<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Application;
use App\Models\ApplicationMessage;
use App\Models\JobVacancy;
use App\Models\UserNotification;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Pesan lamaran: percakapan antara pelamar dan recruiter pemilik lowongan, satu percakapan per lamaran.
 *
 * Aturan akses (diperiksa di setiap endpoint, tidak bergantung pada tampilan):
 * - Pelamar hanya untuk lamarannya sendiri.
 * - Recruiter hanya untuk lamaran pada lowongan yang ia terbitkan (posted_by).
 * - Admin tidak membaca isi percakapan karena isinya privat antara kedua pihak.
 * Pengirim dan perannya diambil dari token. Mengirim pesan tidak mengubah tahap pipeline.
 */
class ApplicationMessageController extends Controller
{
    use ApiResponse;

    private const PAGE = 50;

    private function viewer(Request $request)
    {
        return $request->attributes->get('auth_user') ?? $request->user();
    }

    /** Lamaran beserta lowongannya bila penonton adalah peserta; selain itu respons 403/404. */
    private function findConversation($user, int $applicationId): Application|JsonResponse
    {
        $application = Application::with('jobVacancy:id,title,company,posted_by')->find($applicationId);
        if (! $application) {
            return $this->notFoundResponse('Data lamaran tidak ditemukan.');
        }

        $isApplicant = $user->role === 'applicant' && $application->user_id === $user->id;
        $isRecruiter = $user->role === 'recruiter' && $application->jobVacancy && $application->jobVacancy->posted_by === $user->id;
        if (! $isApplicant && ! $isRecruiter) {
            return $this->forbiddenResponse('Akses dilarang. Percakapan ini bukan milik Anda.', 'IDOR_FORBIDDEN');
        }

        return $application;
    }

    /** Alasan percakapan tidak bisa menerima pesan baru, atau null bila bisa. */
    private function closedReason(Application $application): ?string
    {
        if (! $application->jobVacancy || ! $application->jobVacancy->posted_by) {
            return 'Lowongan ini tidak dikelola recruiter di JobHarbour, jadi belum bisa dikirimi pesan.';
        }
        if ($application->status === 'canceled') {
            return 'Lamaran sudah dibatalkan. Riwayat pesan tetap bisa dibaca.';
        }

        return null;
    }

    private function meta(Application $application, $user): array
    {
        $other = $user->role === 'applicant' ? 'recruiter' : 'applicant';
        $reason = $this->closedReason($application);

        return [
            'can_send' => $reason === null,
            'closed_reason' => $reason,
            'kinds' => $user->role === 'recruiter' ? ApplicationMessage::RECRUITER_KINDS : ApplicationMessage::APPLICANT_KINDS,
            'attachment' => ['mimes' => explode(',', ApplicationMessage::ATTACHMENT_MIMES), 'max_kb' => ApplicationMessage::ATTACHMENT_MAX_KB],
            'unread_count' => ApplicationMessage::where('application_id', $application->id)
                ->where('sender_role', $other)->whereNull('read_at')->count(),
        ];
    }

    /**
     * Method  : GET
     * Endpoint: /api/applications/{id}/messages
     * Query   : after (ambil pesan setelah id ini, untuk pembaruan berkala) atau before (halaman lebih lama)
     * Urutan selalu dari yang terlama ke yang terbaru.
     */
    public function index(Request $request, int $id): JsonResponse
    {
        $user = $this->viewer($request);
        $application = $this->findConversation($user, $id);
        if ($application instanceof JsonResponse) {
            return $application;
        }

        $query = ApplicationMessage::with('sender:id,name')->where('application_id', $application->id);
        $after = (int) $request->query('after', 0);
        $before = (int) $request->query('before', 0);

        if ($after > 0) {
            $messages = $query->where('id', '>', $after)->orderBy('id')->limit(self::PAGE)->get();
            $hasMore = false;
        } else {
            if ($before > 0) {
                $query->where('id', '<', $before);
            }
            $page = $query->orderByDesc('id')->limit(self::PAGE + 1)->get();
            $hasMore = $page->count() > self::PAGE;
            $messages = $page->take(self::PAGE)->reverse()->values();
        }

        $company = $application->jobVacancy->company ?? null;

        return $this->successResponse(
            $messages->map(fn (ApplicationMessage $m) => $m->toApiArray($user->id, $company))->values(),
            'Pesan berhasil dimuat.',
            200,
            array_merge($this->meta($application, $user), ['has_more' => $hasMore])
        );
    }

    /**
     * Method  : POST (multipart/form-data atau JSON)
     * Endpoint: /api/applications/{id}/messages
     * Body    : body (teks, wajib bila tanpa lampiran), kind (opsional), attachment (opsional, satu berkas)
     */
    public function store(Request $request, int $id): JsonResponse
    {
        $user = $this->viewer($request);
        $application = $this->findConversation($user, $id);
        if ($application instanceof JsonResponse) {
            return $application;
        }

        if ($reason = $this->closedReason($application)) {
            return $this->errorResponse($reason, 409, null, 'CONVERSATION_CLOSED');
        }

        $kinds = $user->role === 'recruiter' ? ApplicationMessage::RECRUITER_KINDS : ApplicationMessage::APPLICANT_KINDS;
        $validator = Validator::make($request->all(), [
            'body' => 'nullable|string|max:2000|required_without:attachment',
            'kind' => 'nullable|string|in:'.implode(',', $kinds),
            'attachment' => 'nullable|file|mimes:'.ApplicationMessage::ATTACHMENT_MIMES.'|max:'.ApplicationMessage::ATTACHMENT_MAX_KB,
        ], [
            'body.required_without' => 'Tulis pesan atau lampirkan berkas.',
            'body.max' => 'Pesan maksimal 2.000 karakter.',
            'kind.in' => 'Jenis pesan tidak tersedia untuk akun Anda.',
            'attachment.mimes' => 'Lampiran harus berformat PDF, DOC, DOCX, JPG, atau PNG.',
            'attachment.max' => 'Ukuran lampiran maksimal 5 MB.',
        ]);
        if ($validator->fails()) {
            return $this->validationErrorResponse($validator->errors(), 'Pesan gagal dikirim.');
        }

        $body = trim((string) $request->input('body'));
        $file = $request->file('attachment');
        if ($body === '' && ! $file) {
            return $this->validationErrorResponse(['body' => ['Tulis pesan atau lampirkan berkas.']], 'Pesan gagal dikirim.');
        }

        $data = [
            'application_id' => $application->id,
            'sender_id' => $user->id,
            'sender_role' => $user->role,
            'kind' => $request->input('kind') ?: 'general',
            'body' => $body !== '' ? $body : null,
        ];
        if ($file) {
            $data['attachment_path'] = $file->store("message_attachments/{$application->id}", ApplicationMessage::DISK);
            $data['attachment_name'] = mb_substr($file->getClientOriginalName(), 0, 200);
            $data['attachment_mime'] = $file->getMimeType();
            $data['attachment_size'] = $file->getSize();
        }

        $message = ApplicationMessage::create($data);
        $message->setRelation('sender', $user);
        $this->notifyCounterpart($application, $user);

        return $this->createdResponse($message->toApiArray($user->id, $application->jobVacancy->company ?? null), 'Pesan terkirim.');
    }

    /**
     * Method  : POST
     * Endpoint: /api/applications/{id}/messages/read
     * Menandai semua pesan dari pihak lawan sudah dibaca, termasuk pemberitahuannya.
     */
    public function markRead(Request $request, int $id): JsonResponse
    {
        $user = $this->viewer($request);
        $application = $this->findConversation($user, $id);
        if ($application instanceof JsonResponse) {
            return $application;
        }

        $other = $user->role === 'applicant' ? 'recruiter' : 'applicant';
        $count = ApplicationMessage::where('application_id', $application->id)
            ->where('sender_role', $other)->whereNull('read_at')->update(['read_at' => now()]);

        UserNotification::where('user_id', $user->id)->where('type', 'message.new')
            ->where('link', $this->linkFor($application, $user->role))->whereNull('read_at')
            ->update(['read_at' => now()]);

        return $this->successResponse(['marked' => $count], 'Pesan ditandai sudah dibaca.');
    }

    /**
     * Method  : GET
     * Endpoint: /api/messages/{id}/attachment
     */
    public function attachment(Request $request, int $id): JsonResponse|BinaryFileResponse
    {
        $user = $this->viewer($request);
        $message = ApplicationMessage::find($id);
        if (! $message || ! $message->attachment_path) {
            return $this->notFoundResponse('Lampiran tidak ditemukan.');
        }

        $application = $this->findConversation($user, $message->application_id);
        if ($application instanceof JsonResponse) {
            return $application;
        }

        $disk = Storage::disk(ApplicationMessage::DISK);
        if (! $disk->exists($message->attachment_path)) {
            return $this->notFoundResponse('Berkas lampiran tidak ditemukan di server.');
        }

        // Berkas pribadi: browser tidak boleh menyimpannya di cache, supaya tidak tersaji lagi tanpa token
        $response = response()->download($disk->path($message->attachment_path), $message->attachment_name ?: 'lampiran', [
            'Content-Type' => $message->attachment_mime ?: 'application/octet-stream',
            'X-Content-Type-Options' => 'nosniff',
        ]);
        $response->headers->set('Cache-Control', 'private, no-store, max-age=0');
        $response->setEtag(null);
        $response->setLastModified(null);

        return $response;
    }

    /**
     * Method  : GET
     * Endpoint: /api/conversations
     * Daftar percakapan yang sudah berisi pesan, terbaru di atas, dengan jumlah belum dibaca.
     * Pelamar melihat lamarannya; recruiter melihat lamaran pada lowongannya.
     */
    public function conversations(Request $request): JsonResponse
    {
        $user = $this->viewer($request);
        $other = $user->role === 'applicant' ? 'recruiter' : 'applicant';

        $apps = Application::query()
            ->with(['jobVacancy:id,title,company,posted_by', 'applicant:id,name'])
            ->whereHas('messages')
            ->when($user->role === 'applicant', fn ($q) => $q->where('user_id', $user->id))
            ->when($user->role === 'recruiter', fn ($q) => $q->whereIn('job_vacancy_id', JobVacancy::where('posted_by', $user->id)->select('id')))
            ->when(! in_array($user->role, ['applicant', 'recruiter'], true), fn ($q) => $q->whereRaw('1 = 0'))
            ->withCount(['messages as unread_count' => fn ($q) => $q->where('sender_role', $other)->whereNull('read_at')])
            ->withMax('messages as last_message_id', 'id')
            ->orderByDesc('last_message_id')
            ->limit(100)
            ->get();

        $last = ApplicationMessage::whereIn('id', $apps->pluck('last_message_id')->filter())->get()->keyBy('id');

        $items = $apps->map(function (Application $a) use ($last, $user) {
            $m = $last->get($a->last_message_id);

            return [
                'application_id' => $a->id,
                'status' => $a->status,
                'job' => ['id' => $a->jobVacancy?->id, 'title' => $a->jobVacancy?->title, 'company' => $a->jobVacancy?->company],
                'applicant' => $user->role === 'recruiter' ? ['id' => $a->applicant?->id, 'name' => $a->applicant?->name] : null,
                'unread_count' => (int) $a->unread_count,
                'last_message' => $m ? [
                    'id' => $m->id,
                    'mine' => $m->sender_id === $user->id,
                    'preview' => $m->body ? mb_substr($m->body, 0, 120) : ($m->attachment_name ? 'Lampiran: '.$m->attachment_name : ''),
                    'created_at' => $m->created_at?->toIso8601String(),
                ] : null,
            ];
        })->values();

        return $this->successResponse($items, 'Daftar percakapan berhasil dimuat.', 200, [
            'total_unread' => $items->sum('unread_count'),
        ]);
    }

    private function linkFor(Application $application, string $role): string
    {
        return $role === 'recruiter'
            ? "/recruiter/candidates/{$application->id}?tab=messages"
            : "/my-dock?lamaran={$application->id}&tab=pesan";
    }

    /**
     * Satu pemberitahuan belum dibaca per percakapan, supaya lonceng tidak penuh oleh pesan beruntun.
     * Isi pesan tidak ikut di pemberitahuan.
     */
    private function notifyCounterpart(Application $application, $sender): void
    {
        $job = $application->jobVacancy;
        $toRecruiter = $sender->role === 'applicant';
        $recipient = $toRecruiter ? $job?->posted_by : $application->user_id;
        if (! $recipient) {
            return;
        }

        $link = $this->linkFor($application, $toRecruiter ? 'recruiter' : 'applicant');
        $pending = UserNotification::where('user_id', $recipient)->where('type', 'message.new')
            ->where('link', $link)->whereNull('read_at')->exists();
        if ($pending) {
            return;
        }

        $title = $toRecruiter
            ? 'Pesan baru dari '.$sender->name
            : 'Pesan baru dari Tim Rekrutmen'.($job?->company ? ' '.$job->company : '');

        UserNotification::send($recipient, 'message.new', $title, $job?->title, $link);
    }
}
