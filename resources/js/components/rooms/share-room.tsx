import { Check, Copy, Share2 } from 'lucide-react';
import {
    useEffect,
    useId,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import { GameButton } from '@/components/game/controls';
import { inputClass } from '@/components/rooms/text-field';
import { SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useClipboard } from '@/hooks/use-clipboard';
import { show } from '@/routes/destination-goteborg/rooms';
import { t } from '@/lib/i18n';

/** How long the button says that the link was copied, in milliseconds. */
const COPIED_TIME = 3000;

function subscribeToNothing() {
    return () => {};
}

/** Shares the address of the room, else copies it, else shows it to copy by hand. */
export function ShareRoom({
    code,
    isStray,
}: {
    code: string;
    /** Whether a press comes too soon after the page changed. */
    isStray: () => boolean;
}) {
    return (
        <ShareLink
            path={show.url(code)}
            text={t('Join my game. Room code: :code', { code })}
            isStray={isStray}
        />
    );
}

/** Shares an address of this site, else copies it, else shows it to copy by hand. */
export function ShareLink({
    path,
    text,
    isStray = () => false,
    isOnSheet = false,
}: {
    path: string;
    text: string;
    /** Whether a press comes too soon after the page changed. */
    isStray?: () => boolean;
    /** Drawn for a sheet on the table, not for a game. */
    isOnSheet?: boolean;
}) {
    const canShare = useSyncExternalStore(
        subscribeToNothing,
        () => 'share' in navigator,
        () => false,
    );
    const [, copy] = useClipboard();
    const [copiedAt, setCopiedAt] = useState<number | null>(null);
    const [link, setLink] = useState<string | null>(null);

    useEffect(() => {
        if (copiedAt === null) {
            return;
        }

        const timer = setTimeout(() => setCopiedAt(null), COPIED_TIME);

        return () => clearTimeout(timer);
    }, [copiedAt]);

    async function share() {
        if (isStray()) {
            return;
        }

        const url = window.location.origin + path;

        if (canShare) {
            try {
                await navigator.share({
                    url,
                    text,
                });

                return;
            } catch (error) {
                // The person closed the sheet.
                if (error instanceof Error && error.name === 'AbortError') {
                    return;
                }
            }
        }

        if (await copy(url)) {
            setCopiedAt(Date.now());
        } else {
            setLink(url);
        }
    }

    const [Icon, label] =
        copiedAt !== null
            ? [Check, t('Link copied')]
            : canShare
              ? [Share2, t('Share link')]
              : [Copy, t('Copy link')];

    const content = (
        <>
            <Icon className="size-5" aria-hidden />
            {label}
        </>
    );

    return (
        <div className="flex flex-col gap-4">
            {isOnSheet ? (
                <TactileButton
                    variant="white"
                    className="max-w-full self-start hyphens-auto"
                    onClick={() => void share()}
                >
                    {content}
                </TactileButton>
            ) : (
                <GameButton variant="outline" onClick={() => void share()}>
                    {content}
                </GameButton>
            )}
            {link !== null && <LinkField link={link} isOnSheet={isOnSheet} />}
        </div>
    );
}

function LinkField({ link, isOnSheet }: { link: string; isOnSheet: boolean }) {
    const id = useId();
    const input = useRef<HTMLInputElement>(null);

    useEffect(() => input.current?.select(), []);

    if (isOnSheet) {
        return (
            <SheetField id={id} label={t('Copy this link')}>
                {(control) => (
                    <Input {...control} ref={input} readOnly value={link} />
                )}
            </SheetField>
        );
    }

    return (
        <div className="flex flex-col gap-2">
            <Label htmlFor={id} className="text-base/5.5">
                {t('Copy this link')}
            </Label>
            <Input
                ref={input}
                id={id}
                readOnly
                value={link}
                className={inputClass}
            />
        </div>
    );
}
