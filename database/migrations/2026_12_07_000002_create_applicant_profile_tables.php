<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Bagian profil profesional pelamar: pengalaman, pendidikan, tautan, dan prestasi/sertifikat.
 * Bulan disimpan sebagai teks "YYYY-MM" karena pelamar hanya mengisi bulan dan tahun.
 * Semua baris ikut terhapus bila akun pelamar dihapus.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('experiences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('title', 120);
            $table->string('company', 120);
            $table->string('employment_type', 20)->nullable();
            $table->string('location', 100)->nullable();
            $table->string('start_date', 7);
            $table->string('end_date', 7)->nullable();
            $table->boolean('is_current')->default(false);
            $table->text('description')->nullable();
            $table->timestamps();
        });

        Schema::create('educations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('institution', 150);
            $table->string('degree', 20);
            $table->string('field_of_study', 120)->nullable();
            $table->unsignedSmallInteger('start_year')->nullable();
            $table->unsignedSmallInteger('end_year')->nullable();
            $table->string('grade', 20)->nullable();
            $table->text('description')->nullable();
            $table->timestamps();
        });

        Schema::create('profile_links', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('label', 20);
            $table->string('url', 255);
            $table->timestamps();
        });

        Schema::create('achievements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('kind', 20);
            $table->string('title', 150);
            $table->string('issuer', 120)->nullable();
            $table->string('date', 7)->nullable();
            $table->string('url', 255)->nullable();
            $table->text('description')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('achievements');
        Schema::dropIfExists('profile_links');
        Schema::dropIfExists('educations');
        Schema::dropIfExists('experiences');
    }
};
