<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tautan profesional pelamar (LinkedIn, GitHub, portofolio).
 */
class ProfileLink extends Model
{
    protected $table = 'profile_links';

    protected $fillable = ['user_id', 'label', 'url'];

    protected $hidden = ['user_id'];
}
