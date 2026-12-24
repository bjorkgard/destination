import type { ComponentProps } from 'react';
import InputError from '@/components/input-error';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { initialOf } from '@/lib/player';
import { cn } from '@/lib/utils';
import type { AvatarOption } from '@/types/player';
import { t } from '@/lib/i18n';

export function handleHelp(): string {
    return t(
        '3 to 20 letters a to z, å, ä, ö, digits or hyphens. Others see it in games instead of your name.',
    );
}

/** The disc that shows a player. Until the avatars are drawn, it shows the first letter of the handle. */
export function PlayerAvatar({
    handle,
    className,
}: {
    handle: string;
    className?: string;
}) {
    return (
        <span
            aria-hidden
            className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-full bg-game-tint text-lg font-semibold text-game-navy',
                className,
            )}
        >
            {initialOf(handle)}
        </span>
    );
}

/** The handle field of the forms where a player chooses or changes it. */
export function HandleField({
    error,
    help = handleHelp(),
    ...props
}: ComponentProps<typeof Input> & {
    error: string | undefined;
    help?: string;
}) {
    return (
        <div className="grid gap-2">
            <Label htmlFor="handle">{t('Handle')}</Label>
            <Input
                id="handle"
                name="handle"
                maxLength={20}
                autoComplete="nickname"
                autoCapitalize="none"
                spellCheck={false}
                aria-describedby="handle-help"
                aria-invalid={error !== undefined || undefined}
                {...props}
            />
            <p id="handle-help" className="text-sm text-muted-foreground">
                {help}
            </p>
            <InputError message={error} />
        </div>
    );
}

/** A choice of avatars as a group of radio buttons, each with its name. */
export function AvatarPicker({
    avatars,
    handle,
    error,
    tabIndex,
    defaultValue,
    hideLegend = false,
}: {
    avatars: AvatarOption[];
    handle: string;
    error: string | undefined;
    tabIndex?: number;
    /** The current avatar. Nothing is selected when it is not among the avatars. */
    defaultValue?: string | null;
    /** For a page whose heading already says "Avatar". */
    hideLegend?: boolean;
}) {
    return (
        <fieldset className="grid gap-2">
            <legend
                className={cn(
                    hideLegend ? 'sr-only' : 'mb-2 text-sm font-medium',
                )}
            >
                {t('Avatar')}
            </legend>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13.5rem),1fr))] gap-2">
                {avatars.map((avatar) => (
                    <label
                        key={avatar.value}
                        className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-input p-2 text-sm has-checked:border-game-blue has-checked:bg-game-tint/40 has-focus-visible:focus-table"
                    >
                        <input
                            type="radio"
                            name="avatar"
                            value={avatar.value}
                            defaultChecked={avatar.value === defaultValue}
                            required
                            tabIndex={tabIndex}
                            className="size-4 shrink-0 accent-game-blue focus-visible:outline-none"
                        />
                        <PlayerAvatar handle={handle} />
                        <span className="min-w-0 wrap-break-word">
                            {avatar.label}
                        </span>
                    </label>
                ))}
            </div>
            <InputError message={error} />
        </fieldset>
    );
}
