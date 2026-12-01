<?php

namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\Category;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class InitiatorVerificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_relawan_creating_campaign_auto_promotes_to_unverified_inisiator(): void
    {
        $category = Category::create([
            'category_name' => 'Pendidikan',
        ]);

        $user = User::create([
            'name' => 'Izza Relawan',
            'email' => 'izza@example.com',
            'password' => Hash::make('password123'),
            'role' => 'relawan',
            'is_verified' => false,
        ]);

        Sanctum::actingAs($user);

        $response = $this->postJson('/api/campaigns', [
            'category_id' => $category->id,
            'title' => 'Bantu Buku Pelajar Daerah',
            'description' => 'Penggalangan dana untuk buku pelajaran.',
            'campaign_mode' => 'fund_only',
            'target_amount' => 5000000,
            'location' => 'Bandung',
            'donation_deadline' => now()->addDays(14)->toDateString(),
            'status' => 'pending',
        ]);

        $response->assertStatus(201)
            ->assertJson(['success' => true]);

        $user->refresh();
        $this->assertSame('inisiator', $user->role);
        $this->assertFalse((bool) $user->is_verified);
    }

    public function test_admin_can_verify_initiator_and_public_campaign_reflects_verified_status(): void
    {
        $category = Category::create([
            'category_name' => 'Kemanusiaan',
        ]);

        $admin = User::create([
            'name' => 'Admin System',
            'email' => 'admin@actgiving.com',
            'password' => Hash::make('admin123'),
            'role' => 'admin',
            'is_verified' => true,
        ]);

        $initiator = User::create([
            'name' => 'Izza Inisiator',
            'email' => 'izza.init@example.com',
            'password' => Hash::make('password123'),
            'role' => 'inisiator',
            'is_verified' => false,
        ]);

        $campaign = Campaign::create([
            'user_id' => $initiator->id,
            'category_id' => $category->id,
            'title' => 'Aksi Peduli Banjir',
            'description' => 'Bantuan logistik darurat.',
            'campaign_mode' => 'fund_only',
            'target_amount' => 10000000,
            'current_amount' => 0,
            'target_volunteers' => 0,
            'current_volunteers' => 0,
            'location' => 'Jakarta',
            'donation_deadline' => now()->addDays(20)->toDateString(),
            'status' => 'active',
        ]);

        // Public campaign initially shows is_verified = false
        $publicBefore = $this->getJson("/api/campaigns/{$campaign->id}");
        $publicBefore->assertStatus(200)
            ->assertJsonPath('data.user.role', 'inisiator')
            ->assertJsonPath('data.user.is_verified', false);

        // Admin sees unverified_initiators in summary and in /api/admin/initiators
        Sanctum::actingAs($admin);

        $summaryRes = $this->getJson('/api/admin/summary');
        $summaryRes->assertStatus(200)
            ->assertJsonPath('data.unverified_initiators', 1);

        $listRes = $this->getJson('/api/admin/initiators');
        $listRes->assertStatus(200)
            ->assertJsonPath('data.0.id', $initiator->id)
            ->assertJsonPath('data.0.is_verified', false);

        // Admin verifies initiator
        $verifyRes = $this->postJson("/api/admin/users/{$initiator->id}/toggle-verify");
        $verifyRes->assertStatus(200)
            ->assertJsonPath('data.is_verified', true);

        $initiator->refresh();
        $this->assertTrue((bool) $initiator->is_verified);
        $this->assertNotNull($initiator->verified_at);

        // Public campaign list & detail now show is_verified = true
        $publicAfter = $this->getJson("/api/campaigns/{$campaign->id}");
        $publicAfter->assertStatus(200)
            ->assertJsonPath('data.user.is_verified', true);

        $publicListAfter = $this->getJson('/api/campaigns');
        $publicListAfter->assertStatus(200)
            ->assertJsonPath('data.data.0.user.is_verified', true);

        // Summary unverified_initiators is now 0
        $summaryAfter = $this->getJson('/api/admin/summary');
        $summaryAfter->assertStatus(200)
            ->assertJsonPath('data.unverified_initiators', 0);
    }
}
