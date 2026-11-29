<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class VolunteerProfileReadinessTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_cannot_update_profile(): void
    {
        $this->patchJson('/api/auth/profile', [
            'name' => 'Relawan Uji',
            'phone_whatsapp' => '+62 812-3456-7890',
        ])->assertStatus(401);
    }

    public function test_login_and_me_include_volunteer_readiness_fields(): void
    {
        $user = User::factory()->create([
            'email' => 'relawan@example.com',
            'password' => Hash::make('password123'),
            'phone_whatsapp' => '081234567890',
            'city_domicile' => 'Surabaya',
            'skills' => ['Pertolongan Pertama (P3K)', 'Logistik Bencana'],
        ]);

        $loginRes = $this->postJson('/api/auth/login', [
            'email' => 'relawan@example.com',
            'password' => 'password123',
        ])->assertOk();

        $loginRes->assertJsonPath('data.user.phone_whatsapp', '081234567890')
            ->assertJsonPath('data.user.city_domicile', 'Surabaya')
            ->assertJsonPath('data.user.skills', ['Pertolongan Pertama (P3K)', 'Logistik Bencana']);

        $token = $loginRes->json('data.token');

        $this->withToken($token)
            ->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('data.phone_whatsapp', '081234567890')
            ->assertJsonPath('data.city_domicile', 'Surabaya')
            ->assertJsonPath('data.skills', ['Pertolongan Pertama (P3K)', 'Logistik Bencana']);
    }

    public function test_authenticated_user_can_update_profile_and_skills(): void
    {
        $user = User::factory()->create([
            'name' => 'Relawan Lama',
            'phone_whatsapp' => null,
            'city_domicile' => null,
            'skills' => null,
        ]);

        $response = $this->actingAs($user, 'sanctum')->patchJson('/api/auth/profile', [
            'name' => 'Relawan Siaga',
            'phone_whatsapp' => '+62 811-2233-4455',
            'city_domicile' => 'Yogyakarta',
            'skills' => [
                '  Pertolongan Pertama (P3K) ',
                'pertolongan pertama (p3k)',
                'Evakuasi Air',
                '',
            ],
        ]);

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.name', 'Relawan Siaga')
            ->assertJsonPath('data.phone_whatsapp', '+62 811-2233-4455')
            ->assertJsonPath('data.city_domicile', 'Yogyakarta')
            ->assertJsonPath('data.skills', ['Pertolongan Pertama (P3K)', 'Evakuasi Air']);

        $user->refresh();
        $this->assertSame('Relawan Siaga', $user->name);
        $this->assertSame('+62 811-2233-4455', $user->phone_whatsapp);
        $this->assertSame('Yogyakarta', $user->city_domicile);
        $this->assertSame(['Pertolongan Pertama (P3K)', 'Evakuasi Air'], $user->skills);

        // Verify clearing skills and readiness endpoint alias
        $this->actingAs($user, 'sanctum')->putJson('/api/profile/readiness', [
            'city_domicile' => 'Makassar',
            'skills' => [],
        ])->assertOk()
            ->assertJsonPath('data.city_domicile', 'Makassar')
            ->assertJsonPath('data.skills', []);
    }

    public function test_profile_update_validates_inputs(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user, 'sanctum')->patchJson('/api/auth/profile', [
            'name' => '',
            'phone_whatsapp' => 'not-a-phone-number',
            'skills' => 'bukan-array',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['name', 'phone_whatsapp', 'skills']);

        $this->actingAs($user, 'sanctum')->patchJson('/api/auth/profile', [
            'skills' => [12345],
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['skills.0']);
    }
}
