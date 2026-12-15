<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Trusted Proxies
    |--------------------------------------------------------------------------
    |
    | The addresses of proxies in front of the site, such as a CDN, separated
    | by commas. Only these may say who the visitor is and whether the visit
    | is over HTTPS. Leave it empty while Nginx on the server is the front.
    |
    */

    'proxies' => env('TRUSTED_PROXIES') ?: null,

];
