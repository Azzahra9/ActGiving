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
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AdminManagementAndLpjMediaTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_reject_lpj_with_reason_and_initiator_revision_resets_to_pending(): void
    {
        Storage::fake('public');

        $admin = User::create([
            'name' => 'Admin Moderator',
            'email' => 'admin_lpj_reject@actgiving.com',
            'password' => Hash::make('password123'),
            'role' => 'admin',
            'is_verified' => true,
        ]);

        $initiator = User::create([
            'name' => 'Inisiator LPJ',
            'email' => 'inisiator_lpj_reject@actgiving.com',
            'password' => Hash::make('password123'),
            'role' => 'user',
            'is_verified' => true,
        ]);

        $category = Category::create(['category_name' => 'Kemanusiaan']);

        $campaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Bantuan Pangan Darurat',
            'description' => 'Penyaluran bantuan pangan untuk warga terdampak.',
            'target_amount' => 10000000,
            'current_amount' => 5000000,
            'location' => 'Jakarta',
            'status' => 'active',
            'campaign_mode' => 'both',
        ]);

        Disbursement::create([
            'campaign_id' => $campaign->id,
            'user_id' => $initiator->id,
            'amount' => 2500000,
            'bank_name' => 'BCA',
            'bank_account' => '1234567890',
            'account_number' => '1234567890',
            'account_name' => 'Inisiator LPJ',
            'status' => 'approved',
        ]);

        $docPhoto = UploadedFile::fake()->image('kegiatan.jpg', 600, 600);
        $receiptPhoto = UploadedFile::fake()->image('kuitansi.jpg', 600, 600);

        $createRes = $this->actingAs($initiator, 'sanctum')->post("/api/campaigns/{$campaign->id}/lpj", [
            'title' => 'LPJ Tahap 1',
            'description' => 'Pembelian dan distribusi paket sembako kepada warga sekitar.',
            'total_realisasi' => 2500000,
            'beneficiaries_count' => 80,
            'documentation_photos' => [$docPhoto],
            'receipt_photos' => [$receiptPhoto],
        ], ['Accept' => 'application/json']);

        $createRes->assertStatus(201);
        $lpjId = $createRes->json('data.lpj_report.id');
        $this->assertCount(1, $createRes->json('data.lpj_report.documentation_photos'));
        $this->assertCount(1, $createRes->json('data.lpj_report.receipt_photos'));

        // Penolakan tanpa alasan minimal 5 karakter harus ditolak validasi (422)
        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/admin/lpj/{$lpjId}/reject", [
                'rejection_reason' => 'abc',
            ])
            ->assertStatus(422);

        // Penolakan dengan alasan valid
        $rejectRes = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/admin/lpj/{$lpjId}/reject", [
                'rejection_reason' => 'Foto kuitansi buram dan nominal tidak terbaca jelas.',
            ]);

        $rejectRes->assertStatus(200)
            ->assertJsonPath('data.status', 'rejected')
            ->assertJsonPath('data.rejection_reason', 'Foto kuitansi buram dan nominal tidak terbaca jelas.');

        // Penolakan ganda saat LPJ sudah berstatus rejected harus ditolak dengan HTTP 422
        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/admin/lpj/{$lpjId}/reject", [
                'rejection_reason' => 'Alasan penolakan ulang yang tidak seharusnya diproses.',
            ])
            ->assertStatus(422)
            ->assertJsonPath('message', 'LPJ ini sudah dalam status ditolak dan sedang menunggu revisi inisiator.');

        // Inisiator merevisi LPJ yang sama -> status kembali pending dan rejection_reason dibersihkan
        $newReceipt = UploadedFile::fake()->image('kuitansi_jelas.jpg', 800, 800);
        $reviseRes = $this->actingAs($initiator, 'sanctum')->post("/api/lpjs/{$lpjId}", [
            '_method' => 'PUT',
            'title' => 'LPJ Tahap 1 (Revisi)',
            'description' => 'Revisi lampiran kuitansi yang lebih jelas dan rincian pembelanjaan.',
            'receipt_photos' => [$newReceipt],
        ], ['Accept' => 'application/json']);

        $reviseRes->assertStatus(200)
            ->assertJsonPath('data.id', $lpjId)
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.rejection_reason', null);

        $fresh = LpjReport::find($lpjId);
        $this->assertCount(1, $fresh->documentation_photos);
        $this->assertCount(2, $fresh->receipt_photos);
    }

    public function test_volunteer_only_campaign_lpj_succeeds_without_receipt_photos(): void
    {
        Storage::fake('public');

        $initiator = User::create([
            'name' => 'Inisiator Aksi Lapangan',
            'email' => 'inisiator_vol_lpj@actgiving.com',
            'password' => Hash::make('password123'),
            'role' => 'user',
            'is_verified' => true,
        ]);

        $category = Category::create(['category_name' => 'Lingkungan']);

        $campaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Aksi Tanam Mangrove Bersama Relawan',
            'description' => 'Menanam bibit mangrove bersama komunitas lokal.',
            'target_amount' => 0,
            'current_amount' => 0,
            'target_volunteers' => 20,
            'current_volunteers' => 15,
            'location' => 'Semarang',
            'status' => 'active',
            'campaign_mode' => 'volunteer_only',
        ]);

        CampaignSchedule::create([
            'campaign_id' => $campaign->id,
            'event_date' => now('Asia/Jakarta')->subDay()->format('Y-m-d'),
            'start_time' => '07:00',
            'end_time' => '12:00',
            'title' => 'Penanaman Bibit Tahap 1',
            'description_tasks' => 'Menanam 500 bibit mangrove',
        ]);

        $docPhoto = UploadedFile::fake()->image('kegiatan_tanam.jpg', 700, 700);

        $response = $this->actingAs($initiator, 'sanctum')->post("/api/campaigns/{$campaign->id}/lpj", [
            'title' => 'Dokumentasi Penanaman Mangrove',
            'description' => 'Kegiatan penanaman 500 bibit mangrove berjalan lancar bersama relawan.',
            'volunteers_involved' => 15,
            'beneficiaries_count' => 120,
            'documentation_photos' => [$docPhoto],
        ], ['Accept' => 'application/json']);

        $response->assertStatus(201)
            ->assertJsonPath('data.lpj_report.status', 'pending');

        $lpjData = $response->json('data.lpj_report');
        $this->assertEquals(0.0, (float) $lpjData['amount_spent']);
        $this->assertCount(1, $lpjData['documentation_photos']);
        $this->assertEquals([], $lpjData['receipt_photos']);
    }

    public function test_admin_user_management_suspend_delete_and_summary_counts(): void
    {
        $admin = User::create([
            'name' => 'Super Admin',
            'email' => 'admin_users_mgmt@actgiving.com',
            'password' => Hash::make('password123'),
            'role' => 'admin',
            'is_verified' => true,
        ]);

        $targetUser = User::create([
            'name' => 'Pengguna Target',
            'email' => 'target_user@actgiving.com',
            'password' => Hash::make('password123'),
            'phone_whatsapp' => '081234567890',
            'identity_doc_url' => 'https://example.com/ktp-rahasia.jpg',
            'role' => 'user',
            'is_verified' => false,
        ]);

        // 1. GET /api/admin/users mengembalikan field tanpa dokumen legalitas
        $listRes = $this->actingAs($admin, 'sanctum')->getJson('/api/admin/users');
        $listRes->assertStatus(200);
        $usersList = $listRes->json('data.data');
        $targetRow = collect($usersList)->firstWhere('id', $targetUser->id);
        $this->assertNotNull($targetRow);
        $this->assertArrayNotHasKey('identity_doc_url', $targetRow);
        $this->assertSame('081234567890', $targetRow['phone']);
        $this->assertFalse((bool) $targetRow['is_suspended']);

        // 2. Admin tidak dapat menghentikan atau menghapus akunnya sendiri
        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/admin/users/{$admin->id}/toggle-suspend", ['reason' => 'Self test'])
            ->assertStatus(422);
        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/admin/users/{$admin->id}")
            ->assertStatus(422);

        // 3. Admin menghentikan akun targetUser dengan alasan
        $suspendRes = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/admin/users/{$targetUser->id}/toggle-suspend", [
                'reason' => 'Terindikasi pelanggaran ketentuan penggunaan platform.',
            ]);
        $suspendRes->assertStatus(200)
            ->assertJsonPath('data.is_suspended', true)
            ->assertJsonPath('data.suspension_reason', 'Terindikasi pelanggaran ketentuan penggunaan platform.');

        // Akun tersuspensi ditolak saat login dan pada rute terproteksi
        $this->postJson('/api/auth/login', [
            'email' => 'target_user@actgiving.com',
            'password' => 'password123',
        ])->assertStatus(403);

        $this->actingAs($targetUser->fresh(), 'sanctum')
            ->getJson('/api/auth/me')
            ->assertStatus(403);

        // 4. Admin mengaktifkan kembali targetUser -> bisa login lagi
        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/admin/users/{$targetUser->id}/toggle-suspend")
            ->assertStatus(200)
            ->assertJsonPath('data.is_suspended', false)
            ->assertJsonPath('data.suspension_reason', null);

        $this->postJson('/api/auth/login', [
            'email' => 'target_user@actgiving.com',
            'password' => 'password123',
        ])->assertStatus(200);

        // 5. Uji summary pending counts Admin
        $category = Category::create(['category_name' => 'Pendidikan']);
        $pendingCamp = Campaign::create([
            'user_id' => $targetUser->id,
            'category_id' => $category->id,
            'title' => 'Kampanye Pending Badge',
            'description' => 'Menunggu persetujuan.',
            'target_amount' => 1000000,
            'current_amount' => 1000000,
            'location' => 'Depok',
            'status' => 'pending',
            'campaign_mode' => 'fund_only',
        ]);
        Disbursement::create([
            'campaign_id' => $pendingCamp->id,
            'user_id' => $targetUser->id,
            'amount' => 100000,
            'bank_name' => 'BRI',
            'bank_account' => '99887766',
            'account_number' => '99887766',
            'account_name' => 'Pengguna Target',
            'status' => 'pending',
        ]);
        LpjReport::create([
            'campaign_id' => $pendingCamp->id,
            'status' => 'pending',
            'description' => 'LPJ menunggu audit admin.',
            'proof_image_url' => '',
        ]);
        CampaignDeadlineExtension::create([
            'campaign_id' => $pendingCamp->id,
            'user_id' => $targetUser->id,
            'old_deadline' => now()->addDays(5)->format('Y-m-d'),
            'new_deadline' => now()->addDays(20)->format('Y-m-d'),
            'reason' => 'Perpanjangan tahap kedua.',
            'status' => 'pending',
        ]);

        $summaryRes = $this->actingAs($admin, 'sanctum')->getJson('/api/admin/summary');
        $summaryRes->assertStatus(200)
            ->assertJsonPath('data.pending_campaigns', 1)
            ->assertJsonPath('data.pending_disbursements', 1)
            ->assertJsonPath('data.pending_lpjs', 1)
            ->assertJsonPath('data.pending_deadline_extensions', 1);

        // 6. Admin menghapus targetUser
        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/admin/users/{$targetUser->id}")
            ->assertStatus(200);
        $this->assertDatabaseMissing('users', ['id' => $targetUser->id]);
    }
}
