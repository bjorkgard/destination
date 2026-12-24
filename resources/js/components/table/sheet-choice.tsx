import { Check } from 'lucide-react';
import type { ComponentType } from 'react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';

export type SheetOption<Value extends string> = {
    value: Value;
    label: string;
    icon?: ComponentType<{ 'aria-hidden': true }>;
    /** The language of the label, when it is not the page's. */
    lang?: string;
};

/**
 * One of a few, side by side on a sheet. The chosen one is a white enamel plate with its line and a check mark.
 *
 * @example
 * <SheetChoice label="Language" options={languages} value="sv" onChange={switchLanguage} />
 */
export function SheetChoice<Value extends string>({
    label,
    options,
    value,
    onChange,
    fillsWidth = false,
}: {
    label: string;
    options: SheetOption<Value>[];
    value: Value;
    /** Not called when the chosen one is pressed. */
    onChange: (value: Value) => void;
    /** At every size, for a sheet beside something else. */
    fillsWidth?: boolean;
}) {
    const check = (isChosen: boolean) =>
        isChosen && <Check className="max-[20rem]:hidden" aria-hidden />;

    return (
        <ToggleGroup
            type="single"
            variant="outline"
            aria-label={label}
            value={value}
            onValueChange={(next) => {
                if (next !== '') {
                    onChange(next as Value);
                }
            }}
            className={cn(
                'w-full items-stretch shadow-none! max-[20rem]:flex-col',
                !fillsWidth && 'sm:w-fit',
            )}
        >
            {options.map(({ value: each, label: name, icon: Icon, lang }) => (
                <ToggleGroupItem
                    key={each}
                    value={each}
                    lang={lang}
                    className={cn(
                        'h-auto min-h-12 flex-1 border-line px-3 py-2 text-label whitespace-normal text-ink first:rounded-l-enamel last:rounded-r-enamel hover:text-ink data-[state=on]:bg-enamel-white data-[state=on]:text-key data-[state=on]:inset-ring-2 data-[state=on]:inset-ring-key max-[20rem]:rounded-enamel! max-[20rem]:border-l!',
                        !fillsWidth && 'sm:flex-none sm:px-4',
                        // Three with icons are too wide for a phone in one line each.
                        Icon && 'max-sm:flex-col max-sm:gap-1',
                    )}
                >
                    {Icon ? (
                        <span className="flex gap-2">
                            {check(each === value)}
                            <Icon aria-hidden />
                        </span>
                    ) : (
                        check(each === value)
                    )}
                    {name}
                </ToggleGroupItem>
            ))}
        </ToggleGroup>
    );
}
