import type { FormComponentSlotProps } from '@inertiajs/core';
import { Form } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { SheetError } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { answerFailure } from '@/hooks/use-visit';
import type { VisitError } from '@/hooks/use-visit';
import { t } from '@/lib/i18n';

/** Why a form got no real answer. */
type FailureKind = VisitError['kind'];

type AuthFormProps = Omit<
    ComponentProps<typeof Form<Record<string, unknown>>>,
    | 'children'
    | 'onError'
    | 'onHttpException'
    | 'onNetworkError'
    | 'onSubmitCapture'
    // It drops the focus while the form is sent. TactileButton already ignores a second press.
    | 'disableWhileProcessing'
> & {
    /** The failure is for the FormFailure above the submit button. */
    children: (
        form: FormComponentSlotProps & { failure: FailureKind | null },
    ) => ReactNode;
};

/** Inertia's form, which says so on the page when a request fails, and moves the focus to the first wrong field. */
export function AuthForm({ children, onStart, ...props }: AuthFormProps) {
    const [failure, setFailure] = useState<FailureKind | null>(null);
    const [wrongFields, setWrongFields] = useState<string[]>([]);
    const element = useRef<HTMLFormElement>(null);

    // After the errors have been drawn. Each refusal is a new list, so the same one twice moves the focus twice.
    useEffect(() => {
        const controls = [...(element.current?.elements ?? [])];

        firstWrongField(controls as HTMLInputElement[], wrongFields)?.focus();
    }, [wrongFields]);

    return (
        <Form
            {...props}
            // The ref of Inertia's form is not the element.
            onSubmitCapture={(event) => {
                element.current = event.currentTarget;
            }}
            onStart={(visit) => {
                setFailure(null);
                onStart?.(visit);
            }}
            onError={(errors) => setWrongFields(Object.keys(errors))}
            onHttpException={(response) => answerFailure(response, setFailure)}
            onNetworkError={() => {
                setFailure('offline');

                return false;
            }}
        >
            {(form) => children({ ...form, failure })}
        </Form>
    );
}

/** The first in the order of the form, whatever the order of the errors. */
export function firstWrongField<Field extends { name: string }>(
    fields: Field[],
    wrong: string[],
): Field | undefined {
    return fields.find((field) => wrong.includes(field.name));
}

/** One sentence about why the form was not sent. It stands above the submit button. */
export function FormFailure({ kind }: { kind: FailureKind | null }) {
    if (kind === null) {
        return null;
    }

    return (
        <div className="flex flex-col items-start gap-2">
            <SheetError role="alert">{failureText(kind)}</SheetError>
            {kind === 'expired' && (
                <TactileButton
                    variant="white"
                    onClick={() => window.location.reload()}
                >
                    {t('Load')}
                </TactileButton>
            )}
        </div>
    );
}

function failureText(kind: FailureKind): string {
    switch (kind) {
        case 'offline':
        case 'unconfirmed':
            return t('No connection. Try again.');
        case 'expired':
            return t(
                'This page has been open too long. Load it again to continue.',
            );
        case 'limited':
            return t('Too many tries. Wait a minute and try again.');
        default:
            return t('Something went wrong. Try again.');
    }
}
