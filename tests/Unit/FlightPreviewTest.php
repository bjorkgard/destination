<?php

use App\Games\DestinationGoteborg\Actions\DrawFlightPreview;

it('projects a coordinate with Web Mercator onto the pixel it falls on in the box', function (float $lon, float $lat, float $x, float $y) {
    // The whole Web Mercator square: at 66.513° north the Mercator y is a quarter of the way down.
    $world = ['west' => -180.0, 'south' => -85.0511287798066, 'east' => 180.0, 'north' => 85.0511287798066];

    [$atX, $atY] = DrawFlightPreview::project($world, $lon, $lat);

    expect($atX)->toEqualWithDelta($x, 1.0)
        ->and($atY)->toEqualWithDelta($y, 1.0);
})->with([
    'the north-west corner' => [-180.0, 85.0511287798066, 0.0, 0.0],
    'the middle' => [0.0, 0.0, 600.0, 315.0],
    'the south-east corner' => [180.0, -85.0511287798066, 1200.0, 630.0],
    'a quarter down' => [90.0, 66.51326044311186, 900.0, 157.5],
]);
