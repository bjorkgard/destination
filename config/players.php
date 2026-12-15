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

];
