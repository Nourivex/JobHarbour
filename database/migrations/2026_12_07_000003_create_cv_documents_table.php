<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Dokumen CV milik pelamar yang disimpan di profil dan bisa dipakai ulang saat melamar.
 * Berkas disimpan di disk privat (storage/app/private), hanya bisa diunduh lewat API oleh pemiliknya.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cv_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('name', 150);
            $table->string('path', 255);
            $table->unsignedInteger('size');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cv_documents');
    }
};
