import { Link } from '@inertiajs/react';
import { CardPage } from '@/components/rooms/card-page';
import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { lobby } from '@/routes';
import { howToPlay } from '@/routes/four-fevers';
import { create } from '@/routes/four-fevers/play';

export default function Front({
    description,
    gameVersion,
}: {
    description: string;
    gameVersion: string;
}) {
    return (
        <CardPage title="Four Fevers">
            <p>{description}</p>
            <p className="text-sm text-muted-foreground">
                Four Fevers {gameVersion}
            </p>
            <TactileButton href={create()}>{t('Play')}</TactileButton>
            <Link href={howToPlay()} className="self-start py-2 underline">
                {t('How to play')}
            </Link>
            <Link href={lobby()} className="self-start py-2 underline">
                {t('Back')}
            </Link>
        </CardPage>
    );
}
