<?php

namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\CampaignDeadlineExtension;
use App\Models\CampaignSchedule;
use App\Models\Category;
use App\Models\Disbursement;
use App\Models\LpjReport;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DonationDeadlineAndLifecycleTest extends TestCase
{
    use RefreshDatabase;

    private function createUser(string $email, string $role = 'user'): User
    {
        return User::create([
            'name' => $role === 'admin' ? 'Admin Auditor' : 'Inisiator Aksi',
            'email' => $email,
            'password' => bcrypt('password123'),
            'role' => $role,
            'is_verified' => true,
        ]);
    }

    public function test_active_fund_campaign_requires_donation_deadline_while_draft_allows_empty(): void
    {
        $initiator = $this->createUser('deadline_req@actgiving.com');
        $category = Category::create(['category_name' => 'Sosial']);

        // Draft boleh tanpa donation_deadline
        $this->actingAs($initiator, 'sanctum')
            ->postJson('/api/campaigns', [
                'title' => 'Draft Donasi',
                'campaign_mode' => 'fund_only',
                'status' => 'draft',
            ])
            ->assertStatus(201);

        // Ajukan tanpa deadline (meskipun mengirim status active) wajib 422
        $this->actingAs($initiator, 'sanctum')
            ->postJson('/api/campaigns', [
                'category_id' => $category->id,
                'title' => 'Aktif Tanpa Deadline',
                'description' => 'Deskripsi lengkap',
                'location' => 'Jakarta',
                'campaign_mode' => 'fund_only',
                'target_amount' => 5000000,
                'status' => 'active',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['donation_deadline']);

        // Ajukan lengkap oleh inisiator -> dipaksa status pending dan baru aktif setelah disetujui Admin
        $admin = $this->createUser('deadline_admin@actgiving.com', 'admin');
        $pendingRes = $this->actingAs($initiator, 'sanctum')
            ->postJson('/api/campaigns', [
                'category_id' => $category->id,
                'title' => 'Pengajuan Lengkap Inisiator',
                'description' => 'Deskripsi lengkap aksi donasi',
                'location' => 'Jakarta',
                'campaign_mode' => 'fund_only',
                'target_amount' => 5000000,
                'donation_deadline' => now('Asia/Jakarta')->addDays(10)->format('Y-m-d'),
                'status' => 'active',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.status', 'pending');

        $campId = $pendingRes->json('data.id');
        $this->actingAs($initiator, 'sanctum')
            ->postJson("/api/campaigns/{$campId}/close-donation")
            ->assertStatus(422);

        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/admin/campaigns/{$campId}/status", ['status' => 'active'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'active');
    }

    public function test_donations_exceeding_target_remain_open_until_deadline_or_manual_close(): void
    {
        $initiator = $this->createUser('overtarget@actgiving.com');
        $category = Category::create(['category_name' => 'Pendidikan']);

        $campaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Beasiswa Desa',
            'description' => 'Bantuan pendidikan anak',
            'location' => 'Bandung',
            'campaign_mode' => 'fund_only',
            'target_amount' => 1000000,
            'current_amount' => 900000,
            'donation_deadline' => now('Asia/Jakarta')->addDays(5)->format('Y-m-d'),
            'status' => 'active',
        ]);

        // Donasi membuat total melebihi 100% target (900rb + 500rb = 1.4jt > 1jt)
        $res1 = $this->postJson('/api/donations', [
            'campaign_id' => $campaign->id,
            'amount' => 500000,
            'donor_name' => 'Dermawan 1',
            'donor_email' => 'd1@example.com',
        ]);
        $res1->assertStatus(201);

        $fresh = $campaign->fresh();
        $this->assertEquals('active', $fresh->status);
        $this->assertEquals(1400000.0, (float) $fresh->current_amount);
        $this->assertTrue($fresh->is_target_exceeded);
        $this->assertTrue($fresh->is_donation_open);

        // Donasi berikutnya tetap diterima walau sudah > 100%
        $this->postJson('/api/donations', [
            'campaign_id' => $campaign->id,
            'amount' => 100000,
            'donor_name' => 'Dermawan 2',
            'donor_email' => 'd2@example.com',
        ])->assertStatus(201);

        // Tutup donasi lebih awal -> status kampanye tetap active, tapi donasi baru ditolak (422)
        $this->actingAs($initiator, 'sanctum')
            ->postJson("/api/campaigns/{$campaign->id}/close-donation")
            ->assertStatus(200)
            ->assertJsonPath('data.is_donation_closed', true)
            ->assertJsonPath('data.is_donation_open', false)
            ->assertJsonPath('data.status', 'active');

        $this->postJson('/api/donations', [
            'campaign_id' => $campaign->id,
            'amount' => 50000,
            'donor_name' => 'Dermawan 3',
            'donor_email' => 'd3@example.com',
        ])->assertStatus(422);

        // Expired deadline pada kampanye lain juga menolak donasi (422)
        $expiredCampaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Tenggat Lewat',
            'description' => 'Sudah lewat tenggat',
            'location' => 'Surabaya',
            'campaign_mode' => 'fund_only',
            'target_amount' => 1000000,
            'current_amount' => 200000,
            'donation_deadline' => now('Asia/Jakarta')->subDays(2)->format('Y-m-d'),
            'status' => 'active',
        ]);

        $this->postJson('/api/donations/guest-checkout', [
            'campaign_id' => $expiredCampaign->id,
            'amount' => 50000,
            'donor_name' => 'Tamu',
            'donor_email' => 'tamu@example.com',
            'payment_channel' => 'qris',
        ])->assertStatus(422);
    }

    public function test_first_deadline_extension_auto_approved_and_second_requires_admin_moderation(): void
    {
        $initiator = $this->createUser('ext_inisiator@actgiving.com');
        $admin = $this->createUser('ext_admin@actgiving.com', 'admin');
        $category = Category::create(['category_name' => 'Kesehatan']);

        $initialDeadline = now('Asia/Jakarta')->addDays(3)->format('Y-m-d');
        $firstNewDeadline = now('Asia/Jakarta')->addDays(10)->format('Y-m-d');
        $secondNewDeadline = now('Asia/Jakarta')->addDays(20)->format('Y-m-d');

        $campaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Operasi Katarak Gratis',
            'description' => 'Penggalangan dana operasi mata',
            'location' => 'Semarang',
            'campaign_mode' => 'fund_only',
            'target_amount' => 10000000,
            'current_amount' => 4000000,
            'donation_deadline' => $initialDeadline,
            'status' => 'active',
        ]);

        // Perpanjangan ke-1 -> otomatis disetujui
        $firstRes = $this->actingAs($initiator, 'sanctum')
            ->postJson("/api/campaigns/{$campaign->id}/extend-deadline", [
                'new_deadline' => $firstNewDeadline,
                'reason' => 'Menunggu penyaluran tahap lanjutan dari donatur komunitas.',
            ]);
        $firstRes->assertStatus(200)
            ->assertJsonPath('data.auto_approved', true)
            ->assertJsonPath('data.campaign.deadline_extension_count', 1)
            ->assertJsonPath('data.campaign.donation_deadline', $firstNewDeadline);

        $freshAfter1 = $campaign->fresh();
        $this->assertEquals(1, $freshAfter1->deadline_extension_count);
        $this->assertCount(1, $freshAfter1->deadline_extension_logs);

        // Perpanjangan ke-2 -> masuk antrean Admin (pending)
        $secondRes = $this->actingAs($initiator, 'sanctum')
            ->postJson("/api/campaigns/{$campaign->id}/extend-deadline", [
                'new_deadline' => $secondNewDeadline,
                'reason' => 'Tambahan pasien lansia yang baru terdata di posko.',
            ]);
        $secondRes->assertStatus(201)
            ->assertJsonPath('data.auto_approved', false);

        $extId = $secondRes->json('data.extension_request.id');
        $this->assertDatabaseHas('campaign_deadline_extensions', [
            'id' => $extId,
            'status' => 'pending',
            'new_deadline' => $secondNewDeadline,
        ]);

        // Admin melihat antrean & log otomatis
        $adminListRes = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/admin/deadline-extensions');
        $adminListRes->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonCount(1, 'auto_logs');

        // Admin menyetujui perpanjangan ke-2
        $approveRes = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/admin/deadline-extensions/{$extId}/approve", [
                'admin_note' => 'Disetujui sesuai data verifikasi pasien baru.',
            ]);
        $approveRes->assertStatus(200)
            ->assertJsonPath('data.extension.status', 'approved')
            ->assertJsonPath('data.campaign.donation_deadline', $secondNewDeadline)
            ->assertJsonPath('data.campaign.deadline_extension_count', 2);

        $this->assertCount(2, $campaign->fresh()->deadline_extension_logs);
    }

    public function test_disbursed_balance_calculations_and_completed_status_lifecycle_rules(): void
    {
        $initiator = $this->createUser('balance_inisiator@actgiving.com');
        $admin = $this->createUser('balance_admin@actgiving.com', 'admin');
        $category = Category::create(['category_name' => 'Bencana Alam']);

        $campaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Dapur Umum & Logistik Banjir',
            'description' => 'Penyaluran makanan siap saji dan layanan posko',
            'location' => 'Bekasi',
            'campaign_mode' => 'both',
            'target_amount' => 10000000,
            'current_amount' => 8000000,
            'target_volunteers' => 10,
            'current_volunteers' => 5,
            'donation_deadline' => now('Asia/Jakarta')->addDays(4)->format('Y-m-d'),
            'status' => 'active',
        ]);

        // Jadwal masih di masa depan
        $schedule = CampaignSchedule::create([
            'campaign_id' => $campaign->id,
            'event_date' => now('Asia/Jakarta')->addDays(2)->format('Y-m-d'),
            'start_time' => '08:00',
            'end_time' => '16:00',
            'title' => 'Distribusi Tahap 1',
            'description_tasks' => 'Penyaluran paket sembako',
        ]);

        // Pencairan disetujui Rp 3.000.000 (pending tidak dihitung sebagai disbursed)
        Disbursement::create([
            'campaign_id' => $campaign->id,
            'user_id' => $initiator->id,
            'amount' => 3000000,
            'bank_name' => 'BCA',
            'bank_account' => '1234567890',
            'account_number' => '1234567890',
            'account_name' => 'Inisiator Aksi',
            'status' => 'approved',
        ]);

        Disbursement::create([
            'campaign_id' => $campaign->id,
            'user_id' => $initiator->id,
            'amount' => 1000000,
            'bank_name' => 'BCA',
            'bank_account' => '1234567890',
            'account_number' => '1234567890',
            'account_name' => 'Inisiator Aksi',
            'status' => 'pending',
        ]);

        // Cek perhitungan saldo transparan pada GET /api/campaigns/{id}
        $detailRes = $this->getJson("/api/campaigns/{$campaign->id}");
        $detailRes->assertStatus(200);
        $this->assertEquals(8000000.0, (float) $detailRes->json('data.current_amount'));
        $this->assertEquals(3000000.0, (float) $detailRes->json('data.disbursed_amount'));
        $this->assertEquals(5000000.0, (float) $detailRes->json('data.remaining_disbursable_amount'));

        // Tidak boleh selesai sebelum ada LPJ, donasi ditutup, dan jadwal selesai
        $this->actingAs($initiator, 'sanctum')
            ->postJson("/api/campaigns/{$campaign->id}/complete")
            ->assertStatus(422);

        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/admin/campaigns/{$campaign->id}/status", ['status' => 'completed'])
            ->assertStatus(422);

        // Unggah LPJ
        LpjReport::create([
            'campaign_id' => $campaign->id,
            'status' => 'verified',
            'description' => 'LPJ penyaluran tahap 1',
            'proof_image_url' => 'https://example.com/lpj.jpg',
        ]);

        // Masih ditolak karena donasi belum ditutup & jadwal belum selesai
        $this->actingAs($initiator, 'sanctum')
            ->postJson("/api/campaigns/{$campaign->id}/complete")
            ->assertStatus(422);

        // Tutup donasi, tapi jadwal masih di masa depan -> masih ditolak
        $this->actingAs($initiator, 'sanctum')
            ->postJson("/api/campaigns/{$campaign->id}/close-donation")
            ->assertStatus(200);

        $this->actingAs($initiator, 'sanctum')
            ->postJson("/api/campaigns/{$campaign->id}/complete")
            ->assertStatus(422);

        // Jadwal selesai -> kini seluruh syarat terpenuhi dan status menjadi 'completed'
        $schedule->update([
            'event_date' => now('Asia/Jakarta')->subDay()->format('Y-m-d'),
        ]);

        $this->actingAs($initiator, 'sanctum')
            ->postJson("/api/campaigns/{$campaign->id}/complete")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'completed');
    }
}
