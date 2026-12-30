import { Check } from 'lucide-react';
import { useId } from 'react';
import type { ReactNode } from 'react';
import { focusRing } from '@/components/game/controls';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { difficultyName } from '../lib/names';
import type { Difficulty, DifficultyOption } from '../types';

/** The difficulty of a match, for whoever starts it. */
export function DifficultyChoice({
    difficulties,
    value,
    isDisabled,
    onChange,
}: {
    difficulties: DifficultyOption[];
    value: Difficulty;
    isDisabled: boolean;
    onChange: (difficulty: Difficulty) => void;
}) {
    return (
        <Choices
            heading={t('Match difficulty')}
            hint={t('How many Epidemic cards are in the deck.')}
            options={difficulties.map(({ value: each, epidemicCards }) => ({
                value: each,
                label: difficultyName(each),
                detail: epidemicCards,
            }))}
            value={value}
            isDisabled={isDisabled}
            onChange={(next) => onChange(next as Difficulty)}
        />
    );
}

/** One choice of several, side by side. A press on the chosen one keeps it. */
export function Choices({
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
