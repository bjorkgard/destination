import { Link } from '@inertiajs/react';
import { Check } from 'lucide-react';
import { focusRing } from '@/components/game/controls';
import { cn } from '@/lib/utils';
import { create } from '@/routes/destination-goteborg/play';
import { create as createRoom } from '@/routes/destination-goteborg/rooms';
import { t } from '@/lib/i18n';

/** The choice between the two start pages. It looks like the choices on them. */
export function GameTypeLinks({ current }: { current: 'bots' | 'friends' }) {
    const links = [
        { type: 'bots', label: t('Against bots'), href: create() },
        { type: 'friends', label: t('With friends'), href: createRoom() },
    ];

    return (
        <nav aria-label={t('Type of game')} className="flex">
            {links.map(({ type, label, href }) => {
                const isCurrent = type === current;

                return (
                    <Link
                        key={type}
                        href={href}
                        aria-current={isCurrent ? 'page' : undefined}
                        className={cn(
                            'flex min-h-11 flex-1 items-center justify-center gap-2 border border-input px-1 text-center font-medium transition-colors first:rounded-s-md last:rounded-e-md last:border-s-0 hover:bg-game-tint focus-visible:z-10',
                            focusRing,
                            isCurrent &&
                                'bg-game-tint inset-ring-2 inset-ring-game-blue',
                        )}
                    >
                        {isCurrent && (
                            <Check
                                className="size-4 shrink-0 text-game-blue max-[20rem]:hidden"
                                aria-hidden
                            />
                        )}
                        {label}
                    </Link>
                );
            })}
        </nav>
    );
}
