export type LightPhase = 'day' | 'dusk' | 'night';

export const GOTEBORG = { lat: 57.709, lon: 11.975 };

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const deg = (radians: number) => (radians * 180) / Math.PI;

/**
 * The height of the sun above the horizon in degrees, by the NOAA solar calculator, without refraction. The same
 * formula as LightPhase::sunElevation() on the server, which picks the still.
 */
export function sunElevation(
    date: Date,
    lat: number = GOTEBORG.lat,
    lon: number = GOTEBORG.lon,
): number {
    const julianCentury =
        (date.getTime() / 86_400_000 + 2440587.5 - 2451545) / 36525;
    const meanLongitude =
        (280.46646 +
            julianCentury * (36000.76983 + julianCentury * 0.0003032)) %
        360;
    const meanAnomaly =
        357.52911 + julianCentury * (35999.05029 - 0.0001537 * julianCentury);
    const eccentricity =
        0.016708634 -
        julianCentury * (0.000042037 + 0.0000001267 * julianCentury);
    const centre =
        Math.sin(rad(meanAnomaly)) *
            (1.914602 - julianCentury * (0.004817 + 0.000014 * julianCentury)) +
        Math.sin(rad(2 * meanAnomaly)) * (0.019993 - 0.000101 * julianCentury) +
        Math.sin(rad(3 * meanAnomaly)) * 0.000289;
    const omega = 125.04 - 1934.136 * julianCentury;
    const apparentLongitude =
        meanLongitude + centre - 0.00569 - 0.00478 * Math.sin(rad(omega));
    const obliquity =
        23 +
        (26 +
            (21.448 -
                julianCentury *
                    (46.815 +
                        julianCentury * (0.00059 - julianCentury * 0.001813))) /
                60) /
            60 +
        0.00256 * Math.cos(rad(omega));
    const declination = Math.asin(
        Math.sin(rad(obliquity)) * Math.sin(rad(apparentLongitude)),
    );
    const y = Math.tan(rad(obliquity / 2)) ** 2;
    const l = rad(meanLongitude);
    const m = rad(meanAnomaly);
    const equationOfTime =
        4 *
        deg(
            y * Math.sin(2 * l) -
                2 * eccentricity * Math.sin(m) +
                4 * eccentricity * y * Math.sin(m) * Math.cos(2 * l) -
                0.5 * y * y * Math.sin(4 * l) -
                1.25 * eccentricity * eccentricity * Math.sin(2 * m),
        );
    const minutes = (((date.getTime() / 60_000) % 1440) + 1440) % 1440;
    const solarTime = (minutes + equationOfTime + 4 * lon + 1440) % 1440;
    const hourAngle =
        solarTime / 4 < 0 ? solarTime / 4 + 180 : solarTime / 4 - 180;
    const zenith = Math.acos(
        Math.sin(rad(lat)) * Math.sin(declination) +
            Math.cos(rad(lat)) *
                Math.cos(declination) *
                Math.cos(rad(hourAngle)),
    );

    return 90 - deg(zenith);
}

/** Day above 6°, night below −6°, dusk between. */
export function lightPhase(elevation: number): LightPhase {
    if (elevation > 6) {
        return 'day';
    }

    return elevation < -6 ? 'night' : 'dusk';
}
