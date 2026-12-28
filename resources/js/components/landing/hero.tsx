import { Link } from '@inertiajs/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';
import { SHELL_COLUMN } from '@/components/shell/platform-bar';
import { TableSurface } from '@/components/table/table-surface';
import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { onceLoadedAndIdle } from '@/lib/idle';
import { cn } from '@/lib/utils';
import { login, register } from '@/routes';
import classes from './classes.json';
import type { MovingLayer } from './layer';
import { layerAllowed, readLayerGates } from './layer-gates';

/** The table of one game, as the server gives it (LandingScenes). */
export type LandingScene = {
    slug: string;
    /** Of the picture, in their order. */
    sources: {
        media: string | null;
        type: string;
        srcset: string;
        sizes: string;
    }[];
    /** Where the objects and the text are in each still: custom properties for landing.css. */
    places: Record<string, number>;
};

export type LandingVisitor = {
    /** The name of a signed-in player. */
    name: string | null;
    /** Whether this browser has played as a guest. */
    isReturningGuest: boolean;
    /** Null while no game is public, for a visitor who is not signed in: "Log in" is then the first way in. */
    playAddress: string | null;
};

/** Other than normal is for the preview, as the zones are. */
type ArtProps = {
    scene: LandingScene;
    picture?: 'normal' | 'not-loaded' | 'failed';
    hasZones?: boolean;
};

/**
 * The table with the ways in, which fills the window. resources/views/landing.blade.php writes the same in the HTML, so a
 * change here is made there too.
 */
export function LandingHero({
    scene,
    picture,
    hasZones,
    ...visitor
}: LandingVisitor & ArtProps) {
    useFocusOfFirstScreen();

    return (
        <TableSurface
            material="plain"
            className="landing-hero flex flex-wrap"
            style={scene.places as CSSProperties}
        >
            {/* With a key, so that no piece of one game's table is ever laid on the still of another. */}
            <Art
                key={scene.slug}
                scene={scene}
                picture={picture}
                hasZones={hasZones}
            />
            <div className={cn(SHELL_COLUMN, 'relative pt-4 pb-6')}>
                <Words {...visitor} />
            </div>
        </TableSurface>
    );
}

/** Keeps the keyboard on the link it had reached in the HTML of the server, which this page replaces. */
function useFocusOfFirstScreen() {
    const [address] = useState(() =>
        typeof document === 'undefined'
            ? null
            : document
                  .querySelector('#first-screen a:focus')
                  ?.getAttribute('href'),
    );

    useLayoutEffect(() => {
        if (address) {
            document
                .querySelector<HTMLElement>(
                    `.landing-words a[href="${CSS.escape(address)}"]`,
                )
                ?.focus({ preventScroll: true });
        }
    }, [address]);
}

/** Only for the eye. A picture that is missing leaves the plain table. */
function Art({ scene, picture = 'normal', hasZones = false }: ArtProps) {
    const still = useRef<HTMLImageElement>(null);

    return (
        <div aria-hidden className={classes.art}>
            <div className={classes.still}>
                {picture !== 'not-loaded' && (
                    <picture key={picture}>
                        {scene.sources.map(
                            ({ media, type, srcset, sizes }, index) => (
                                <source
                                    key={index}
                                    media={media ?? undefined}
                                    type={type}
                                    srcSet={
                                        picture === 'failed'
                                            ? srcset.replaceAll(
                                                  '/table-',
                                                  '/missing-',
                                              )
                                            : srcset
                                    }
                                    sizes={sizes}
                                />
                            ),
                        )}
                        {/* No src: React sets it before the <img> is in its <picture>, and Safari then downloads that file too. The last source fits every window. */}
                        <img
                            ref={still}
                            alt=""
                            fetchPriority="high"
                            // Safari draws a question mark for a picture that is missing.
                            onError={({ currentTarget }) => {
                                currentTarget.hidden = true;
                            }}
                            className={classes.image}
                        />
                    </picture>
                )}
                {picture === 'normal' && (
                    <LayerWhenIdle still={still} scene={scene} />
                )}
                {hasZones && <Zones />}
            </div>
        </div>
    );
}

/** Nothing at first. The code of the moving layer loads once the still has and the browser is idle, if it may move at all. */
function LayerWhenIdle({
    still,
    scene,
}: {
    still: RefObject<HTMLImageElement | null>;
    scene: LandingScene;
}) {
    const [Layer, setLayer] = useState<typeof MovingLayer | null>(null);

    useEffect(() => {
        const image = still.current;
        let isActive = true;

        if (image === null) {
            return;
        }

        const load = async () => {
            if (!layerAllowed(readLayerGates())) {
                return;
            }

            try {
                const { MovingLayer: loaded } = await import('./layer');

                if (isActive) {
                    setLayer(() => loaded);
                }
            } catch {
                // The still is the whole picture without it.
            }
        };

        const cancelLoad = onceLoadedAndIdle(
            image,
            image.complete && image.naturalWidth > 0,
            () => void load(),
        );

        return () => {
            isActive = false;
            cancelLoad();
        };
    }, [still]);

    return Layer && <Layer still={still} scene={scene} />;
}

/** Where the objects of the still lie, and where its text may. */
function Zones() {
    return (
        <>
            <div className="landing-objects pointer-events-none absolute outline-2 -outline-offset-2 outline-white outline-dashed" />
            <div className="landing-text pointer-events-none absolute outline-2 -outline-offset-2 outline-brass outline-dashed" />
        </>
    );
}

function Words({ name, isReturningGuest, playAddress }: LandingVisitor) {
    return (
        <div className={classes.words}>
            <h1 className={classes.heading}>{t('Play board games online')}</h1>
            {/* Outside the ways in, which are hidden without scripts. */}
            {playAddress === null && (
                <p className={classes.noGames}>
                    {t('There are no games to play right now.')}
                </p>
            )}
            <div className={classes.buttons}>
                {playAddress !== null && (
                    <TactileButton href={playAddress}>
                        {/* Only a name may be cut with dots. */}
                        <span
                            className={
                                name === null ? undefined : classes.playLabel
                            }
                        >
                            {name !== null
                                ? t('Play as :handle', { handle: name })
                                : isReturningGuest
                                  ? t('Continue as guest')
                                  : t('Play as guest')}
                        </span>
                    </TactileButton>
                )}
                {/* A sheet and not an enamel plate, so that playing is what the eye finds first. */}
                {name === null && (
                    <Link href={login()} className={classes.login}>
                        {t('Log in')}
                    </Link>
                )}
            </div>
            {/* On a sheet, since it is small text. */}
            {name === null && (
                <p className={classes.signUp}>
                    {t("Don't have an account?")}
                    <Link href={register()} className={classes.signUpLink}>
                        {t('Sign up')}
                    </Link>
                </p>
            )}
        </div>
    );
}
