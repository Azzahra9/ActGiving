<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $tableName = Schema::hasTable('lpj_reports')
            ? 'lpj_reports'
            : (Schema::hasTable('lpjs') ? 'lpjs' : null);

        if (! $tableName) {
            return;
        }

        Schema::table($tableName, function (Blueprint $table) use ($tableName) {
            if (! Schema::hasColumn($tableName, 'documentation_photos')) {
                $table->json('documentation_photos')->nullable()->after('activity_photos');
            }
            if (! Schema::hasColumn($tableName, 'receipt_photos')) {
                $table->json('receipt_photos')->nullable()->after('documentation_photos');
            }
            if (! Schema::hasColumn($tableName, 'rejection_reason')) {
                $table->text('rejection_reason')->nullable()->after('status');
            }
        });
    }

    public function down(): void
    {
        $tableName = Schema::hasTable('lpj_reports')
            ? 'lpj_reports'
            : (Schema::hasTable('lpjs') ? 'lpjs' : null);

        if (! $tableName) {
            return;
        }

        Schema::table($tableName, function (Blueprint $table) use ($tableName) {
            $dropCols = [];
            foreach (['documentation_photos', 'receipt_photos', 'rejection_reason'] as $col) {
                if (Schema::hasColumn($tableName, $col)) {
                    $dropCols[] = $col;
                }
            }
            if (! empty($dropCols)) {
                $table->dropColumn($dropCols);
            }
        });
    }
};
