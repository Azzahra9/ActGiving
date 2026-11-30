<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('campaigns')) {
            return;
        }

        Schema::table('campaigns', function (Blueprint $table) {
            if (! Schema::hasColumn('campaigns', 'stop_reason')) {
                $table->text('stop_reason')->nullable();
            }
            if (! Schema::hasColumn('campaigns', 'admin_note')) {
                $table->text('admin_note')->nullable();
            }
            if (! Schema::hasColumn('campaigns', 'stopped_at')) {
                $table->timestamp('stopped_at')->nullable();
            }
        });

        $driver = DB::getDriverName();
        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE campaigns DROP CONSTRAINT IF EXISTS campaigns_status_check;');
            DB::statement("ALTER TABLE campaigns ADD CONSTRAINT campaigns_status_check CHECK (status IN ('draft', 'pending', 'active', 'rejected', 'closed', 'completed', 'suspended', 'stopped'));");
        } elseif ($driver === 'mysql' || $driver === 'mariadb') {
            DB::statement("ALTER TABLE campaigns MODIFY COLUMN status ENUM('draft', 'pending', 'active', 'rejected', 'closed', 'completed', 'suspended', 'stopped') NOT NULL DEFAULT 'pending'");
        } else {
            Schema::table('campaigns', function (Blueprint $table) {
                $table->enum('status', ['draft', 'pending', 'active', 'rejected', 'closed', 'completed', 'suspended', 'stopped'])
                    ->default('pending')
                    ->change();
            });
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('campaigns')) {
            return;
        }

        Schema::table('campaigns', function (Blueprint $table) {
            foreach (['stopped_at', 'admin_note', 'stop_reason'] as $col) {
                if (Schema::hasColumn('campaigns', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
