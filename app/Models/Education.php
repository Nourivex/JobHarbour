<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Riwayat pendidikan pelamar.
 */
class Education extends Model
{
    protected $table = 'educations';

    protected $fillable = ['user_id', 'institution', 'degree', 'field_of_study', 'start_year', 'end_year', 'grade', 'description'];

    protected $casts = ['start_year' => 'integer', 'end_year' => 'integer'];

    protected $hidden = ['user_id'];
}
