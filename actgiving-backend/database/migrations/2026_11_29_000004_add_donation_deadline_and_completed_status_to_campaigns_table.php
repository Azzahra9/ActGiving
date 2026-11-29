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
        if (! Schema::hasTable('campaigns')) {
            return;
        }

        Schema::table('campaigns', function (Blueprint $table) {
            if (! Schema::hasColumn('campaigns', 'donation_deadline')) {
                $table->date('donation_deadline')->nullable()->after('activity_date');
            }
            if (! Schema::hasColumn('campaigns', 'is_donation_closed')) {
                $table->boolean('is_donation_closed')->default(false)->after('donation_deadline');
            }
            if (! Schema::hasColumn('campaigns', 'deadline_extension_count')) {
                $table->integer('deadline_extension_count')->default(0)->after('is_donation_closed');
            }
            if (! Schema::hasColumn('campaigns', 'deadline_extension_logs')) {
                $table->json('deadline_extension_logs')->nullable()->after('deadline_extension_count');
            }
        });

        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE campaigns DROP CONSTRAINT IF EXISTS campaigns_status_check;');
            DB::statement("ALTER TABLE campaigns ADD CONSTRAINT campaigns_status_check CHECK (status IN ('draft', 'pending', 'active', 'rejected', 'closed', 'completed', 'suspended'));");
        } elseif ($driver === 'mysql' || $driver === 'mariadb') {
            DB::statement("ALTER TABLE campaigns MODIFY COLUMN status ENUM('draft', 'pending', 'active', 'rejected', 'closed', 'completed', 'suspended') NOT NULL DEFAULT 'pending'");
        } else {
            Schema::table('campaigns', function (Blueprint $table) {
                $table->enum('status', ['draft', 'pending', 'active', 'rejected', 'closed', 'completed', 'suspended'])
                    ->default('pending')
                    ->change();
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

        Schema::table('campaigns', function (Blueprint $table) {
            foreach (['deadline_extension_logs', 'deadline_extension_count', 'is_donation_closed', 'donation_deadline'] as $col) {
                if (Schema::hasColumn('campaigns', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
