import { Head, usePage } from '@inertiajs/react';
import { useEffect, useSyncExternalStore } from 'react';
import { PreviewChat } from '@/components/chat/preview-chat';
import { PlatformBar } from '@/components/shell/platform-bar';
import { PreviewSound } from '@/components/sound/preview-sound';
import { PreviewButton } from '@/components/table/preview-button';
import { PreviewLampCases } from '@/components/table/preview-lamp-cases';
import { PreviewRound } from '@/components/table/preview-round';
import { PreviewScene } from '@/components/table/preview-scene';
import { PreviewStates } from '@/components/table/preview-states';
import { applyTheme } from '@/hooks/use-appearance';
import type { User } from '@/types';

/** The preview of the table and its parts, for those who build it. In plain English, and only where the site is developed or tested. */
export default function Table() {
    const isEvening = useRootClass('dark');
    const isGreyscale = useRootClass('grayscale');
    const isBlurred = useRootClass('blur-xs');

    // The choices of the bar last as long as the page. Nothing is stored.
    useEffect(
        () => () => {
            document.documentElement.classList.remove('grayscale', 'blur-xs');
            applyTheme();
        },
        [],
    );

    return (
        <>
            <ShellPreview />
            <main className="min-h-dvh bg-room text-ink">
                <Head title="Table preview" />
                <h1 className="sr-only">Table preview</h1>
                <div
                    role="group"
                    aria-label="How the page is shown"
                    className="sticky top-0 z-10 flex flex-wrap gap-2 bg-sheet p-2 shadow-rest *:grow"
                >
                    <PreviewButton
                        isPressed={!isEvening}
                        onClick={() => toggleRootClass('dark', false)}
                    >
                        Day
                    </PreviewButton>
                    <PreviewButton
                        isPressed={isEvening}
                        onClick={() => toggleRootClass('dark', true)}
                    >
                        Evening
                    </PreviewButton>
                    <PreviewButton
                        isPressed={isGreyscale}
                        onClick={() => toggleRootClass('grayscale')}
                    >
                        Greyscale
                    </PreviewButton>
                    <PreviewButton
                        isPressed={isBlurred}
                        onClick={() => toggleRootClass('blur-xs')}
                    >
                        Blur
                    </PreviewButton>
                </div>
                <PreviewScene />
                <PreviewRound />
                <PreviewStates />
                <PreviewChat />
                <PreviewSound />
                <PreviewLampCases />
                <FocusList />
            </main>
        </>
    );
}

/** A made-up player, with a handle of the longest length allowed. */
const PREVIEW_PLAYER: User = {
    id: 0,
    name: 'Preview Player',
    email: 'preview@example.test',
    handle: 'Kungsportsavenyn2026',
    avatar: null,
    profile_is_public: false,
    role: 'player',
    email_verified_at: null,
    created_at: '',
    updated_at: '',
};

/** The platform bar, as a guest and as a player. Its log out and language do nothing here. */
function ShellPreview() {
    const { url } = usePage();

    return (
        <div className="grid gap-4 bg-room py-4 text-ink">
            <section aria-label="Guest (preview)">
                <p className="px-6 text-small sm:px-10">Guest (preview)</p>
                <PlatformBar user={null} links={[]} preview />
            </section>
            <section aria-label="Player (preview)">
                <p className="px-6 text-small sm:px-10">Player (preview)</p>
                <PlatformBar
                    user={PREVIEW_PLAYER}
                    links={[
                        // The page's own address, so the link shows as current. Its route exists only here.
                        { label: 'This page', href: { url, method: 'get' } },
                    ]}
                    preview
                />
            </section>
        </div>
    );
}

/** What no test here can see. */
function FocusList() {
    return (
        <section
            aria-labelledby="focus-list"
            className="mx-auto grid max-w-2xl gap-4 px-3 py-10 text-body"
        >
            <h2 id="focus-list" className="text-heading">
                Check by hand, with the keyboard only
            </h2>
            <ol className="grid list-decimal gap-2 ps-6">
                <li>
                    Press Your turn, then Tab back to an open card that can be
                    played. It rises, and no edge cuts its ring.
                </li>
                <li>
                    Press Enter on it. The card is picked, the lamp comes down,
                    and the focus stays on the card.
                </li>
                <li>
                    Press Escape. The choice is let go, and the focus stays on
                    the card. Pick it again.
                </li>
                <li>
                    Go on to Take the card and press Enter twice. The button is
                    busy, takes one press, and keeps the focus.
                </li>
                <li>
                    Pick Ferry, press Enter on Take the card and Shift+Tab back
                    to the card within the wait. When the answer comes, the
                    focus is on the empty place, not on the page.
                </li>
                <li>
                    When the move is done, the focus is still on the button. It
                    cannot be pressed until the next turn.
                </li>
                <li>
                    Pick a card and press Confirm, but refused. The reason
                    stands in text, the choice stays, and the focus has not
                    moved.
                </li>
                <li>
                    Pick a card, go to Cancel and press Enter. The focus stays
                    on Cancel.
                </li>
                <li>
                    Press Another player&apos;s turn. The lamp moves, and the
                    focus does not.
                </li>
                <li>
                    On the second table, press Enter on the die. It rolls and
                    keeps the focus. Tab to Move your marker and press Enter.
                    Press Enter on The rules: the sheet opens under the button,
                    and the focus stays on it.
                </li>
                <li>
                    Under Chat, press Enter twice on a button. The focus goes to
                    the heading, not to the field. Escape and the cross close
                    the chat and give the focus back.
                </li>
                <li>
                    In a chat with messages, press Enter on Bo and hide the
                    messages. One row takes their place, and Show brings them
                    back. The focus is never lost.
                </li>
                <li>
                    Under Sound, press Enter and then Space on the loudspeaker.
                    It turns off and on, and keeps the focus. In the menu, go
                    through the levels with the arrow keys and press Enter on
                    each. The menu stays open until Escape.
                </li>
            </ol>
            <p>
                In Chrome, reduced motion, forced colours and more contrast are
                under Rendering in the developer tools. For large text, set the
                browser&apos;s own font size to very large.
            </p>
        </section>
    );
}

function toggleRootClass(name: string, isOn?: boolean) {
    document.documentElement.classList.toggle(name, isOn);
}

function subscribe(callback: () => void) {
    const observer = new MutationObserver(callback);

    observer.observe(document.documentElement, { attributeFilter: ['class'] });

    return () => observer.disconnect();
}

function useRootClass(name: string): boolean {
    return useSyncExternalStore(
        subscribe,
        () => document.documentElement.classList.contains(name),
        () => false,
    );
}
