<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserNotSuspended
{
    /**
     * Tolak permintaan apabila akun pengguna berstatus dihentikan (is_suspended).
     */
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->is('api/auth/logout')) {
            return $next($request);
        }

        $user = $request->user();
        if ($user && (bool) ($user->is_suspended ?? false)) {
            $reason = trim((string) ($user->suspension_reason ?? ''));
            $message = 'Akun Anda telah dihentikan sementara oleh Administrator platform.';
            if ($reason !== '') {
                $message .= " Alasan: {$reason}";
            }

            return response()->json([
                'success' => false,
                'message' => $message,
                'is_suspended' => true,
                'suspension_reason' => $reason !== '' ? $reason : null,
            ], 403);
        }

        return $next($request);
    }
}
