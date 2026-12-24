import { initialOf } from '@/lib/player';
import { cn } from '@/lib/utils';
import { avatarArt } from './avatar-art';

/**
 * Decorative, because the handle or the avatar's name stands beside it. The picture covers the first letter of the
 * handle, which shows when there is no picture or it does not load.
 */
export function PlayerAvatar({
    handle,
    avatar,
    className,
}: {
    handle: string;
    avatar: string | null;
    className?: string;
}) {
    const art = avatarArt(avatar);

    return (
        <span
            aria-hidden
            className={cn(
                'relative flex shrink-0 items-center justify-center rounded-full bg-card-stock font-semibold text-key ring-1 ring-line',
                className,
            )}
        >
            {initialOf(handle)}
            {art !== null && (
                <span
                    className="absolute inset-0 rounded-full bg-cover [print-color-adjust:exact]"
                    style={{ backgroundImage: `url("${art}")` }}
                />
            )}
        </span>
    );
}
