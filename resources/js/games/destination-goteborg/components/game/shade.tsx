import { SHADE_FADE, shadeTime } from '@/components/table/marks';
import { cn } from '@/lib/utils';

/** What is not part of the choice lies in the shade. The cards draw their own. */
export function Shade({
    isShaded,
    className,
}: {
    isShaded: boolean;
    className: string;
}) {
    return (
        <span
            className={cn(
                'pointer-events-none absolute inset-0 bg-shade-down',
                SHADE_FADE,
                !isShaded && 'opacity-0',
                className,
            )}
            style={shadeTime(isShaded)}
        />
    );
}
