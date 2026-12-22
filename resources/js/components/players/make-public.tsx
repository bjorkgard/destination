import { usePage } from '@inertiajs/react';
import { Globe, Share2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import { GameButton, focusRing } from '@/components/game/controls';
import {
    ShareProfile,
    VisibilityDetails,
} from '@/components/players/visibility';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { useVisit } from '@/hooks/use-visit';
import { cn } from '@/lib/utils';
import { update } from '@/routes/profile-visibility';
import type { Auth } from '@/types';
import { t } from '@/lib/i18n';

const errors = () => ({
    offline: t(
        'No connection. Your profile is still private. Check your connection and try again.',
    ),
    server: t(
        'Something went wrong. Your profile is still private. Try again.',
    ),
});

/**
 * After a win, offers to make the profile public and share it. It says what becomes visible before anything changes.
 * The slug and the text are those of ShareProfile.
 */
export function MakePublic({ slug, text }: { slug?: string; text?: string }) {
    const { auth } = usePage<{ auth: Auth | { user: null } }>().props;
    const [isOpen, setIsOpen] = useState(false);
    const { visit, pending, error, clearError } = useVisit();
    const title = useRef<HTMLHeadingElement>(null);
    const user = auth.user;

    if (user === null || user.handle === null) {
        return null;
    }

    const isPublic = user.profile_is_public === true;

    function open(next: boolean) {
        if (pending === null) {
            setIsOpen(next);
            clearError();
        }
    }

    function makePublic() {
        visit('public', update(), {
            data: { profile_is_public: true },
            preserveScroll: true,
            onSuccess: () => title.current?.focus(),
        });
    }

    return (
        <Dialog open={isOpen} onOpenChange={open}>
            <GameButton variant="outline" onClick={() => open(true)}>
                {isPublic ? (
                    <Share2 className="size-5" aria-hidden />
                ) : (
                    <Globe className="size-5" aria-hidden />
                )}
                {isPublic ? t('Share profile') : t('Make public and share')}
            </GameButton>
            <DialogContent
                className="game flex flex-col gap-4 bg-white"
                onOpenAutoFocus={(event) => {
                    event.preventDefault();
                    title.current?.focus();
                }}
            >
                <DialogTitle
                    ref={title}
                    tabIndex={-1}
                    className={cn('rounded-sm text-xl/6.5', focusRing)}
                >
                    {isPublic
                        ? t('Your profile is public')
                        : t('Show your profile to others?')}
                </DialogTitle>
                {isPublic ? (
                    <>
                        <DialogDescription className="text-base text-game-navy">
                            {t('Share the link with anyone you like.')}
                        </DialogDescription>
                        <ShareProfile
                            handle={user.handle}
                            slug={slug}
                            text={text}
                        />
                        <GameButton onClick={() => open(false)}>
                            {t('Done')}
                        </GameButton>
                    </>
                ) : (
                    <>
                        <DialogDescription asChild>
                            <div className="text-game-navy">
                                <VisibilityDetails />
                            </div>
                        </DialogDescription>
                        {error !== null && (
                            <VisitErrorBanner error={error} texts={errors()} />
                        )}
                        <div className="grid grid-cols-2 gap-2 max-[20rem]:grid-cols-1">
                            <GameButton
                                isBusy={pending !== null}
                                onClick={makePublic}
                            >
                                {t('Make public')}
                            </GameButton>
                            <GameButton
                                variant="ghost"
                                isDisabled={pending !== null}
                                onClick={() => open(false)}
                            >
                                {t('Not now')}
                            </GameButton>
                        </div>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
