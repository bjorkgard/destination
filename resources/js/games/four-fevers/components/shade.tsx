import { SHADE_FADE, shadeTime } from '@/components/table/marks';
import { cn } from '@/lib/utils';

/** What is not part of the choice lies in the shade. */
export function Shade({
    isShaded,
    className,
}: {
    isShaded: boolean;
    className?: string;
}) {
    return (
        <span
            aria-hidden
            className={cn(
                'pointer-events-none absolute inset-0 rounded-piece bg-shade-down',
                SHADE_FADE,
                !isShaded && 'opacity-0',
                className,
            )}
            style={shadeTime(isShaded)}
        />
    );
}
