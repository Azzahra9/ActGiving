<?php

namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\CampaignSchedule;
use App\Models\Category;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CampaignDraftTest extends TestCase
{
    use RefreshDatabase;

    public function test_initiator_can_save_minimal_draft_without_description_location_or_first_mission(): void
    {
        $initiator = User::factory()->create();

        $response = $this->actingAs($initiator, 'sanctum')->postJson('/api/campaigns', [
            'title' => 'Draft Aksi Banjir',
            'campaign_mode' => 'both',
            'status' => 'draft',
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.title', 'Draft Aksi Banjir')
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonCount(0, 'data.schedules');

        $this->assertDatabaseHas('campaigns', [
            'title' => 'Draft Aksi Banjir',
            'status' => 'draft',
        ]);
        $this->assertEquals(0, CampaignSchedule::count());
    }

    public function test_draft_with_first_mission_data_persists_schedule(): void
    {
        $initiator = User::factory()->create();
        $category = Category::create(['category_name' => 'Sosial']);

        $response = $this->actingAs($initiator, 'sanctum')->postJson('/api/campaigns', [
            'category_id' => $category->id,
            'title' => 'Draft Dengan Misi Awal',
            'campaign_mode' => 'volunteer_only',
            'status' => 'draft',
            'first_mission_title' => 'Persiapan Posko',
            'first_mission_date' => '2026-12-28',
            'first_mission_start_time' => '08:00',
            'first_mission_end_time' => '12:00',
            'first_mission_description' => 'Menata logistik awal di posko.',
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonCount(1, 'data.schedules');

        $this->assertEquals(1, CampaignSchedule::count());
    }

    public function test_draft_is_hidden_from_public_and_rejects_donations_and_volunteers_but_visible_in_my_campaigns(): void
    {
        $initiator = User::factory()->create();
        $volunteer = User::factory()->create();
        $category = Category::create(['category_name' => 'Bencana']);

        $draft = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Draft Tersembunyi',
            'description' => null,
            'location' => null,
            'campaign_mode' => 'both',
            'target_amount' => 10000000,
            'target_volunteers' => 10,
            'status' => 'draft',
        ]);

        // Tidak muncul di endpoint publik
        $this->getJson('/api/campaigns')
            ->assertOk()
            ->assertJsonCount(0, 'data.data');

        $this->getJson('/api/campaigns?status=draft')
            ->assertOk()
            ->assertJsonCount(0, 'data.data');

        // Muncul di /api/my-campaigns milik inisiator
        $this->actingAs($initiator, 'sanctum')
            ->getJson('/api/my-campaigns')
            ->assertOk()
            ->assertJsonCount(1, 'data.data')
            ->assertJsonPath('data.data.0.status', 'draft');

        // Donasi dan pendaftaran relawan ditolak (422)
        $this->postJson('/api/donations', [
            'campaign_id' => $draft->id,
            'amount' => 50000,
        ])->assertStatus(422);

        $this->postJson('/api/donations/guest-checkout', [
            'campaign_id' => $draft->id,
            'amount' => 50000,
            'donor_name' => 'Donatur',
            'donor_email' => 'donatur@example.com',
            'payment_channel' => 'qris',
        ])->assertStatus(422);

        $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$draft->id}/volunteer-register", [
                'skills' => 'P3K',
            ])
            ->assertStatus(422);
    }

    public function test_publishing_draft_requires_complete_data_and_first_mission_unless_schedule_exists(): void
    {
        $initiator = User::factory()->create();
        $category = Category::create(['category_name' => 'Pendidikan']);

        $draftRes = $this->actingAs($initiator, 'sanctum')->postJson('/api/campaigns', [
            'category_id' => $category->id,
            'title' => 'Draft Sekolah Darurat',
            'campaign_mode' => 'both',
            'target_amount' => 15000000,
            'target_volunteers' => 10,
            'status' => 'draft',
        ])->assertStatus(201);

        $draftId = $draftRes->json('data.id');

        // Terbitkan tanpa misi pertama dan tanpa deskripsi/lokasi -> 422
        $this->actingAs($initiator, 'sanctum')
            ->putJson("/api/campaigns/{$draftId}", [
                'status' => 'active',
                'description' => 'Membangun kelas sementara untuk anak terdampak.',
                'location' => 'Cianjur',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors([
                'first_mission_title',
                'first_mission_date',
                'first_mission_start_time',
                'first_mission_end_time',
                'first_mission_description',
            ]);

        // Terbitkan dengan misi pertama dan batas akhir donasi lengkap -> 200 & dipaksa status 'pending' menunggu Admin
        $publishRes = $this->actingAs($initiator, 'sanctum')
            ->putJson("/api/campaigns/{$draftId}", [
                'status' => 'active',
                'description' => 'Membangun kelas sementara untuk anak terdampak.',
                'location' => 'Cianjur',
                'donation_deadline' => now('Asia/Jakarta')->addDays(14)->format('Y-m-d'),
                'first_mission_title' => 'Pembersihan Lahan & Tenda Belajar',
                'first_mission_date' => '2026-12-29',
                'first_mission_start_time' => '08:00',
                'first_mission_end_time' => '15:00',
                'first_mission_description' => 'Mendirikan tenda belajar dan menyusun meja lipat.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonCount(1, 'data.schedules');

        $this->assertEquals(1, CampaignSchedule::where('campaign_id', $draftId)->count());
        $this->assertEquals('pending', $publishRes->json('data.status'));

        // Selama berstatus pending, kampanye BELUM muncul di katalog publik maupun detail publik bagi non-pemilik
        $this->getJson('/api/campaigns')
            ->assertOk()
            ->assertJsonCount(0, 'data.data');
        $stranger = User::factory()->create();
        $this->actingAs($stranger, 'sanctum')
            ->getJson("/api/campaigns/{$draftId}")
            ->assertStatus(404);

        // Admin menyetujui kampanye -> status menjadi 'active' & muncul di list publik
        $admin = User::factory()->create(['role' => 'admin', 'is_verified' => true]);
        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/admin/campaigns/{$draftId}/status", ['status' => 'active'])
            ->assertOk()
            ->assertJsonPath('data.status', 'active');

        $this->getJson('/api/campaigns')
            ->assertOk()
            ->assertJsonCount(1, 'data.data')
            ->assertJsonPath('data.data.0.id', $draftId);

        // Terbitkan draft yang SUDAH punya schedule di DB tanpa mengirim ulang first_mission_* -> berhasil & masuk pending
        $draftWithSched = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Draft Sudah Punya Jadwal',
            'description' => 'Deskripsi lengkap.',
            'location' => 'Garut',
            'campaign_mode' => 'volunteer_only',
            'target_volunteers' => 5,
            'status' => 'draft',
        ]);
        CampaignSchedule::create([
            'campaign_id' => $draftWithSched->id,
            'event_date' => '2026-12-30',
            'start_time' => '09:00',
            'end_time' => '12:00',
            'title' => 'Jadwal Tersimpan',
            'description_tasks' => 'Koordinasi lapangan.',
        ]);

        $this->actingAs($initiator, 'sanctum')
            ->putJson("/api/campaigns/{$draftWithSched->id}", [
                'status' => 'active',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'pending');
    }

    public function test_draft_first_mission_is_returned_in_my_campaigns_and_upserted_without_duplicates(): void
    {
        $initiator = User::factory()->create();
        $category = Category::create(['category_name' => 'Kemanusiaan']);

        // 1. Simpan draft dengan misi pertama
        $createRes = $this->actingAs($initiator, 'sanctum')->postJson('/api/campaigns', [
            'category_id' => $category->id,
            'title' => 'Draft Posko Malam',
            'campaign_mode' => 'both',
            'status' => 'draft',
            'first_mission_title' => 'Distribusi Awal',
            'first_mission_date' => '2026-12-28',
            'first_mission_start_time' => '08:00',
            'first_mission_end_time' => '12:00',
            'first_mission_description' => 'Tugas awal relawan.',
        ])->assertStatus(201);

        $draftId = $createRes->json('data.id');

        // Pastikan GET /api/my-campaigns langsung mengembalikan schedules misi pertama
        $this->actingAs($initiator, 'sanctum')
            ->getJson('/api/my-campaigns')
            ->assertOk()
            ->assertJsonPath('data.data.0.id', $draftId)
            ->assertJsonCount(1, 'data.data.0.schedules')
            ->assertJsonPath('data.data.0.schedules.0.title', 'Distribusi Awal')
            ->assertJsonPath('data.data.0.schedules.0.start_time', '08:00')
            ->assertJsonPath('data.data.0.schedules.0.end_time', '12:00');

        // 2. Edit draft berkali-kali (termasuk jadwal melewati tengah malam 22:00 -> 02:00) -> upsert tanpa duplikasi
        $this->actingAs($initiator, 'sanctum')
            ->putJson("/api/campaigns/{$draftId}", [
                'status' => 'draft',
                'title' => 'Draft Posko Malam Revisi 1',
                'first_mission_title' => 'Distribusi Malam Revisi 1',
                'first_mission_date' => '2026-12-29',
                'first_mission_start_time' => '22:00',
                'first_mission_end_time' => '02:00',
                'first_mission_description' => 'Shift malam hingga dini hari.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonCount(1, 'data.schedules')
            ->assertJsonPath('data.schedules.0.title', 'Distribusi Malam Revisi 1')
            ->assertJsonPath('data.schedules.0.start_time', '22:00')
            ->assertJsonPath('data.schedules.0.end_time', '02:00');

        $this->actingAs($initiator, 'sanctum')
            ->putJson("/api/campaigns/{$draftId}", [
                'status' => 'draft',
                'title' => 'Draft Posko Malam Revisi 2',
                'first_mission_title' => 'Distribusi Malam Final',
                'first_mission_date' => '2026-12-30',
                'first_mission_start_time' => '21:00',
                'first_mission_end_time' => '01:00',
                'first_mission_description' => 'SOP final shift malam.',
            ])
            ->assertOk()
            ->assertJsonCount(1, 'data.schedules')
            ->assertJsonPath('data.schedules.0.title', 'Distribusi Malam Final');

        $this->assertEquals(1, CampaignSchedule::where('campaign_id', $draftId)->count());

        // 3. Menerbitkan draft dengan field misi pertama tidak lengkap -> 422
        $this->actingAs($initiator, 'sanctum')
            ->putJson("/api/campaigns/{$draftId}", [
                'status' => 'active',
                'description' => 'Deskripsi lengkap aksi malam.',
                'location' => 'Makassar',
                'target_amount' => 10000000,
                'target_volunteers' => 10,
                'donation_deadline' => now('Asia/Jakarta')->addDays(10)->format('Y-m-d'),
                'first_mission_title' => 'Distribusi Malam Final',
                'first_mission_date' => '2026-12-30',
                'first_mission_start_time' => '21:00',
                'first_mission_end_time' => '01:00',
                'first_mission_description' => '',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['first_mission_description']);

        // Menerbitkan draft dengan data lengkap -> 200, status pending, & tetap 1 schedule terupdate
        $this->actingAs($initiator, 'sanctum')
            ->putJson("/api/campaigns/{$draftId}", [
                'status' => 'active',
                'description' => 'Deskripsi lengkap aksi malam.',
                'location' => 'Makassar',
                'target_amount' => 10000000,
                'target_volunteers' => 10,
                'donation_deadline' => now('Asia/Jakarta')->addDays(10)->format('Y-m-d'),
                'first_mission_title' => 'Distribusi Malam Final Terbit',
                'first_mission_date' => '2026-12-30',
                'first_mission_start_time' => '21:00',
                'first_mission_end_time' => '01:00',
                'first_mission_description' => 'SOP final lengkap saat terbit.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonCount(1, 'data.schedules')
            ->assertJsonPath('data.schedules.0.title', 'Distribusi Malam Final Terbit');

        $this->assertEquals(1, CampaignSchedule::where('campaign_id', $draftId)->count());
    }

    public function test_admin_can_reject_with_reason_and_initiator_can_resubmit_to_pending(): void
    {
        $initiator = User::factory()->create();
        $admin = User::factory()->create(['role' => 'admin', 'is_verified' => true]);
        $category = Category::create(['category_name' => 'Sosial']);

        $createRes = $this->actingAs($initiator, 'sanctum')->postJson('/api/campaigns', [
            'category_id' => $category->id,
            'title' => 'Aksi Bantuan Warga',
            'description' => 'Deskripsi awal pengajuan.',
            'campaign_mode' => 'fund_only',
            'target_amount' => 5000000,
            'location' => 'Depok',
            'donation_deadline' => now('Asia/Jakarta')->addDays(14)->format('Y-m-d'),
            'status' => 'active',
        ])->assertStatus(201)->assertJsonPath('data.status', 'pending');

        $campaignId = $createRes->json('data.id');

        // Admin menolak dengan catatan penolakan
        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/admin/campaigns/{$campaignId}/status", [
                'status' => 'rejected',
                'rejection_reason' => 'Mohon lampirkan rincian anggaran lebih spesifik.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'rejected')
            ->assertJsonPath('data.rejection_reason', 'Mohon lampirkan rincian anggaran lebih spesifik.');

        // Tidak tayang di publik
        $this->getJson('/api/campaigns')->assertOk()->assertJsonCount(0, 'data.data');

        // Inisiator mengajukan ulang setelah revisi -> status menjadi pending & rejection_reason dibersihkan
        $this->actingAs($initiator, 'sanctum')
            ->putJson("/api/campaigns/{$campaignId}", [
                'status' => 'pending',
                'description' => 'Deskripsi revisi beserta rincian paket sembako Rp100rb x 50 KK.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.rejection_reason', null);
    }
}
