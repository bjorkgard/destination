import { TypeSymbol, typeColor } from '@/components/game/badges';
import { typeName } from '@/lib/game';
import { cn } from '@/lib/utils';
import type { VehicleType } from '@/types/game';

/** resources/art/destination-goteborg/SOURCES.md says how they are made. */
const files = import.meta.glob<string>('../../cards/*.{avif,webp}', {
    eager: true,
    query: '?url',
    import: 'default',
});

/**
 * The picture of a card. It fills the box it gets: a 5:7 box shows the whole drawing, a low one the vehicle.
 * The type is named by the text and the badge beside it, so the picture is hidden from screen readers.
 */
export function CardArt({
    type,
    className,
}: {
    type: VehicleType;
    className?: string;
}) {
    const at = (name: string) => files[`../../cards/${type}-${name}`];
    const srcSet = (format: 'avif' | 'webp') =>
        `${at(`240.${format}`)} 240w, ${at(`480.${format}`)} 480w`;

    return (
        <span
            aria-hidden
            className={cn(
                '[container-type:size] relative block shrink-0 overflow-hidden rounded-sm bg-card-stock',
                className,
            )}
        >
            <picture key={type}>
                <source
                    type="image/avif"
                    srcSet={srcSet('avif')}
                    sizes="160px"
                />
                <img
                    // Before the address, or the browser starts to load at once.
                    sizes="160px"
                    srcSet={srcSet('webp')}
                    src={at('240.webp')}
                    alt=""
                    draggable={false}
                    // Chrome draws an icon for a broken picture of a set size. The bare card stock is better.
                    onError={(event) =>
                        event.currentTarget.classList.add('invisible')
                    }
                    // In a wide, low box a wider picture would cut off roofs and wheels. The bike is the tallest.
                    className={cn(
                        'absolute inset-0 mx-auto size-full object-cover object-[50%_80%]',
                        type === 'bike' ? 'max-w-[114cqh]' : 'max-w-[145cqh]',
                    )}
                />
            </picture>
        </span>
    );
}

/** What a PlayingCard shows of a type. The drawing has a border of 6% of the card. */
export function cardPrint(type: VehicleType) {
    return {
        name: typeName(type),
        symbol: <TypeSymbol type={type} />,
        color: typeColor(type),
        face: (
            <span className="p-[6%]">
                <CardArt type={type} className="size-full" />
            </span>
        ),
    };
}
