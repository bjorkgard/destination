import type { FormComponentSlotProps } from '@inertiajs/core';
import type { ComponentProps } from 'react';
import { FormFailure } from '@/components/auth/auth-form';
import { FormStatus } from '@/components/auth/form-status';
import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';

/**
 * The end of a form on a settings page: why it was not sent, its button, and "Saved." beside the button.
 *
 * @example
 * <AuthForm {...update.form()}>{(form) => <SaveRow form={form}>{t('Save')}</SaveRow>}</AuthForm>
 */
export function SaveRow({
    form,
    ...button
}: Omit<
    Extract<ComponentProps<typeof TactileButton>, { href?: undefined }>,
    'form'
> & {
    form: Pick<FormComponentSlotProps, 'processing' | 'recentlySuccessful'> & {
        failure: ComponentProps<typeof FormFailure>['kind'];
    };
}) {
    return (
        <>
            <FormFailure kind={form.failure} />
            <div className="flex flex-wrap items-center gap-4">
                <TactileButton
                    type="submit"
                    isBusy={form.processing}
                    {...button}
                />
                <FormStatus>
                    {form.recentlySuccessful && t('Saved.')}
                </FormStatus>
            </div>
        </>
    );
}
