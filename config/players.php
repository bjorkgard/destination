<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Handle Hash Key
    |--------------------------------------------------------------------------
    |
    | The secret that released handles are hashed with, so that they can never
    | be taken again without being stored as they were. Keep it apart from the
    | application key, and never change it: the old handles would be free again.
    |
    */

    'handle_hash_key' => env('HANDLE_HASH_KEY'),

    /*
    |--------------------------------------------------------------------------
    | Reserved Handles
    |--------------------------------------------------------------------------
    |
    | Handles that nobody may take, because they would look like the site or
    | like a page of it. They are compared in lower case and without hyphens.
    |
    */

    'reserved_handles' => [
        'admin', 'support', 'moderator', 'bot', 'guest', 'gast', 'spelare', 'spel', 'rum', 'losenord', 'settings', 'profil',
        'dashboard', 'profile',
    ],

];
