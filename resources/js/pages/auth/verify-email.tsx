import { Head, router } from '@inertiajs/react';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import { FormStatus } from '@/components/auth/form-status';
import { TactileButton } from '@/components/table/tactile-button';
import TextLink from '@/components/text-link';
import { t } from '@/lib/i18n';
import { logout } from '@/routes';
import { send } from '@/routes/verification';

export default function VerifyEmail({ status }: { status?: string }) {
    return (
        <>
            <Head title={t('Email verification')} />

            <FormStatus>
                {status === 'verification-link-sent' &&
                    t(
                        'A new verification link has been sent to the email address you provided during registration.',
                    )}
            </FormStatus>

            <AuthForm {...send.form()} className="flex flex-col gap-6">
                {({ processing, failure }) => (
                    <>
                        <FormFailure kind={failure} />

                        <TactileButton
                            type="submit"
                            variant="white"
                            isBusy={processing}
                            className="px-2 hyphens-auto"
                        >
                            {t('Resend verification email')}
                        </TactileButton>
                    </>
                )}
            </AuthForm>

            <TextLink
                href={logout()}
                onStart={() => router.clearHistory()}
                className="inline-flex min-h-11 items-center self-start text-body"
            >
                {t('Log out')}
            </TextLink>
        </>
    );
}

VerifyEmail.layout = () => ({
    title: t('Email verification'),
    description: t(
        'Please verify your email address by clicking on the link we just emailed to you.',
    ),
});
