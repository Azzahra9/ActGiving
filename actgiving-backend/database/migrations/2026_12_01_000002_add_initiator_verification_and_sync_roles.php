<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (Schema::hasTable('users')) {
            $driver = DB::getDriverName();
            if ($driver === 'pgsql') {
                DB::statement('ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;');
                DB::statement('ALTER TABLE users ALTER COLUMN role TYPE VARCHAR(50);');
            } else {
                Schema::table('users', function (Blueprint $table) {
                    $table->string('role', 50)->default('user')->change();
                });
            }

            Schema::table('users', function (Blueprint $table) {
                if (! Schema::hasColumn('users', 'is_verified')) {
                    $table->boolean('is_verified')->default(false)->after('role');
                }
                if (! Schema::hasColumn('users', 'verified_at')) {
                    $table->timestamp('verified_at')->nullable()->after('is_verified');
                }
            });

            if (Schema::hasTable('campaigns')) {
                DB::table('users')
                    ->whereIn('id', DB::table('campaigns')->select('user_id')->whereNotNull('user_id')->distinct())
                    ->where(function ($query) {
                        $query->whereNull('role')->orWhere('role', '!=', 'admin');
                    })
                    ->update(['role' => 'inisiator']);
            }
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasTable('users')) {
            $driver = DB::getDriverName();
            if ($driver === 'pgsql') {
                DB::statement('ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;');
                DB::statement('ALTER TABLE users ALTER COLUMN role TYPE VARCHAR(50);');
            } else {
                Schema::table('users', function (Blueprint $table) {
                    $table->string('role', 50)->default('user')->change();
                });
            }

            Schema::table('users', function (Blueprint $table) {
                if (Schema::hasColumn('users', 'verified_at')) {
                    $table->dropColumn('verified_at');
                }
            });
        }
    }
};
