<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Salinan isi lowongan saat pelamar mengirim lamaran, supaya detail lamaran tetap menunjukkan
 * lowongan yang benar-benar dilamar walaupun lowongannya diubah kemudian.
 * Lamaran lama bernilai null dan memakai data lowongan saat ini.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('applications', function (Blueprint $table) {
            $table->json('job_snapshot')->nullable()->after('missing_skills');
        });
    }

    public function down(): void
    {
        Schema::table('applications', function (Blueprint $table) {
            $table->dropColumn('job_snapshot');
        });
    }
};
