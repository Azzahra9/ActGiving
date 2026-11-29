<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     * Migration bersifat aman dan idempoten: memastikan kolom kesiapan relawan
     * (phone_whatsapp, city_domicile, skills) tersedia pada tabel users.
     */
    public function up(): void
    {
        if (! Schema::hasTable('users')) {
            return;
        }

        if (! Schema::hasColumn('users', 'phone_whatsapp')) {
            Schema::table('users', function (Blueprint $table) {
                $table->string('phone_whatsapp')->nullable()->after('password');
            });
        }

        if (! Schema::hasColumn('users', 'city_domicile')) {
            Schema::table('users', function (Blueprint $table) {
                $table->string('city_domicile')->nullable()->after('phone_whatsapp');
            });
        }

        if (! Schema::hasColumn('users', 'skills')) {
            Schema::table('users', function (Blueprint $table) {
                $table->json('skills')->nullable()->after('city_domicile');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasTable('users') && Schema::hasColumn('users', 'skills')) {
            Schema::table('users', function (Blueprint $table) {
                $table->dropColumn('skills');
            });
        }
    }
};
