<?php

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CampaignController;
use App\Http\Controllers\Api\CampaignReportController;
use App\Http\Controllers\Api\CampaignScheduleController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\DisbursementController;
use App\Http\Controllers\Api\DonationController;
use App\Http\Controllers\Api\LPJController;
use App\Http\Controllers\Api\MediaController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\VolunteerAttendanceController;
use App\Http\Controllers\Api\VolunteerRegistrationController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| RESTful API Routes - ActGiving Platform
|--------------------------------------------------------------------------
*/

// 0. PERSISTENT MEDIA SERVING ROUTE
Route::get('/media/{path}', [MediaController::class, 'show'])->where('path', '.*');

// 1. PUBLIC AUTHENTICATION ROUTES (Including FR-05 Forgot & Reset Password)
Route::prefix('auth')->middleware('throttle:auth-limit')->group(function () {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
    Route::post('/reset-password', [AuthController::class, 'resetPassword']);
});

// 2. PUBLIC CAMPAIGNS, CATEGORIES, & REPORTING (FR-13)
Route::get('/categories', [CategoryController::class, 'index']);
Route::post('/categories', [CategoryController::class, 'store']);
Route::get('/public-stats', [CampaignController::class, 'publicStats']);
Route::get('/campaigns', [CampaignController::class, 'index']);
Route::get('/campaigns/{id}', [CampaignController::class, 'show']);
Route::get('/campaigns/{id}/schedules', [CampaignScheduleController::class, 'index']); // Public list jadwal harian kampanye
Route::get('/campaigns/{id}/lpj', [LPJController::class, 'index']); // Public list LPJ
Route::post('/campaigns/{id}/reports', [CampaignReportController::class, 'store']); // FR-13: Laporan Aduan Publik
Route::post('/campaigns/{id}/volunteer-register', [VolunteerRegistrationController::class, 'register']); // Registrasi akun relawan baru & lamaran misi

// 3. PUBLIC DONATIONS & SIMULATION WEBHOOK
Route::post('/donations', [DonationController::class, 'store']); // Pencatatan Transaksi Donasi Nyata / QRIS
Route::prefix('donations')->group(function () {
    // Rate Limiting Khusus: Maksimal 10 request per menit per IP untuk mencegah spam donasi fiktif
    Route::post('/guest-checkout', [DonationController::class, 'guestCheckout'])->middleware('throttle:guest-checkout-limit');
    Route::get('/{reference_code}/status', [DonationController::class, 'checkStatus']);
    Route::post('/webhook-simulate', [DonationController::class, 'simulateWebhook']);
});

// 4. PROTECTED ROUTES (Requires Sanctum Token & Active Account)
Route::middleware(['auth:sanctum', 'active_user'])->group(function () {

    // Auth Profile & Logout
    Route::prefix('auth')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::patch('/profile', [AuthController::class, 'updateProfile']);
        Route::put('/profile', [AuthController::class, 'updateProfile']);
        Route::post('/logout', [AuthController::class, 'logout']);
    });
    Route::put('/profile/readiness', [AuthController::class, 'updateProfile']);
    Route::patch('/profile/readiness', [AuthController::class, 'updateProfile']);
    Route::get('/user', [AuthController::class, 'me']);
    Route::post('/profile/photo', [ProfileController::class, 'uploadPhoto']);
    Route::delete('/profile/photo', [ProfileController::class, 'deletePhoto']);

    // Donasi oleh User Terdaftar (Dual-Role)
    Route::post('/donations/user-checkout', [DonationController::class, 'userCheckout']);
    Route::get('/my-donations', [DonationController::class, 'myDonations']);

    // INISIATOR: Kampanye, Seleksi Relawan, Approval Donasi, & Pencairan Dana (Disbursement)
    Route::post('/campaigns', [CampaignController::class, 'store']);
    Route::get('/my-campaigns', [CampaignController::class, 'myCampaigns']);
    Route::put('/campaigns/{id}', [CampaignController::class, 'update']);
    Route::delete('/campaigns/{id}', [CampaignController::class, 'destroy']);
    Route::post('/campaigns/{id}/close-donation', [CampaignController::class, 'closeDonation']);
    Route::post('/campaigns/{id}/extend-deadline', [CampaignController::class, 'extendDeadline']);
    Route::post('/campaigns/{id}/complete', [CampaignController::class, 'complete']);
    Route::post('/campaigns/{id}/lpj', [LPJController::class, 'store']); // FR-12: Upload LPJ via FileUploadService
    Route::put('/campaigns/{campaign_id}/lpj/{id}', [LPJController::class, 'update']);
    Route::patch('/campaigns/{campaign_id}/lpj/{id}', [LPJController::class, 'update']);
    Route::post('/campaigns/{campaign_id}/lpj/{id}', [LPJController::class, 'update']);
    Route::put('/lpjs/{id}', [LPJController::class, 'updateStandalone']);
    Route::patch('/lpjs/{id}', [LPJController::class, 'updateStandalone']);
    Route::post('/lpjs/{id}', [LPJController::class, 'updateStandalone']);
    Route::delete('/campaigns/{campaign_id}/lpj/{id}', [LPJController::class, 'destroy']);

    // Manajemen Jadwal & Misi Harian Kampanye oleh Inisiator
    Route::post('/campaigns/{id}/schedules', [CampaignScheduleController::class, 'store']);
    Route::put('/campaigns/{campaign_id}/schedules/{id}', [CampaignScheduleController::class, 'update']);
    Route::delete('/campaigns/{campaign_id}/schedules/{id}', [CampaignScheduleController::class, 'destroy']);

    // FR-11: Pencairan Dana oleh Inisiator
    Route::post('/campaigns/{id}/disbursements', [DisbursementController::class, 'store']);
    Route::get('/campaigns/{id}/disbursements', [DisbursementController::class, 'indexByCampaign']);

    // FR: Manajemen Izin Donasi oleh Inisiator (Approve/Reject)
    Route::patch('/donations/{id}/approval', [DonationController::class, 'updateApproval']);

    // Seleksi & Persetujuan Relawan oleh Inisiator
    Route::get('/initiator/volunteers', [VolunteerRegistrationController::class, 'initiatorVolunteers']);
    Route::get('/campaigns/{id}/registrations', [VolunteerRegistrationController::class, 'getCampaignRegistrations']);
    Route::patch('/volunteer-registrations/{id}/status', [VolunteerRegistrationController::class, 'updateStatus']);

    // RELAWAN: Riwayat Pendaftaran & Jadwal Lapangan Terverifikasi
    Route::get('/my-volunteer-registrations', [VolunteerRegistrationController::class, 'myRegistrations']);
    Route::post('/volunteer-registrations/{id}/cancel', [VolunteerRegistrationController::class, 'cancel']);
    Route::delete('/volunteer-registrations/{id}', [VolunteerRegistrationController::class, 'cancel']);
    Route::get('/my-volunteer-schedules', [CampaignScheduleController::class, 'myVolunteerSchedules']);
    // RELAWAN: Presensi kehadiran kegiatan (hanya relawan yang sudah diterima)
    Route::post('/campaigns/{id}/attendance', [VolunteerAttendanceController::class, 'store']);
    Route::get('/my-attendances', [VolunteerAttendanceController::class, 'mine']);
    Route::get('/volunteer/schedules', [CampaignScheduleController::class, 'myVolunteerSchedules']);

    // ADMINISTRATOR: Verifikasi User, Kelola Kategori, Disbursement & Reports
    Route::prefix('admin')->middleware('admin')->group(function () {
        // Ringkasan antrean moderasi & badge notifikasi Admin
        Route::get('/summary', [AdminController::class, 'summary']);
        Route::get('/stats', [AdminController::class, 'summary']);

        // Moderasi Kampanye, Audit Transaksi, & Audit LPJ (sebelumnya terbuka tanpa login)
        Route::get('/donations', [DonationController::class, 'indexAdmin']); // Audit Transaksi Sandbox
        Route::get('/campaigns', [AdminController::class, 'indexCampaigns']); // Antrean Moderasi Kampanye
        Route::patch('/campaigns/{id}/status', [AdminController::class, 'updateCampaignStatus']);
        Route::patch('/campaigns/{id}/suspend', [AdminController::class, 'suspendCampaign']);
        Route::patch('/campaigns/{id}/stop', [AdminController::class, 'stopCampaign']);
        Route::post('/campaigns/{id}/stop', [AdminController::class, 'stopCampaign']);
        Route::get('/lpj', [LPJController::class, 'adminIndex']); // Antrean Audit LPJ
        Route::patch('/lpj/{id}/status', [LPJController::class, 'adminUpdateStatus']);
        Route::patch('/lpj/{id}/verify', [LPJController::class, 'adminVerify']);
        Route::patch('/lpj/{id}/unverify', [LPJController::class, 'adminUnverify']);
        Route::post('/lpj/{id}/approve', [AdminController::class, 'approveLpj']);
        Route::patch('/lpj/{id}/approve', [AdminController::class, 'approveLpj']);
        Route::post('/lpj/{id}/reject', [AdminController::class, 'rejectLpj']);
        Route::patch('/lpj/{id}/reject', [AdminController::class, 'rejectLpj']);

        // DIS-02 / FR-11: Antrean & Validasi Persetujuan Pencairan Dana
        Route::get('/disbursements', [AdminController::class, 'indexDisbursements']);
        Route::patch('/disbursements/{id}/status', [AdminController::class, 'updateDisbursementStatus']);

        // FR-13 / REP-02: Monitoring & Tindak Lanjut Aduan Kampanye Fiktif
        Route::get('/reports', [AdminController::class, 'indexReports']);
        Route::patch('/reports/{id}/status', [AdminController::class, 'updateReportStatus']);

        // Moderasi Perpanjangan Tenggat Donasi (Ke-2+) & Audit Log Perpanjangan
        Route::get('/deadline-extensions', [AdminController::class, 'indexDeadlineExtensions']);
        Route::post('/deadline-extensions/{id}/approve', [AdminController::class, 'approveDeadlineExtension']);
        Route::post('/deadline-extensions/{id}/reject', [AdminController::class, 'rejectDeadlineExtension']);

        // Pengelola Pengguna & Verifikasi Inisiator
        Route::get('/initiators', [AdminController::class, 'indexInitiators']);
        Route::post('/initiators/{id}/verify', [AdminController::class, 'toggleVerifyInitiator']);
        Route::get('/users', [AdminController::class, 'indexUsers']);
        Route::post('/users/{id}/toggle-suspend', [AdminController::class, 'toggleSuspendUser']);
        Route::patch('/users/{id}/toggle-suspend', [AdminController::class, 'toggleSuspendUser']);
        Route::post('/users/{id}/toggle-verify', [AdminController::class, 'toggleVerifyInitiator']);
        Route::delete('/users/{id}', [AdminController::class, 'destroyUser']);
        Route::patch('/users/{id}/verify', [AdminController::class, 'verifyUser']);
        Route::patch('/users/{id}/role', [AdminController::class, 'updateUserRole']);

        // Manajemen Kategori
        Route::post('/categories', [CategoryController::class, 'store']);
        Route::put('/categories/{id}', [CategoryController::class, 'update']);
        Route::delete('/categories/{id}', [CategoryController::class, 'destroy']);
    });
});
