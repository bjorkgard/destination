import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export const SheetDialog = DialogPrimitive.Root;
export const SheetDialogTrigger = DialogPrimitive.Trigger;
export const SheetDialogClose = DialogPrimitive.Close;

/** A shorter time out than in. Only a player who wants motion sees the sheet travel. */
const FADE =
    'duration-(--time-move) data-[state=closed]:animate-out data-[state=closed]:duration-(--time-lift) data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:duration-120!';

/**
 * A sheet above the table: in the centre, and along the bottom edge on a phone. What it holds scrolls inside it when
 * the screen is low. It never opens another one.
 *
 * @example
 * <SheetDialog>
 *     <SheetDialogTrigger asChild><TactileButton variant="red">Remove</TactileButton></SheetDialogTrigger>
 *     <SheetDialogContent title="Remove the passkey?">
 *         <SheetDialogClose asChild><TactileButton variant="white">Cancel</TactileButton></SheetDialogClose>
 *     </SheetDialogContent>
 * </SheetDialog>
 */
export function SheetDialogContent({
    title,
    description,
    closesOnOutsidePress = true,
    className,
    children,
    ...props
}: Omit<
    ComponentProps<typeof DialogPrimitive.Content>,
    'title' | 'onInteractOutside'
> & {
    title: string;
    description?: ReactNode;
    /** False when something typed would be lost. */
    closesOnOutsidePress?: boolean;
}) {
    return (
        <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay
                className={cn('fixed inset-0 z-50 bg-shade-down', FADE)}
            />
            <DialogPrimitive.Content
                onInteractOutside={(event) => {
                    if (!closesOnOutsidePress) {
                        event.preventDefault();
                    }
                }}
                className={cn(
                    'fixed inset-x-0 bottom-0 z-50 flex max-h-[calc(100dvh-1.5rem)] flex-col rounded-t-sheet border border-transparent bg-sheet text-ink shadow-above outline-none [--focus-gap:var(--color-sheet)] dark:border-line',
                    'sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[28rem] sm:max-w-[calc(100%-3rem)] sm:-translate-1/2 sm:rounded-sheet',
                    'motion-safe:data-[state=open]:slide-in-from-bottom-4',
                    FADE,
                    className,
                )}
                {...props}
            >
                <DialogPrimitive.Title
                    // Takes the focus when what had it goes.
                    tabIndex={-1}
                    className="shrink-0 rounded-sheet p-4 pe-16 text-heading wrap-break-word hyphens-auto outline-none focus-visible:focus-table-inset sm:p-6 sm:pe-18"
                >
                    {title}
                </DialogPrimitive.Title>
                {/* The padding at the top keeps room for the focus ring of what comes first. */}
                <div className="flex min-h-0 flex-col gap-6 overflow-y-auto px-4 pt-2 pb-4 wrap-break-word sm:px-6 sm:pb-6">
                    {description !== undefined && (
                        <DialogPrimitive.Description className="text-body text-ink-soft">
                            {description}
                        </DialogPrimitive.Description>
                    )}
                    {children}
                </div>
                {/* Last, so that the first field or button takes the focus when it opens. */}
                <DialogPrimitive.Close
                    data-close=""
                    className="absolute end-2 top-2 inline-flex size-11 items-center justify-center rounded-sheet hover:bg-sheet-soft focus-visible:focus-table sm:end-4 sm:top-4"
                >
                    <X className="size-5" aria-hidden />
                    <span className="sr-only">{t('Close')}</span>
                </DialogPrimitive.Close>
            </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
    );
}
