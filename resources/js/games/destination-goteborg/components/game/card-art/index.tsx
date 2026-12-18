import type { ReactNode } from 'react';
import { VEHICLE_TYPES } from '@/lib/game';
import { cn } from '@/lib/utils';
import type { VehicleType } from '@/types/game';
import { Bike } from './bike';
import { Ferry } from './ferry';
import { Taxi } from './taxi';
import { TramA } from './tram-a';
import { TramB } from './tram-b';
import { TramC } from './tram-c';
import { TramD } from './tram-d';
import { TramE } from './tram-e';
import { TramF } from './tram-f';

/** Older trams on the lower lines, and the newest on line 8. */
const CARD_ART: Record<VehicleType, ReactNode> = {
    '1': <TramA type="1" />,
    '2': <TramB type="2" />,
    '3': <TramC type="3" />,
    '4': <TramD type="4" />,
    '5': <TramE type="5" />,
    '8': <TramF type="8" />,
    ferry: <Ferry />,
    bike: <Bike />,
    taxi: <Taxi />,
};

/**
 * The picture of a card. A narrow box shows the front of the vehicle, a wide one all of it.
 * The type is named by the text and the badge beside it, so the picture is hidden from screen readers.
 */
export function CardArt({
    type,
    isFront = false,
    className,
}: {
    type: VehicleType;
    isFront?: boolean;
    className?: string;
}) {
    return (
        <svg
            viewBox="0 0 160 80"
            preserveAspectRatio={isFront ? 'xMinYMid slice' : 'xMidYMid slice'}
            aria-hidden
            strokeLinecap="round"
            strokeLinejoin="round"
            className={cn(
                'block shrink-0 rounded-sm text-game-navy',
                className,
            )}
        >
            {CARD_ART[type]}
        </svg>
    );
}

/** The watercolour filters of the card art, once per page. A fixed seed per type keeps cards from changing between renders. */
export function WashFilters() {
    return (
        <svg aria-hidden className="absolute size-0">
            <defs>
                {VEHICLE_TYPES.map((type, index) => (
                    <filter
                        key={type}
                        id={`wash-${type}`}
                        x="-5%"
                        y="-5%"
                        width="110%"
                        height="110%"
                    >
                        <feTurbulence
                            type="fractalNoise"
                            baseFrequency={0.035}
                            numOctaves={3}
                            seed={index + 1}
                            result="warp"
                        />
                        <feDisplacementMap
                            in="SourceGraphic"
                            in2="warp"
                            scale={4}
                            xChannelSelector="R"
                            yChannelSelector="G"
                            result="bleed"
                        />
                        <feTurbulence
                            type="fractalNoise"
                            baseFrequency={0.9}
                            numOctaves={2}
                            seed={index + 1}
                            result="grain"
                        />
                        <feColorMatrix
                            in="grain"
                            type="matrix"
                            values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.5 1"
                            result="paper"
                        />
                        <feComposite in="bleed" in2="paper" operator="in" />
                    </filter>
                ))}
            </defs>
        </svg>
    );
}
