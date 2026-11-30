<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\ResetPasswordMail;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * @group Authentication
 *
 * Endpoint untuk registrasi, login, logout, dan reset kata sandi.
 */
class AuthController extends Controller
{
    /**
     * Register User Baru
     *
     * Membuat akun baru. Akun dapat berfungsi sebagai Inisiator kampanye maupun Relawan.
     *
     * @unauthenticated
     */
    public function register(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users,email',
            'password' => 'required|string|min:8|confirmed',
            'phone_whatsapp' => 'nullable|string|max:20',
            'city_domicile' => 'nullable|string|max:100',
            'identity_doc_url' => 'nullable|string|url',
        ]);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => Hash::make($validated['password']),
            'phone_whatsapp' => $validated['phone_whatsapp'] ?? null,
            'city_domicile' => $validated['city_domicile'] ?? null,
            'skills' => [],
            'identity_doc_url' => $validated['identity_doc_url'] ?? null,
            'is_verified' => false,
            'role' => 'user',
        ]);

        $token = $user->createToken('auth_token')->plainTextToken;

        return response()->json([
            'success' => true,
            'message' => 'Registrasi berhasil',
            'data' => [
                'user' => $user,
                'token' => $token,
                'token_type' => 'Bearer',
            ],
        ], 201);
    }

    /**
     * Login Pengguna & Penerbitan Token Sanctum.
     */
    public function login(Request $request): JsonResponse
    {
        $request->validate([
            'email' => 'required|string|email',
            'password' => 'required|string',
        ]);

        $email = strtolower(trim($request->email));
        $user = User::whereRaw('LOWER(email) = ?', [$email])->first();

        if (! $user || ! Hash::check($request->password, $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['Kredensial yang diberikan tidak cocok dengan data kami.'],
            ]);
        }

        if ((bool) ($user->is_suspended ?? false)) {
            $reason = trim((string) ($user->suspension_reason ?? ''));
            $suspendMsg = 'Akun Anda telah dihentikan sementara oleh Administrator platform.';
            if ($reason !== '') {
                $suspendMsg .= " Alasan: {$reason}";
            }

            return response()->json([
                'success' => false,
                'message' => $suspendMsg,
                'is_suspended' => true,
                'suspension_reason' => $reason !== '' ? $reason : null,
                'errors' => [
                    'email' => [$suspendMsg],
                ],
            ], 403);
        }

        $token = $user->createToken('auth_token')->plainTextToken;

        return response()->json([
            'success' => true,
            'message' => 'Login berhasil',
            'data' => [
                'user' => $user,
                'token' => $token,
                'token_type' => 'Bearer',
            ],
        ]);
    }

    /**
     * Dapatkan Profil User yang Sedang Login.
     */
    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $request->user(),
        ]);
    }

    /**
     * Perbarui Profil & Data Kesiapan Operasional User yang Sedang Login.
     */
    public function updateProfile(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'phone_whatsapp' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+\-\s().]{6,30}$/'],
            'whatsapp' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+\-\s().]{6,30}$/'],
            'phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+\-\s().]{6,30}$/'],
            'city_domicile' => 'nullable|string|max:100',
            'domicile' => 'nullable|string|max:100',
            'city' => 'nullable|string|max:100',
            'skills' => 'nullable|array|max:30',
            'skills.*' => 'nullable|string|max:100',
        ], [
            'name.required' => 'Nama lengkap tidak boleh kosong.',
            'phone_whatsapp.regex' => 'Format nomor WhatsApp tidak valid (gunakan 6-30 karakter angka, +, -, atau spasi).',
            'whatsapp.regex' => 'Format nomor WhatsApp tidak valid (gunakan 6-30 karakter angka, +, -, atau spasi).',
            'phone.regex' => 'Format nomor WhatsApp tidak valid (gunakan 6-30 karakter angka, +, -, atau spasi).',
            'skills.array' => 'Daftar keahlian harus berupa array.',
            'skills.*.string' => 'Setiap keahlian harus berupa teks.',
            'skills.*.max' => 'Setiap keahlian maksimal 100 karakter.',
        ]);

        /** @var User $user */
        $user = $request->user();

        if (array_key_exists('name', $validated)) {
            $user->name = trim($validated['name']);
        }

        foreach (['phone_whatsapp', 'whatsapp', 'phone'] as $phoneKey) {
            if (array_key_exists($phoneKey, $validated)) {
                $rawPhone = $validated[$phoneKey];
                $user->phone_whatsapp = filled($rawPhone) ? trim((string) $rawPhone) : null;
                break;
            }
        }

        foreach (['city_domicile', 'domicile', 'city'] as $cityKey) {
            if (array_key_exists($cityKey, $validated)) {
                $rawCity = $validated[$cityKey];
                $user->city_domicile = filled($rawCity) ? trim((string) $rawCity) : null;
                break;
            }
        }

        if (array_key_exists('skills', $validated)) {
            $normalizedSkills = [];
            $seen = [];

            foreach (($validated['skills'] ?? []) as $item) {
                $trimmed = trim((string) $item);
                if ($trimmed === '') {
                    continue;
                }
                $key = mb_strtolower($trimmed);
                if (isset($seen[$key])) {
                    continue;
                }
                $seen[$key] = true;
                $normalizedSkills[] = $trimmed;
            }

            $user->skills = array_values($normalizedSkills);
        }

        $user->save();
        $user->refresh();

        return response()->json([
            'success' => true,
            'message' => 'Data kesiapan operasional berhasil diperbarui.',
            'data' => $user,
        ]);
    }

    /**
     * Logout & Revoke Token Sanctum.
     */
    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json([
            'success' => true,
            'message' => 'Logout berhasil. Token telah dicabut.',
        ]);
    }

    /**
     * FR-05: Lupa Kata Sandi (Generate Token Reset Password - Kadaluwarsa 60 Menit & Kirim Email).
     */
    public function forgotPassword(Request $request): JsonResponse
    {
        $request->validate([
            'email' => 'required|email|exists:users,email',
        ]);

        $token = Str::random(64);

        // Simpan / replace token pada tabel password_reset_tokens
        DB::table('password_reset_tokens')->updateOrInsert(
            ['email' => $request->email],
            [
                'token' => Hash::make($token),
                'created_at' => Carbon::now(),
            ]
        );

        $frontendUrl = env('FRONTEND_URL', 'http://localhost:3000');
        $resetUrl = rtrim($frontendUrl, '/') . '/?token=' . $token . '&email=' . urlencode($request->email);

        // Kirim email notifikasi reset kata sandi
        try {
            Mail::to($request->email)->send(new ResetPasswordMail($token, $request->email, $resetUrl));
        } catch (\Throwable $e) {
            Log::error('Gagal mengirimkan email reset password: ' . $e->getMessage());
        }

        $data = [
            'email' => $request->email,
            'expires_in_minutes' => 60,
        ];

        // Token HANYA boleh tampil di lingkungan lokal/testing (simulasi email & UAT).
        // Di production token cukup dikirim lewat email, kalau tidak siapa pun bisa reset akun orang lain.
        if (app()->environment(['local', 'testing'])) {
            $data['reset_token'] = $token;
            $data['reset_url'] = $resetUrl;
        }

        return response()->json([
            'success' => true,
            'message' => 'Tautan dan token reset kata sandi berhasil dikirim ke email Anda (berlaku 60 menit).',
            'data' => $data,
        ]);
    }

    /**
     * FR-05: Reset Kata Sandi Menggunakan Token.
     */
    public function resetPassword(Request $request): JsonResponse
    {
        $request->validate([
            'email' => 'required|email|exists:users,email',
            'token' => 'required|string',
            'password' => 'required|string|min:8|confirmed',
        ]);

        $record = DB::table('password_reset_tokens')
            ->where('email', $request->email)
            ->first();

        if (! $record) {
            return response()->json([
                'success' => false,
                'message' => 'Permintaan reset kata sandi tidak ditemukan.',
            ], 404);
        }

        // Cek masa kadaluwarsa (60 menit)
        if (Carbon::parse($record->created_at)->addMinutes(60)->isPast()) {
            DB::table('password_reset_tokens')->where('email', $request->email)->delete();

            return response()->json([
                'success' => false,
                'message' => 'Token reset kata sandi telah kadaluwarsa. Silakan ajukan ulang.',
            ], 400);
        }

        // Verifikasi token
        if (! Hash::check($request->token, $record->token)) {
            return response()->json([
                'success' => false,
                'message' => 'Token reset kata sandi tidak valid.',
            ], 400);
        }

        // Update password user dengan bcrypt (Hash::make)
        User::where('email', $request->email)->update([
            'password' => Hash::make($request->password),
        ]);

        // Hapus token yang telah digunakan
        DB::table('password_reset_tokens')->where('email', $request->email)->delete();

        return response()->json([
            'success' => true,
            'message' => 'Kata sandi berhasil diperbarui. Silakan login kembali.',
        ]);
    }
}
