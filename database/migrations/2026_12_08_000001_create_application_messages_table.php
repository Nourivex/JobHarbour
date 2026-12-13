<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Pesan antara pelamar dan recruiter pemilik lowongan, satu percakapan per lamaran.
 * Peserta ditentukan dari relasi lamaran (applications.user_id dan job_vacancies.posted_by),
 * jadi tidak perlu tabel percakapan atau peserta terpisah.
 * Lampiran (maksimal satu per pesan) disimpan di disk privat dan hanya bisa diunduh lewat API oleh kedua peserta.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('application_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('application_id')->constrained('applications')->cascadeOnDelete();
            $table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();
            $table->string('sender_role', 20);
            $table->string('kind', 30)->default('general');
            $table->text('body')->nullable();
            $table->string('attachment_path')->nullable();
            $table->string('attachment_name', 200)->nullable();
            $table->string('attachment_mime', 100)->nullable();
            $table->unsignedInteger('attachment_size')->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamps();

            $table->index(['application_id', 'id']);
            $table->index(['application_id', 'sender_role', 'read_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('application_messages');
    }
};
