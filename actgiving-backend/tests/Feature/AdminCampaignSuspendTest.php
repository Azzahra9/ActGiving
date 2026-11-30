<?php

namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\Category;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminCampaignSuspendTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_suspend_campaign_via_suspend_endpoint(): void
    {
        $user = User::factory()->create();
        $admin = User::factory()->create(['role' => 'admin']);
        $cat = Category::firstOrCreate(['category_name' => 'Kemanusiaan']);
        $camp = Campaign::create([
            'user_id' => $user->id,
            'category_id' => $cat->id,
            'title' => 'Kampanye Pelanggaran Indikasi Fiktif',
            'description' => 'Deskripsi kampanye',
            'location' => 'Jakarta',
            'status' => 'active',
            'campaign_mode' => 'both',
        ]);

        $response = $this->actingAs($admin, 'sanctum')->patchJson("/api/admin/campaigns/{$camp->id}/suspend", [
            'reason' => 'Ditemukan indikasi penipuan dan data fiktif',
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
            ]);

        $this->assertEquals('suspended', $camp->fresh()->status);
    }

    public function test_admin_can_set_status_to_suspended_via_status_endpoint(): void
    {
        $user = User::factory()->create();
        $admin = User::factory()->create(['role' => 'admin']);
        $cat = Category::firstOrCreate(['category_name' => 'Kemanusiaan']);
        $camp = Campaign::create([
            'user_id' => $user->id,
            'category_id' => $cat->id,
            'title' => 'Kampanye Melanggar',
            'description' => 'Deskripsi kampanye',
            'location' => 'Jakarta',
            'status' => 'active',
            'campaign_mode' => 'both',
        ]);

        $response = $this->actingAs($admin, 'sanctum')->patchJson("/api/admin/campaigns/{$camp->id}/status", [
            'status' => 'suspended',
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
            ]);

        $this->assertEquals('suspended', $camp->fresh()->status);
    }

    public function test_suspended_campaign_does_not_appear_on_public_campaigns(): void
    {
        $user = User::factory()->create();
        $cat = Category::firstOrCreate(['category_name' => 'Kemanusiaan']);
        $activeCamp = Campaign::create([
            'user_id' => $user->id,
            'category_id' => $cat->id,
            'title' => 'Kampanye Sah Aktif',
            'description' => 'Deskripsi kampanye',
            'location' => 'Jakarta',
            'status' => 'active',
            'campaign_mode' => 'both',
        ]);
        $suspendedCamp = Campaign::create([
            'user_id' => $user->id,
            'category_id' => $cat->id,
            'title' => 'Kampanye Yang Disuspend',
            'description' => 'Deskripsi kampanye',
            'location' => 'Jakarta',
            'status' => 'suspended',
            'campaign_mode' => 'both',
        ]);

        $response = $this->getJson('/api/campaigns');
        $response->assertStatus(200);

        $titles = collect($response->json('data.data') ?? $response->json('data'))->pluck('title')->toArray();
        $this->assertContains('Kampanye Sah Aktif', $titles);
        $this->assertNotContains('Kampanye Yang Disuspend', $titles);
    }

    public function test_admin_suspend_requires_reason_and_exposes_stop_reason_in_initiator_campaigns(): void
    {
        $initiator = User::factory()->create();
        $admin = User::factory()->create(['role' => 'admin']);
        $cat = Category::firstOrCreate(['category_name' => 'Kemanusiaan']);

        $camp = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $cat->id,
            'title' => 'Kampanye Terindikasi Pelanggaran',
            'description' => 'Deskripsi kampanye aktif.',
            'location' => 'Surabaya',
            'status' => 'active',
            'campaign_mode' => 'both',
            'target_amount' => 10000000,
            'target_volunteers' => 10,
            'donation_deadline' => now('Asia/Jakarta')->addDays(10)->format('Y-m-d'),
        ]);

        // Tanpa alasan yang valid (< 5 karakter) -> 422
        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/admin/campaigns/{$camp->id}/suspend", ['reason' => 'abc'])
            ->assertStatus(422);

        // Hentikan dengan alasan valid -> simpan stop_reason, admin_note, stopped_at, tutup donasi
        $reasonText = 'Terindikasi laporan fiktif dan memerlukan audit dokumen ulang.';
        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/admin/campaigns/{$camp->id}/suspend", ['reason' => $reasonText])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'suspended')
            ->assertJsonPath('data.stop_reason', $reasonText)
            ->assertJsonPath('data.admin_note', $reasonText);

        $fresh = $camp->fresh();
        $this->assertNotNull($fresh->stopped_at);
        $this->assertFalse($fresh->is_donation_open);

        // Donasi dan pendaftaran relawan baru ditolak (422)
        $this->postJson('/api/donations', [
            'campaign_id' => $camp->id,
            'amount' => 50000,
        ])->assertStatus(422);

        $volunteer = User::factory()->create();
        $this->actingAs($volunteer, 'sanctum')
            ->postJson("/api/campaigns/{$camp->id}/volunteer-register", ['skills' => 'Logistik'])
            ->assertStatus(422);

        // Alasan penghentian tampil pada /api/my-campaigns milik inisiator
        $this->actingAs($initiator, 'sanctum')
            ->getJson('/api/my-campaigns')
            ->assertOk()
            ->assertJsonPath('data.data.0.status', 'suspended')
            ->assertJsonPath('data.data.0.stop_reason', $reasonText)
            ->assertJsonPath('data.data.0.admin_note', $reasonText);
    }
}
