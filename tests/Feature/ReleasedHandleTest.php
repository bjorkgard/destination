<?php

use App\Models\ReleasedHandle;
use App\Models\User;

it('keys a released handle by a keyed hash of its lower-case form', function () {
    config(['players.handle_hash_key' => 'a-secret']);

    expect(ReleasedHandle::keyFor('Åsa-Öberg'))
        ->toBe(ReleasedHandle::keyFor('åsa-öberg'))
        ->toBe(hash_hmac('sha256', 'åsa-öberg', 'a-secret'))
        ->not->toBe(ReleasedHandle::keyFor('asa-oberg'));
});

it('refuses to key a handle without a secret', function (?string $secret) {
    config(['players.handle_hash_key' => $secret]);

    ReleasedHandle::keyFor('anna');
})->with(['empty' => '', 'missing' => null, 'only whitespace' => " \t "])->throws(RuntimeException::class);

it('keeps the released handle when its former owner is deleted', function () {
    $released = ReleasedHandle::factory()->create();

    User::query()->findOrFail($released->user_id)->delete();

    expect($released->fresh())->not->toBeNull()->user_id->toBeNull();
});

it('tells handles with å, ä and ö apart from those without', function () {
    $users = User::factory()->count(2)->sequence(['handle' => 'Pär'], ['handle' => 'par'])->create();

    expect($users->pluck('handle_key')->all())->toBe(['pär', 'par']);
});
