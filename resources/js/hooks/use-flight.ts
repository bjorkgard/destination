import { useEffect, useEffectEvent, useRef, useState } from 'react';
import geometryUrl from '../../maps/goteborg-geometry.json?url';
import { FALLBACK_KEY, readGates, sceneAllowed } from '@/lib/city/gates';
import type { Flight, FlightGeometry, FlightPath } from '@/lib/city/flight';
import { flightPath } from '@/lib/city/flight';
import type { FlightScene } from '@/lib/city/flight-scene';

/** What a flight needs to fly: its path and the geometry of the city. */
export type FlightView = { path: FlightPath; geometry: FlightGeometry };

/**
 * The flight, once every gate passes and the geometry of its map has loaded. Null keeps the poster as the whole
 * experience: a gate fails, the geometry is for another map or lacks a route, or the flight fell back.
 */
export function useFlightView(flight: Flight | null) {
    const [view, setView] = useState<FlightView | null>(null);
    // The same flight arrives as a new object with every update of the page.
    const key = flight === null ? null : JSON.stringify(flight);

    useEffect(() => {
        if (key === null || !sceneAllowed(readGates())) {
            return;
        }

        let isActive = true;

        fetch(geometryUrl)
            .then((response) =>
                response.ok
                    ? (response.json() as Promise<FlightGeometry>)
                    : null,
            )
            .then((geometry) => {
                const path =
                    geometry && flightPath(JSON.parse(key) as Flight, geometry);

                if (isActive && geometry && path) {
                    setView({ path, geometry });
                }
            })
            .catch(() => {
                // Without the geometry the poster stays.
            });

        return () => {
            isActive = false;
        };
    }, [key]);

    /** Too slow or failed: the poster stays for the rest of the visit, as the city's still does. */
    const fallBack = () => {
        try {
            sessionStorage.setItem(FALLBACK_KEY, '1');
        } catch {
            // Without storage the next page tries again, which is all that is lost.
        }

        setView(null);
    };

    return { view: key === null ? null : view, fallBack };
}

/** The 3D flight in a container: its code loads when it starts, and it plays at once. */
export function useFlightScene(
    view: FlightView,
    cars: number,
    onFail: () => void,
) {
    const container = useRef<HTMLDivElement>(null);
    const scene = useRef<FlightScene | null>(null);
    const [isReady, setIsReady] = useState(false);
    const [hasEnded, setHasEnded] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const fail = useEffectEvent(onFail);

    useEffect(() => {
        let isActive = true;

        import('@/lib/city/flight-scene')
            .then(({ startFlight }) => {
                if (!isActive || container.current === null) {
                    return;
                }

                scene.current = startFlight(container.current, {
                    path: view.path,
                    geometry: view.geometry,
                    cars,
                    onReady: () => setIsReady(true),
                    onFail: () => fail(),
                    onEnd: () => setHasEnded(true),
                });
            })
            .catch(() => fail());

        return () => {
            isActive = false;
            scene.current?.dispose();
            scene.current = null;
        };
    }, [view, cars]);

    const togglePause = () => {
        scene.current?.setPaused(!isPaused);
        setIsPaused(!isPaused);
    };

    const replay = () => {
        scene.current?.replay();
        setHasEnded(false);
    };

    return { container, isReady, hasEnded, isPaused, togglePause, replay };
}
