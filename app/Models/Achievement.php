<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Sertifikat, penghargaan, atau proyek pelamar.
 */
class Achievement extends Model
{
    protected $table = 'achievements';

    protected $fillable = ['user_id', 'kind', 'title', 'issuer', 'date', 'url', 'description'];

    protected $hidden = ['user_id'];
}
