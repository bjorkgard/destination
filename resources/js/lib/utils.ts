import type { InertiaLinkProps } from '@inertiajs/react';
import { clsx } from 'clsx';
import type { ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/** Knows the names of the table in resources/css/app.css. Without them it takes a text style for a text colour and drops it. */
const twMerge = extendTailwindMerge<'focus-table'>({
    extend: {
        theme: {
            text: [
                'display',
                'title',
                'heading',
                'body',
                'label',
                'small',
                'count',
                'score',
            ],
            radius: [
                'sheet',
                'field',
                'piece',
                'box',
                'enamel',
                'felt',
                'card',
                'die',
            ],
            shadow: ['rest', 'raised', 'held', 'above'],
        },
        classGroups: { 'focus-table': ['focus-table'] },
        // A ring given by the caller replaces the focus ring.
        conflictingClassGroups: { 'ring-w': ['focus-table'] },
    },
});

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

export function toUrl(url: NonNullable<InertiaLinkProps['href']>): string {
    return typeof url === 'string' ? url : url.url;
}
