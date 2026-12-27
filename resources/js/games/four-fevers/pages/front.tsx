import { Link } from '@inertiajs/react';
import { CardPage } from '@/components/rooms/card-page';
import { t } from '@/lib/i18n';
import { lobby } from '@/routes';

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
            <Link href={lobby()} className="self-start py-2 underline">
                {t('Back')}
            </Link>
        </CardPage>
    );
}
