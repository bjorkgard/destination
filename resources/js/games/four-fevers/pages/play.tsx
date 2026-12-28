import { Check } from 'lucide-react';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { StartErrorBanner } from '@/components/game/banner';
import { GameButton, focusRing } from '@/components/game/controls';
import { CardPage } from '@/components/rooms/card-page';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { StartError } from '@/hooks/use-start-game';
import { useVisit } from '@/hooks/use-visit';
import type { VisitError } from '@/hooks/use-visit';
import { botLevelName } from '@/lib/bot-level';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { store } from '@/routes/four-fevers/play';

// The page uses the card pages' buttons until the table's come with the board (T55).
const difficultyNames = {
    introductory: () => t('Introductory'),
    standard: () => t('Standard'),
    heroic: () => t('Heroic'),
};
export default function Play({
    difficulties,
}: {
    difficulties: {
        value: keyof typeof difficultyNames;
        epidemicCards: number;
    }[];
}) {
    const [teammates, setTeammates] = useState('2');
    const [difficulty, setDifficulty] = useState('introductory');
    const { visit, pending, error } = useVisit();
    const isStarting = pending !== null;

    return (
        <CardPage title={t('New game')}>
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
            <section className="flex flex-col gap-1">
                <h2 className="font-semibold">{t('Bot level')}</h2>
                <p className="text-sm text-game-muted">
                    {t('How well your teammates play.')}
                </p>
                <p>{botLevelName('easy')}</p>
            </section>
            <Choices
                heading={t('Match difficulty')}
                hint={t('How many Epidemic cards are in the deck.')}
                options={difficulties.map(({ value, epidemicCards }) => ({
                    value,
                    label: difficultyNames[value](),
                    detail: epidemicCards,
                }))}
                value={difficulty}
                isDisabled={isStarting}
                onChange={setDifficulty}
            />
            <p>{t('Roles are dealt by chance.')}</p>
            {error !== null && <StartErrorBanner error={startError(error)} />}
            <GameButton
                isBusy={isStarting}
                onClick={() =>
                    visit('start', store(), {
                        data: {
                            bots: Array.from(
                                { length: Number(teammates) },
                                () => 'easy',
                            ),
                            difficulty,
                        },
                    })
                }
            >
                {isStarting ? t('Starting…') : t('Start game')}
            </GameButton>
        </CardPage>
    );
}

/** The page only sends what the server accepts, so anything it refuses is a fault and not a choice to change. */
function startError({ kind }: VisitError): StartError {
    return kind === 'offline' || kind === 'unconfirmed' || kind === 'expired'
        ? kind
        : 'server';
}

/** One choice of several, side by side. A press on the chosen one keeps it. */
function Choices({
    heading,
    hint,
    options,
    value,
    isDisabled,
    onChange,
}: {
    heading: string;
    hint?: string;
    options: { value: string; label: string; detail?: ReactNode }[];
    value: string;
    isDisabled: boolean;
    onChange: (value: string) => void;
}) {
    const id = useId();

    return (
        <section className="flex flex-col gap-2">
            <div className="flex flex-col gap-1">
                <h2 id={`${id}-heading`} className="font-semibold">
                    {heading}
                </h2>
                {hint !== undefined && (
                    <p id={`${id}-hint`} className="text-sm text-game-muted">
                        {hint}
                    </p>
                )}
            </div>
            <ToggleGroup
                type="single"
                variant="outline"
                aria-labelledby={`${id}-heading`}
                aria-describedby={hint === undefined ? undefined : `${id}-hint`}
                value={value}
                onValueChange={(next) => {
                    if (next !== '' && !isDisabled) {
                        onChange(next);
                    }
                }}
                className="w-full items-stretch shadow-none!"
            >
                {options.map((option) => (
                    <ToggleGroupItem
                        key={option.value}
                        value={option.value}
                        aria-disabled={isDisabled || undefined}
                        className={cn(
                            'h-auto min-h-11 flex-1 flex-wrap gap-x-1 gap-y-0 px-1 py-1 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 data-[state=on]:inset-ring-2 data-[state=on]:inset-ring-game-blue',
                            focusRing,
                        )}
                    >
                        <span
                            className={
                                option.detail === undefined
                                    ? 'text-base'
                                    : 'basis-full'
                            }
                        >
                            {option.label}
                        </span>
                        {option.detail !== undefined && (
                            <span className="text-base">{option.detail}</span>
                        )}
                        {option.value === value && (
                            <Check
                                className="text-game-blue max-[20rem]:hidden"
                                aria-hidden
                            />
                        )}
                    </ToggleGroupItem>
                ))}
            </ToggleGroup>
        </section>
    );
}
