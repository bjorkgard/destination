<?php

namespace App\Console\Commands;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Str;
use Symfony\Component\Console\Formatter\OutputFormatter;

#[Signature('users:make-admin {email : The email of the account} {--revoke : Make the account a player again}')]
#[Description('Make a verified account an administrator, or revoke that')]
class MakeAdmin extends Command
{
    public function handle(): int
    {
        $email = Str::lower($this->argument('email'));
        $user = User::query()->where('email', $email)->first();

        // MySQL's collation ignores accents, so it finds par@example.com for pär@example.com.
        if ($user?->email !== $email) {
            $user = null;
        }

        $exitCode = match (true) {
            $user === null => $this->refuse('No account has the email '.OutputFormatter::escape($email).'.'),
            $this->option('revoke') => $this->give($user, Role::Player, 'a player'),
            default => $this->appoint($user),
        };

        if ($this->option('revoke')) {
            $this->listAdmins();
        }

        return $exitCode;
    }

    private function appoint(User $user): int
    {
        // Whoever registered an unverified address may not own it.
        if (! $user->hasVerifiedEmail()) {
            return $this->refuse("{$this->describe($user)} has not verified the email. Verify it first, then run this again.");
        }

        return $this->give($user, Role::Admin, 'an admin');
    }

    private function give(User $user, Role $role, string $label): int
    {
        $state = $user->role === $role ? 'already' : 'now';
        $user->role = $role;
        $user->save();
        $this->info("{$this->describe($user)} is {$state} {$label}.");

        return self::SUCCESS;
    }

    private function refuse(string $message): int
    {
        $this->error($message);

        return self::FAILURE;
    }

    /**
     * List who is an admin now, so that an admin who changed email is not missed.
     */
    private function listAdmins(): void
    {
        $admins = User::query()->where('role', Role::Admin)->orderBy('email')->get();

        if ($admins->isEmpty()) {
            $this->line('There are no admins.');

            return;
        }

        $this->line('Remaining admins:');
        $admins->each(fn (User $admin) => $this->line($this->describe($admin)));
    }

    private function describe(User $user): string
    {
        return OutputFormatter::escape("{$user->email} (".($user->handle ?? 'no handle yet').')');
    }
}
