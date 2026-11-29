<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     * Menambahkan dukungan status 'draft' pada tabel campaigns serta membuat
     * description dan location nullable agar draft dengan data minimal dapat disimpan.
     */
    public function up(): void
    {
        if (! Schema::hasTable('campaigns')) {
            return;
        }

        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE campaigns DROP CONSTRAINT IF EXISTS campaigns_status_check;');
            DB::statement("ALTER TABLE campaigns ADD CONSTRAINT campaigns_status_check CHECK (status IN ('draft', 'pending', 'active', 'rejected', 'closed', 'suspended'));");
            DB::statement('ALTER TABLE campaigns ALTER COLUMN description DROP NOT NULL;');
            DB::statement('ALTER TABLE campaigns ALTER COLUMN location DROP NOT NULL;');
        } elseif ($driver === 'mysql' || $driver === 'mariadb') {
            DB::statement("ALTER TABLE campaigns MODIFY COLUMN status ENUM('draft', 'pending', 'active', 'rejected', 'closed', 'suspended') NOT NULL DEFAULT 'pending'");
            Schema::table('campaigns', function (Blueprint $table) {
                $table->text('description')->nullable()->change();
                $table->string('location')->nullable()->change();
            });
        } else {
            // SQLite & driver lain: rebuild tabel secara aman lewat Schema::table
            Schema::table('campaigns', function (Blueprint $table) {
                $table->enum('status', ['draft', 'pending', 'active', 'rejected', 'closed', 'suspended'])
                    ->default('pending')
                    ->change();
                $table->text('description')->nullable()->change();
                $table->string('location')->nullable()->change();
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (! Schema::hasTable('campaigns')) {
            return;
        }

        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE campaigns DROP CONSTRAINT IF EXISTS campaigns_status_check;');
            DB::statement("ALTER TABLE campaigns ADD CONSTRAINT campaigns_status_check CHECK (status IN ('pending', 'active', 'rejected', 'closed', 'suspended'));");
        }
    }
};
