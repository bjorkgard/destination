import { Head } from '@inertiajs/react';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { StartErrorBanner } from '@/components/game/banner';
import { GameButton, focusRing } from '@/components/game/controls';
import {
    GuideOffer,
    HowToPlayLink,
} from '@/games/destination-goteborg/components/game/guide-links';
import { LanguageSwitch } from '@/components/language-switch';
import { GameTypeLinks } from '@/games/destination-goteborg/components/rooms/game-type-links';
import { PageHeading } from '@/components/rooms/page-heading';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useStartGame } from '@/hooks/use-start-game';
import { botLevelName } from '@/lib/bot-level';
import { cn } from '@/lib/utils';
import type { BotLevel } from '@/types/game';
import { t } from '@/lib/i18n';

export default function CreateGame() {
    const [bots, setBots] = useState<BotLevel[]>(['easy', 'easy']);
    const { start, isStarting, error } = useStartGame();

    return (
        <main className="game min-h-dvh px-4 py-6 lg:py-16">
            <Head title={t('New game')} />
            <div className="mx-auto -mt-4 mb-2 flex max-w-[30rem] justify-end lg:-mt-12">
                <LanguageSwitch className="text-white focus-visible:ring-white" />
            </div>
            <div className="mx-auto flex max-w-[30rem] flex-col gap-6 rounded-lg bg-white p-4 lg:p-6">
                <GuideOffer />
                <PageHeading>{t('New game')}</PageHeading>
                <GameTypeLinks current="bots" />
                <div className="flex flex-col gap-2">
                    <p>
                        {t(
                            'Claim routes across Göteborg and connect the stations on your trips. You play against bots.',
                        )}
                    </p>
                    <HowToPlayLink />
                </div>
                <fieldset className="min-w-0">
                    <legend className="mb-2 font-semibold">
                        {t('Number of opponents')}
                    </legend>
                    <Choices
                        label={t('Number of opponents')}
                        options={['1', '2', '3', '4'].map((count) => ({
                            value: count,
                            label: count,
                        }))}
                        value={String(bots.length)}
                        isDisabled={isStarting}
                        onChange={(count) =>
                            setBots(
                                Array.from(
                                    { length: Number(count) },
                                    (_, index) => bots[index] ?? 'easy',
                                ),
                            )
                        }
                    />
                </fieldset>
                <fieldset className="min-w-0">
                    <legend className="mb-2 font-semibold">
                        {t('Opponent level')}
                    </legend>
                    <div className="flex flex-col gap-2">
                        {bots.map((bot, index) => (
                            <div
                                key={index}
                                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1"
                            >
                                <span>
                                    {t('Opponent :number', {
                                        number: index + 1,
                                    })}
                                </span>
                                <div className="w-48 max-w-full">
                                    <Choices
                                        label={t('Opponent :number', {
                                            number: index + 1,
                                        })}
                                        options={[
                                            {
                                                value: 'easy',
                                                label: botLevelName('easy'),
                                            },
                                            {
                                                value: 'normal',
                                                label: botLevelName('normal'),
                                            },
                                        ]}
                                        value={bot}
                                        isDisabled={isStarting}
                                        onChange={(level) =>
                                            setBots(
                                                bots.with(
                                                    index,
                                                    level as BotLevel,
                                                ),
                                            )
                                        }
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                    <p className="mt-3 text-sm text-game-muted">
                        {t(
                            'Easy makes simple choices. Normal plans its trips.',
                        )}
                    </p>
                </fieldset>
                {error !== null && <StartErrorBanner error={error} />}
                <GameButton isBusy={isStarting} onClick={() => start(bots)}>
                    {isStarting ? t('Starting…') : t('Start game')}
                </GameButton>
            </div>
        </main>
    );
}

/** One choice of several, side by side. A press on the chosen one keeps it. */
function Choices({
    label,
    options,
    value,
    isDisabled,
    onChange,
}: {
    label: string;
    options: { value: string; label: string }[];
    value: string;
    isDisabled: boolean;
    onChange: (value: string) => void;
}) {
    return (
        <ToggleGroup
            type="single"
            variant="outline"
            aria-label={label}
            value={value}
            onValueChange={(next) => {
                if (next !== '' && !isDisabled) {
                    onChange(next);
                }
            }}
            className="w-full shadow-none!"
        >
            {options.map((option) => (
                <ToggleGroupItem
                    key={option.value}
                    value={option.value}
                    aria-disabled={isDisabled || undefined}
                    className={cn(
                        'h-auto min-h-11 flex-1 px-1 text-base aria-disabled:cursor-not-allowed aria-disabled:opacity-50 data-[state=on]:inset-ring-2 data-[state=on]:inset-ring-game-blue',
                        focusRing,
                    )}
                >
                    {option.value === value && (
                        <Check
                            className="text-game-blue max-[20rem]:hidden"
                            aria-hidden
                        />
                    )}
                    {option.label}
                </ToggleGroupItem>
            ))}
        </ToggleGroup>
    );
}
