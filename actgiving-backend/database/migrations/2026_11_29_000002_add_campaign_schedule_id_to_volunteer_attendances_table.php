<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     * Migration bersifat aman dan idempoten: menambahkan kolom campaign_schedule_id
     * pada tabel volunteer_attendances agar presensi tercatat per jadwal misi spesifik.
     */
    public function up(): void
    {
        if (! Schema::hasTable('volunteer_attendances')) {
            return;
        }

        if (! Schema::hasColumn('volunteer_attendances', 'campaign_schedule_id')) {
            Schema::table('volunteer_attendances', function (Blueprint $table) {
                $table->foreignId('campaign_schedule_id')
                    ->nullable()
                    ->after('campaign_id')
                    ->constrained('campaign_schedules')
                    ->nullOnDelete();
            });
        }

        // Pastikan index reguler pada (campaign_id, user_id) tersedia sebelum melepas unique lama
        try {
            Schema::table('volunteer_attendances', function (Blueprint $table) {
                $table->index(['campaign_id', 'user_id'], 'volunteer_attendances_campaign_user_idx');
            });
        } catch (\Throwable) {
            // Index sudah ada
        }

        // Lepaskan constraint unique lama (campaign_id, user_id) agar satu relawan dapat presensi
        // pada beberapa jadwal misi berbeda dalam satu kampanye yang sama.
        try {
            Schema::table('volunteer_attendances', function (Blueprint $table) {
                $table->dropUnique(['campaign_id', 'user_id']);
            });
        } catch (\Throwable) {
            // Constraint unique lama sudah dilepas
        }

        try {
            Schema::table('volunteer_attendances', function (Blueprint $table) {
                $table->unique(['campaign_schedule_id', 'user_id'], 'volunteer_attendances_schedule_user_unique');
            });
        } catch (\Throwable) {
            // Constraint unique baru sudah ada
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (! Schema::hasTable('volunteer_attendances')) {
            return;
        }

        try {
            Schema::table('volunteer_attendances', function (Blueprint $table) {
                $table->dropUnique('volunteer_attendances_schedule_user_unique');
            });
        } catch (\Throwable) {
        }

        if (Schema::hasColumn('volunteer_attendances', 'campaign_schedule_id')) {
            Schema::table('volunteer_attendances', function (Blueprint $table) {
                $table->dropConstrainedForeignId('campaign_schedule_id');
            });
        }
    }
};
