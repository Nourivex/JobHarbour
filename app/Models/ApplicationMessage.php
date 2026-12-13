<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

/**
 * Satu pesan dalam percakapan sebuah lamaran.
 * Pengirim dan perannya selalu diisi server dari token, tidak pernah dari isi request.
 * `kind` hanya label topik; mengirim pesan tidak pernah mengubah tahap pipeline.
 */
class ApplicationMessage extends Model
{
    public const DISK = 'local';

    public const KINDS = ['general', 'interview', 'document_request', 'offer', 'question'];

    /** Jenis yang hanya boleh dikirim recruiter (pelamar memakai umum atau pertanyaan). */
    public const RECRUITER_KINDS = ['general', 'interview', 'document_request', 'offer'];

    public const APPLICANT_KINDS = ['general', 'question'];

    public const ATTACHMENT_MIMES = 'pdf,doc,docx,jpg,jpeg,png';

    public const ATTACHMENT_MAX_KB = 5120;

    protected $fillable = [
        'application_id', 'sender_id', 'sender_role', 'kind', 'body',
        'attachment_path', 'attachment_name', 'attachment_mime', 'attachment_size', 'read_at',
    ];

    protected $hidden = ['attachment_path'];

    protected $casts = [
        'read_at' => 'datetime',
        'attachment_size' => 'integer',
    ];

    protected static function booted(): void
    {
        static::deleted(function (ApplicationMessage $m) {
            if ($m->attachment_path) {
                Storage::disk(self::DISK)->delete($m->attachment_path);
            }
        });
    }

    public function application(): BelongsTo
    {
        return $this->belongsTo(Application::class);
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }

    /**
     * Bentuk pesan untuk API. Pesan recruiter ditampilkan atas nama tim rekrutmen perusahaan,
     * nama akun pribadinya tetap ikut sebagai keterangan.
     */
    public function toApiArray(int $viewerId, ?string $companyName = null): array
    {
        $fromRecruiter = $this->sender_role === 'recruiter';

        return [
            'id' => $this->id,
            'kind' => $this->kind,
            'body' => $this->body,
            'mine' => $this->sender_id === $viewerId,
            'sender' => [
                'role' => $this->sender_role,
                'name' => $this->sender?->name,
                'display' => $fromRecruiter
                    ? trim('Tim Rekrutmen'.($companyName ? ' '.$companyName : ''))
                    : ($this->sender?->name ?? 'Pelamar'),
            ],
            'attachment' => $this->attachment_path ? [
                'name' => $this->attachment_name,
                'mime' => $this->attachment_mime,
                'size' => $this->attachment_size,
                'url' => url("/api/messages/{$this->id}/attachment"),
            ] : null,
            'read_at' => $this->read_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
