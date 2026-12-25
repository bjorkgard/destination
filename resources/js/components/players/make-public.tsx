import { usePage } from '@inertiajs/react';
import { Globe, Share2 } from 'lucide-react';
import { useState } from 'react';
import { VisitErrorBanner } from '@/components/game/banner';
import {
    ShareProfile,
    VisibilityDetails,
} from '@/components/players/visibility';
import {
    SheetDialog,
    SheetDialogClose,
    SheetDialogContent,
    SheetDialogTrigger,
} from '@/components/table/sheet-dialog';
import { TactileButton } from '@/components/table/tactile-button';
import { useVisit } from '@/hooks/use-visit';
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
        });
    }

    return (
        <SheetDialog open={isOpen} onOpenChange={open}>
            <SheetDialogTrigger asChild>
                <TactileButton variant="white" className="self-start">
                    {isPublic ? (
                        <Share2 className="size-5" aria-hidden />
                    ) : (
                        <Globe className="size-5" aria-hidden />
                    )}
                    {isPublic ? t('Share profile') : t('Make public and share')}
                </TactileButton>
            </SheetDialogTrigger>
            {isPublic ? (
                <SheetDialogContent
                    // Another sheet, so that the focus reads it out once the profile is public.
                    key="public"
                    title={t('Your profile is public')}
                    description={t('Share the link with anyone you like.')}
                >
                    <ShareProfile
                        handle={user.handle}
                        slug={slug}
                        text={text}
                        isOnSheet
                    />
                    <SheetDialogClose asChild>
                        <TactileButton className="self-start">
                            {t('Done')}
                        </TactileButton>
                    </SheetDialogClose>
                </SheetDialogContent>
            ) : (
                <SheetDialogContent
                    key="private"
                    title={t('Show your profile to others?')}
                    aria-describedby="visibility-details"
                >
                    <div id="visibility-details">
                        <VisibilityDetails />
                    </div>
                    {error !== null && (
                        <VisitErrorBanner error={error} texts={errors()} />
                    )}
                    <div className="flex flex-wrap gap-3">
                        <SheetDialogClose asChild>
                            <TactileButton
                                variant="white"
                                isDisabled={pending !== null}
                            >
                                {t('Not now')}
                            </TactileButton>
                        </SheetDialogClose>
                        <TactileButton
                            isBusy={pending !== null}
                            onClick={makePublic}
                        >
                            {t('Make public')}
                        </TactileButton>
                    </div>
                </SheetDialogContent>
            )}
        </SheetDialog>
    );
}
