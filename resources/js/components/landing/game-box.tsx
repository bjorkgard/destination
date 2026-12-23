import { Link } from '@inertiajs/react';
import {
    BOX,
    BOX_LIFT,
    BOX_LINK,
    BOX_STOCK,
} from '@/components/lobby/box-classes';
import { lidFiles } from '@/components/lobby/lid-files';
import { DrawnPlate } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** A public game. */
export type LandingGame = {
    slug: string;
    name: string;
    /** In the visitor's language, or in English without a text there. */
    description: string;
    /** The game's front page. */
    address: string;
};

/**
 * A game's box as in the lobby (GameBox), for a visitor who has no matches in it. One link covers all of it. The only
 * game takes the whole width, with its text beside the lid.
 */
export function LandingGameBox({
    game,
    isOnly,
}: {
    game: LandingGame;
    isOnly: boolean;
}) {
    return (
        <li className={cn('group/box w-full min-w-0', !isOnly && 'max-w-96')}>
            <div className={cn(BOX, BOX_LIFT)}>
                <div className={cn(BOX_STOCK, isOnly && 'md:flex')}>
                    <div
                        className={cn(
                            'border-b border-key/15',
                            isOnly &&
                                'md:w-96 md:shrink-0 md:border-r md:border-b-0',
                        )}
                    >
                        <h3
                            className={cn(
                                'p-4 wrap-anywhere',
                                isOnly ? 'text-title' : 'text-heading',
                            )}
                        >
                            <Link href={game.address} className={BOX_LINK}>
                                {game.name}
                            </Link>
                        </h3>
                        <LidPicture slug={game.slug} />
                    </div>
                    <div className="flex min-w-0 flex-col items-start justify-center gap-4 p-4 md:p-6">
                        <p className="max-w-[48ch] text-body">
                            {game.description}
                        </p>
                        <DrawnPlate variant="white">
                            {t('About the game')}
                        </DrawnPlate>
                    </div>
                </div>
            </div>
        </li>
    );
}

/** The drawing on the lid. Without one the lid is as high as the name. */
function LidPicture({ slug }: { slug: string }) {
    const files = lidFiles(slug);

    if (files === null) {
        return null;
    }

    const sizes = 'min(20rem, 100vw - 5rem)';

    return (
        <picture>
            <source type="image/avif" srcSet={files.avif} sizes={sizes} />
            <img
                // Before the address, or the browser starts to load at once.
                loading="lazy"
                sizes={sizes}
                srcSet={files.webp}
                src={files.fallback}
                alt=""
                className="mx-auto aspect-square w-full max-w-80 object-contain object-bottom"
            />
        </picture>
    );
}
