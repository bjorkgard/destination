import { Head } from '@inertiajs/react';
import SecurityController from '@/actions/App/Http/Controllers/Settings/SecurityController';
import { AuthForm } from '@/components/auth/auth-form';
import PasswordInput from '@/components/password-input';
import { SaveRow } from '@/components/save-row';
import { SettingsTopic } from '@/components/settings-topic';
import { SheetField } from '@/components/table/sheet-field';
import type { Props as ManagePasskeysProps } from '@/components/manage-passkeys';
import ManagePasskeys from '@/components/manage-passkeys';
import type { Props as ManageTwoFactorProps } from '@/components/manage-two-factor';
import ManageTwoFactor from '@/components/manage-two-factor';
import { t } from '@/lib/i18n';

// oxfmt-ignore
type Props = {
    passwordRules: string;
} & ManagePasskeysProps &
    ManageTwoFactorProps;

export default function Security(props: Props) {
    return (
        <>
            <Head title={t('Security settings')} />

            <SettingsTopic
                name="password"
                title={t('Update password')}
                description={t(
                    'Ensure your account is using a long, random password to stay secure',
                )}
            >
                <AuthForm
                    {...SecurityController.update.form()}
                    options={{
                        preserveScroll: true,
                    }}
                    resetOnError={[
                        'password',
                        'password_confirmation',
                        'current_password',
                    ]}
                    resetOnSuccess
                    className="flex flex-col gap-6"
                >
                    {(form) => (
                        <>
                            <SheetField
                                id="current_password"
                                label={t('Current password')}
                                error={form.errors.current_password}
                            >
                                {(control) => (
                                    <PasswordInput
                                        {...control}
                                        name="current_password"
                                        autoComplete="current-password"
                                    />
                                )}
                            </SheetField>

                            <SheetField
                                id="password"
                                label={t('New password')}
                                error={form.errors.password}
                            >
                                {(control) => (
                                    <PasswordInput
                                        {...control}
                                        name="password"
                                        autoComplete="new-password"
                                        passwordrules={props.passwordRules}
                                    />
                                )}
                            </SheetField>

                            <SheetField
                                id="password_confirmation"
                                label={t('Confirm password')}
                                error={form.errors.password_confirmation}
                            >
                                {(control) => (
                                    <PasswordInput
                                        {...control}
                                        name="password_confirmation"
                                        autoComplete="new-password"
                                        passwordrules={props.passwordRules}
                                    />
                                )}
                            </SheetField>

                            <SaveRow
                                form={form}
                                data-test="update-password-button"
                            >
                                {t('Save')}
                            </SaveRow>
                        </>
                    )}
                </AuthForm>
            </SettingsTopic>

            <ManageTwoFactor
                canManageTwoFactor={props.canManageTwoFactor}
                requiresConfirmation={props.requiresConfirmation}
                twoFactorEnabled={props.twoFactorEnabled}
                hasUnfinishedTwoFactorSetup={props.hasUnfinishedTwoFactorSetup}
            />

            <ManagePasskeys
                canManagePasskeys={props.canManagePasskeys}
                passkeys={props.passkeys}
            />
        </>
    );
}
