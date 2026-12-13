<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Pengalaman kerja, magang, atau organisasi pelamar.
 */
class Experience extends Model
{
    protected $table = 'experiences';

    protected $fillable = ['user_id', 'title', 'company', 'employment_type', 'location', 'start_date', 'end_date', 'is_current', 'description'];

    protected $casts = ['is_current' => 'boolean'];

    protected $hidden = ['user_id'];
}
