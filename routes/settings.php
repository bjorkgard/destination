<?php

use App\Http\Controllers\Settings\AvatarController;
use App\Http\Controllers\Settings\HandleController;
use App\Http\Controllers\Settings\ProfileController;
use App\Http\Controllers\Settings\ProfileVisibilityController;
use App\Http\Controllers\Settings\SecurityController;
use App\Http\Middleware\EnsureHasHandle;
use Illuminate\Auth\Middleware\RequirePassword;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth'])->group(function () {
    Route::get('handle', [HandleController::class, 'create'])->name('handle.create');
    Route::post('handle', [HandleController::class, 'store'])->name('handle.store');
});

Route::middleware(['auth', EnsureHasHandle::class])->group(function () {
    Route::redirect('settings', '/settings/profile');

    Route::get('settings/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('settings/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::patch('settings/handle', [HandleController::class, 'update'])->name('handle.update');
    Route::patch('settings/avatar', [AvatarController::class, 'update'])->name('avatar.update');
});

Route::middleware(['auth', 'verified', EnsureHasHandle::class])->group(function () {
    Route::delete('settings/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');
    Route::patch('settings/profile-visibility', [ProfileVisibilityController::class, 'update'])->name('profile-visibility.update');

    Route::get('settings/security', [SecurityController::class, 'edit'])
        ->middleware(RequirePassword::class)
        ->name('security.edit');

    Route::put('settings/password', [SecurityController::class, 'update'])
        ->middleware('throttle:6,1')
        ->name('user-password.update');

    Route::inertia('settings/appearance', 'settings/appearance')->name('appearance.edit');
});

Route::get('.well-known/passkey-endpoints', function () {
    return response()->json([
        'enroll' => route('security.edit'),
        'manage' => route('security.edit'),
    ]);
})->name('well-known.passkeys');
