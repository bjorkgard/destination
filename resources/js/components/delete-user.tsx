import { router } from '@inertiajs/react';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import PasswordInput from '@/components/password-input';
import { SettingsTopic } from '@/components/settings-topic';
import {
    SheetDialog,
    SheetDialogClose,
    SheetDialogContent,
    SheetDialogTrigger,
} from '@/components/table/sheet-dialog';
import { SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';

export default function DeleteUser() {
    return (
        <SettingsTopic
            name="delete-account"
            title={t('Delete account')}
            description={t('Delete your account and all of its resources')}
        >
            <p className="text-body">
                {t('Please proceed with caution, this cannot be undone.')}
            </p>

            <SheetDialog>
                <SheetDialogTrigger asChild>
                    <TactileButton
                        variant="red"
                        className="self-start"
                        data-test="delete-user-button"
                    >
                        {t('Delete account')}
                    </TactileButton>
                </SheetDialogTrigger>
                <SheetDialogContent
                    title={t('Are you sure you want to delete your account?')}
                    description={t(
                        'Once your account is deleted, all of its resources and data will also be permanently deleted. Please enter your password to confirm you would like to permanently delete your account.',
                    )}
                    closesOnOutsidePress={false}
                >
                    <AuthForm
                        {...ProfileController.destroy.form()}
                        options={{
                            preserveScroll: true,
                        }}
                        onStart={() => router.clearHistory()}
                        resetOnSuccess
                        className="flex flex-col gap-6"
                    >
                        {({ processing, errors, failure }) => (
                            <>
                                <SheetField
                                    id="password"
                                    label={t('Password')}
                                    error={errors.password}
                                >
                                    {(control) => (
                                        <PasswordInput
                                            {...control}
                                            name="password"
                                            autoComplete="current-password"
                                        />
                                    )}
                                </SheetField>

                                <FormFailure kind={failure} />

                                <div className="flex flex-wrap gap-3">
                                    <SheetDialogClose asChild>
                                        <TactileButton variant="white">
                                            {t('Cancel')}
                                        </TactileButton>
                                    </SheetDialogClose>
                                    <TactileButton
                                        type="submit"
                                        variant="red"
                                        isBusy={processing}
                                        data-test="confirm-delete-user-button"
                                    >
                                        {t('Delete account')}
                                    </TactileButton>
                                </div>
                            </>
                        )}
                    </AuthForm>
                </SheetDialogContent>
            </SheetDialog>
        </SettingsTopic>
    );
}
