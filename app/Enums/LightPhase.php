<?php

namespace App\Enums;

use DateTimeInterface;

/**
 * The light over Göteborg, which picks the still of the city: day with the sun above 6°, night below −6°, dusk between.
 */
enum LightPhase: string
{
    case Day = 'day';
    case Dusk = 'dusk';
    case Night = 'night';

    private const float LATITUDE = 57.709;

    private const float LONGITUDE = 11.975;

    public static function at(DateTimeInterface $time): self
    {
        $elevation = self::sunElevation($time);

        return match (true) {
            $elevation > 6 => self::Day,
            $elevation < -6 => self::Night,
            default => self::Dusk,
        };
    }

    /**
     * The height of the sun above the horizon in degrees, by the NOAA solar calculator, without refraction. The browser
     * uses the same formula (resources/js/lib/city/sun.ts) for the light of the moving city.
     */
    public static function sunElevation(DateTimeInterface $time): float
    {
        $seconds = (float) $time->format('U.u');
        $century = ($seconds / 86400 + 2440587.5 - 2451545) / 36525;
        $meanLongitude = fmod(280.46646 + $century * (36000.76983 + $century * 0.0003032), 360);
        $meanAnomaly = 357.52911 + $century * (35999.05029 - 0.0001537 * $century);
        $eccentricity = 0.016708634 - $century * (0.000042037 + 0.0000001267 * $century);
        $centre = sin(deg2rad($meanAnomaly)) * (1.914602 - $century * (0.004817 + 0.000014 * $century))
            + sin(deg2rad(2 * $meanAnomaly)) * (0.019993 - 0.000101 * $century)
            + sin(deg2rad(3 * $meanAnomaly)) * 0.000289;
        $omega = 125.04 - 1934.136 * $century;
        $apparentLongitude = $meanLongitude + $centre - 0.00569 - 0.00478 * sin(deg2rad($omega));
        $obliquity = 23 + (26 + (21.448 - $century * (46.815 + $century * (0.00059 - $century * 0.001813))) / 60) / 60
            + 0.00256 * cos(deg2rad($omega));
        $declination = asin(sin(deg2rad($obliquity)) * sin(deg2rad($apparentLongitude)));
        $y = tan(deg2rad($obliquity / 2)) ** 2;
        $l = deg2rad($meanLongitude);
        $m = deg2rad($meanAnomaly);
        $equationOfTime = 4 * rad2deg($y * sin(2 * $l) - 2 * $eccentricity * sin($m) + 4 * $eccentricity * $y * sin($m) * cos(2 * $l)
            - 0.5 * $y * $y * sin(4 * $l) - 1.25 * $eccentricity * $eccentricity * sin(2 * $m));
        $minutes = fmod(fmod($seconds / 60, 1440) + 1440, 1440);
        $solarTime = fmod($minutes + $equationOfTime + 4 * self::LONGITUDE + 1440, 1440);
        $hourAngle = $solarTime / 4 < 0 ? $solarTime / 4 + 180 : $solarTime / 4 - 180;
        $zenith = acos(sin(deg2rad(self::LATITUDE)) * sin($declination)
            + cos(deg2rad(self::LATITUDE)) * cos($declination) * cos(deg2rad($hourAngle)));

        return 90 - rad2deg($zenith);
    }
}
