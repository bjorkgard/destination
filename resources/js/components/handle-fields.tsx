import { Check } from 'lucide-react';
import type { ComponentProps } from 'react';
import { PlayerAvatar } from '@/components/players/avatar';
import { SheetError, SheetField } from '@/components/table/sheet-field';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { AvatarOption } from '@/types/player';
import { t } from '@/lib/i18n';

export function handleHelp(): string {
    return t(
        '3 to 20 letters a to z, å, ä, ö, digits or hyphens. Others see it in games instead of your name.',
    );
}

/** The handle field of the forms where a player chooses or changes it. */
export function HandleField({
    error,
    help = handleHelp(),
    ...props
}: Omit<ComponentProps<typeof Input>, 'className'> & {
    error: string | undefined;
    help?: string;
}) {
    return (
        <SheetField id="handle" label={t('Handle')} help={help} error={error}>
            {(control) => (
                <Input
                    {...control}
                    name="handle"
                    maxLength={20}
                    autoComplete="nickname"
                    autoCapitalize="none"
                    spellCheck={false}
                    {...props}
                />
            )}
        </SheetField>
    );
}

/** A choice of avatars as a group of radio buttons, each a tile with the picture above its name. */
export function AvatarPicker({
    avatars,
    handle,
    error,
    defaultValue,
    hideLegend = false,
}: {
    avatars: AvatarOption[];
    handle: string;
    error: string | undefined;
    /** The current avatar. Nothing is selected when it is not among the avatars. */
    defaultValue?: string | null;
    /** For a page whose heading already says "Avatar". */
    hideLegend?: boolean;
}) {
    return (
        <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className={cn(hideLegend ? 'sr-only' : 'mb-2 text-label')}>
                {t('Avatar')}
            </legend>
            {/* Above the tiles, so that it is seen beside the first one, which takes the focus. */}
            {error && <SheetError id="avatar-error">{error}</SheetError>}
            {/* Three in a row at 360 px. */}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1">
                {avatars.map((avatar) => (
                    <label
                        key={avatar.value}
                        className="relative flex cursor-pointer flex-col items-center gap-1 px-0.5 py-2 text-center text-small"
                    >
                        {/* The button is the edge of the tile, so its ring and its focus go around the tile. */}
                        <input
                            type="radio"
                            name="avatar"
                            value={avatar.value}
                            defaultChecked={avatar.value === defaultValue}
                            required
                            aria-describedby={error && 'avatar-error'}
                            className="peer absolute inset-0 cursor-pointer appearance-none rounded-field border border-line inset-ring-enamel outline-none checked:inset-ring-3 focus-visible:z-10 focus-visible:focus-table"
                        />
                        <PlayerAvatar
                            handle={handle}
                            avatar={avatar.value}
                            className="size-12 text-lg"
                        />
                        <span className="max-w-full wrap-break-word hyphens-auto">
                            {avatar.label}
                        </span>
                        <span
                            aria-hidden="true"
                            className="absolute top-1 right-1 hidden size-5 place-items-center rounded-full bg-enamel text-white ring-1 ring-white peer-checked:grid"
                        >
                            <Check className="size-3.5" strokeWidth={3} />
                        </span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
