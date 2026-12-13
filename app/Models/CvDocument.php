<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

/**
 * Dokumen CV (PDF) milik pelamar. Path berkas tidak pernah dikirim ke klien.
 */
class CvDocument extends Model
{
    public const DISK = 'local';

    protected $fillable = ['user_id', 'name', 'path', 'size'];

    protected $hidden = ['user_id', 'path'];

    protected $casts = ['size' => 'integer'];

    protected static function booted(): void
    {
        // Berkas ikut dihapus saat data dihapus
        static::deleted(fn (CvDocument $doc) => Storage::disk(self::DISK)->delete($doc->path));
    }
}
