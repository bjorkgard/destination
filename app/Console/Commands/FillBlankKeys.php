<?php

namespace App\Console\Commands;

use Dotenv\Dotenv;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Encryption\Encrypter;
use Illuminate\Support\Facades\File;

#[Signature('app:fill-blank-keys')]
#[Description('Fill APP_KEY and HANDLE_HASH_KEY in the environment file where they are blank')]
class FillBlankKeys extends Command
{
    public function handle(): int
    {
        $path = $this->laravel->environmentFilePath();
        $contents = File::get($path);
        $filled = $this->fill($contents, 'APP_KEY', fn (): string => 'base64:'.base64_encode(Encrypter::generateKey(config('app.cipher'))));

        // A new handle key frees every released handle, so only a local site gets one unasked.
        if ($this->laravel->isLocal()) {
            $filled = $this->fill($filled, 'HANDLE_HASH_KEY', fn (): string => bin2hex(random_bytes(32)));
        }

        if ($filled !== $contents) {
            // Written beside the file and renamed over it, with the permissions it had.
            File::replace($path, $filled, fileperms($path) & 0777);
        }

        // Read as Laravel reads it, so a line that fill() does not match is still reported.
        $values = Dotenv::parse($filled);
        $isUnset = fn (string $name, string $config): bool => blank($values[$name] ?? null) && blank(config($config));
        $status = self::SUCCESS;
        $required = ['APP_KEY' => 'app.key'];

        if ($this->laravel->isLocal()) {
            $required['HANDLE_HASH_KEY'] = 'players.handle_hash_key';
        } elseif ($isUnset('HANDLE_HASH_KEY', 'players.handle_hash_key')) {
            $this->warn('HANDLE_HASH_KEY is blank and was left so. If the site ever had one, restore the old key.');
        }

        foreach ($required as $name => $config) {
            if ($isUnset($name, $config)) {
                $this->error("{$name} is still unset. Put a line {$name}= alone in .env and run composer setup again.");
                $status = self::FAILURE;
            }
        }

        return $status;
    }

    /**
     * @param  callable(): string  $key
     */
    private function fill(string $contents, string $name, callable $key): string
    {
        return preg_replace_callback($this->blankLine($name), fn (): string => "{$name}={$key()}", $contents);
    }

    private function blankLine(string $name): string
    {
        return "/^{$name}=[ \\t]*(?=\\r?$)/m";
    }
}
