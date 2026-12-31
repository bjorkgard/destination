import { useState } from 'react';
import { StartErrorBanner } from '@/components/game/banner';
import { CardPage } from '@/components/rooms/card-page';
import { TactileButton } from '@/components/table/tactile-button';
import type { StartError } from '@/hooks/use-start-game';
import { useVisit } from '@/hooks/use-visit';
import type { VisitError } from '@/hooks/use-visit';
import { botLevelName } from '@/lib/bot-level';
import { t } from '@/lib/i18n';
import { store } from '@/routes/four-fevers/play';
import { Choices, DifficultyChoice } from '../components/choices';
import { GameTypeLinks } from '../components/rooms/game-type-links';
import { BOT_LEVELS } from '../lib/bot-levels';
import type { BotLevel } from '@/types/game';
import type { Difficulty, DifficultyOption } from '../types';

export default function Play({
    difficulties,
}: {
    difficulties: DifficultyOption[];
}) {
    const [teammates, setTeammates] = useState('2');
    const [level, setLevel] = useState<BotLevel>('normal');
    const [difficulty, setDifficulty] = useState<Difficulty>('introductory');
    const { visit, pending, error } = useVisit();
    const isStarting = pending !== null;

    return (
        <CardPage title={t('New game')}>
            <GameTypeLinks current="bots" />
            <p>
                {t(
                    'You and your teammates win or lose together. All teammates are bots.',
                )}
            </p>
            <Choices
                heading={t('Number of teammates')}
                options={['1', '2', '3'].map((count) => ({
                    value: count,
                    label: count,
                }))}
                value={teammates}
                isDisabled={isStarting}
                onChange={setTeammates}
            />
            <Choices
                heading={t('Bot level')}
                hint={t('How well your teammates play.')}
                options={BOT_LEVELS.map((each) => ({
                    value: each,
                    label: botLevelName(each),
                }))}
                value={level}
                isDisabled={isStarting}
                onChange={(next) => setLevel(next as BotLevel)}
            />
            <DifficultyChoice
                difficulties={difficulties}
                value={difficulty}
                isDisabled={isStarting}
                onChange={setDifficulty}
            />
            <p>{t('Roles are dealt by chance.')}</p>
            {error !== null && <StartErrorBanner error={startError(error)} />}
            <TactileButton
                isBusy={isStarting}
                onClick={() =>
                    visit('start', store(), {
                        data: {
                            bots: Array.from(
                                { length: Number(teammates) },
                                () => level,
                            ),
                            difficulty,
                        },
                    })
                }
            >
                {isStarting ? t('Starting…') : t('Start game')}
            </TactileButton>
        </CardPage>
    );
}

/** The page only sends what the server accepts, so anything it refuses is a fault and not a choice to change. */
function startError({ kind }: VisitError): StartError {
    return kind === 'offline' || kind === 'unconfirmed' || kind === 'expired'
        ? kind
        : 'server';
}
