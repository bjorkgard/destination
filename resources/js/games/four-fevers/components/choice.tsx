import { ChevronDown } from 'lucide-react';
import { useId } from 'react';
import type { ReactNode } from 'react';
import { FIELD } from '@/components/table/sheet-field';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export type ChoiceOption = { id: string; text: string; detail?: string };

/** More than this many do not fit on a slip as buttons beside each other. */
const MOST_RADIOS = 4;

/** One of several. A few are radio buttons, and many are one field, so that the slip stays low. None may be chosen. */
export function Choice({
    label,
    icon,
    options,
    chosen,
    onChoose,
}: {
    label: string;
    /** What the options are, as a drawing in the field, since the list of a field holds only text. Radio buttons have none. */
    icon?: ReactNode;
    options: ChoiceOption[];
    chosen: string | null;
    onChoose: (id: string) => void;
}) {
    const name = useId();

    if (options.length > MOST_RADIOS) {
        return (
            <div className="relative">
                {icon !== undefined && (
                    <span className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2">
                        {icon}
                    </span>
                )}
                <select
                    aria-label={label}
                    value={chosen ?? ''}
                    onChange={({ target }) => onChoose(target.value)}
                    className={cn(
                        FIELD,
                        'min-h-11 cursor-pointer appearance-none bg-card-stock ps-2 pe-7 @max-[21.25rem]/table:text-label',
                        icon !== undefined && 'ps-9.5',
                    )}
                >
                    <option value="" disabled>
                        {label}
                    </option>
                    {options.map(({ id, text }) => (
                        <option key={id} value={id}>
                            {text}
                        </option>
                    ))}
                </select>
                <ChevronDown
                    aria-hidden
                    className="pointer-events-none absolute end-2 top-1/2 size-4 -translate-y-1/2"
                />
            </div>
        );
    }

    return (
        <div
            role="radiogroup"
            aria-label={label}
            className={cn(
                'grid gap-1',
                options.length > 1 &&
                    'grid-cols-2 @max-[21.25rem]/table:grid-cols-1',
            )}
        >
            {options.map((option) => (
                <RadioRow
                    key={option.id}
                    name={name}
                    {...option}
                    isChosen={option.id === chosen}
                    onChoose={() => onChoose(option.id)}
                />
            ))}
        </div>
    );
}

export function RadioRow({
    name,
    text,
    detail,
    isChosen,
    onChoose,
}: Omit<ChoiceOption, 'id'> & {
    /** The same for all of one group. */
    name: string;
    isChosen: boolean;
    onChoose: () => void;
}) {
    return (
        <label
            className={cn(
                'flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-enamel border border-line px-2 py-0.5 text-small/4.5 has-focus-visible:focus-table',
                isChosen &&
                    'bg-enamel-white text-key inset-ring-2 inset-ring-key',
            )}
        >
            <input
                type="radio"
                name={name}
                checked={isChosen}
                onChange={onChoose}
                className="size-4 shrink-0 cursor-pointer accent-key outline-none"
            />
            <span className="min-w-0">
                <span className="font-semibold">{text}</span>
                {detail !== undefined && (
                    <span className="block">{detail}</span>
                )}
            </span>
        </label>
    );
}

/** The text of a button or a field that waits for a choice of a card. */
export const chooseCard = () => t('Choose a card');
