import { Link } from '@inertiajs/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { SHELL_COLUMN } from '@/components/shell/platform-bar';
import { TableSurface } from '@/components/table/table-surface';
import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { login, register } from '@/routes';
import classes from './classes.json';
import type { MovingLayer } from './layer';
import { layerAllowed, readLayerGates } from './layer-gates';
import { PLACES, pictureFiles } from './stills';

export type LandingVisitor = {
    /** The name of a signed-in player. */
    name: string | null;
    /** Whether this browser has played as a guest. */
    isReturningGuest: boolean;
    playAddress: string;
};

/** Other than normal is for the preview, as the zones are. */
type ArtProps = {
    picture?: 'normal' | 'not-loaded' | 'failed';
    hasZones?: boolean;
};

/**
 * The table with the ways in, which fills the window. resources/views/landing.blade.php writes the same in the HTML, so a
 * change here is made there too.
 */
export function LandingHero({
    picture,
    hasZones,
    ...visitor
}: LandingVisitor & ArtProps) {
    useFocusOfFirstScreen();

    return (
        <TableSurface
            material="plain"
            className="landing-hero flex flex-wrap"
            style={PLACES}
        >
            <Art picture={picture} hasZones={hasZones} />
            {/* Its empty part lets the pointer through to the picture. */}
            <div
                className={cn(
                    SHELL_COLUMN,
                    'pointer-events-none relative pt-4 pb-6',
                )}
            >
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
function Art({ picture = 'normal', hasZones = false }: ArtProps) {
    const sources = pictureFiles(
        picture === 'failed' ? 'table-missing' : undefined,
    );
    const still = useRef<HTMLImageElement>(null);

    return (
        <div aria-hidden className={classes.art}>
            <div className={classes.still}>
                {picture !== 'not-loaded' && (
                    <picture key={picture}>
                        {sources.map((source, index) => (
                            <source key={index} {...source} />
                        ))}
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
                {picture === 'normal' && <LayerWhenIdle still={still} />}
                {hasZones && <Zones />}
            </div>
        </div>
    );
}

/** Nothing at first. The code of the moving layer loads once the still has and the browser is idle, if it may move at all. */
function LayerWhenIdle({
    still,
}: {
    still: RefObject<HTMLImageElement | null>;
}) {
    const [Layer, setLayer] = useState<typeof MovingLayer | null>(null);

    useEffect(() => {
        const image = still.current;
        let isActive = true;
        let idle = 0;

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

        const whenIdle = () => {
            // Safari has no requestIdleCallback.
            idle =
                typeof window.requestIdleCallback === 'function'
                    ? window.requestIdleCallback(() => void load())
                    : window.setTimeout(() => void load(), 1);
        };

        if (image?.complete && image.naturalWidth > 0) {
            whenIdle();
        } else {
            image?.addEventListener('load', whenIdle, { once: true });
        }

        return () => {
            isActive = false;
            image?.removeEventListener('load', whenIdle);

            if (typeof window.cancelIdleCallback === 'function') {
                window.cancelIdleCallback(idle);
            }

            window.clearTimeout(idle);
        };
    }, [still]);

    return Layer && <Layer still={still} />;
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
            <div className={classes.buttons}>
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
