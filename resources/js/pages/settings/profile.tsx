import { Head, usePage } from '@inertiajs/react';
import { useState } from 'react';
import ProfileVisibilityController from '@/actions/App/Http/Controllers/Settings/ProfileVisibilityController';
import AvatarController from '@/actions/App/Http/Controllers/Settings/AvatarController';
import HandleController from '@/actions/App/Http/Controllers/Settings/HandleController';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import { AuthForm, FormFailure } from '@/components/auth/auth-form';
import { FormStatus } from '@/components/auth/form-status';
import DeleteUser from '@/components/delete-user';
import {
    AvatarPicker,
    HandleField,
    handleHelp,
} from '@/components/handle-fields';
import PasswordInput from '@/components/password-input';
import {
    ShareProfile,
    VisibilityDetails,
    profilePath,
} from '@/components/players/visibility';
import { SaveRow } from '@/components/save-row';
import { SettingsTopic, focusTopic } from '@/components/settings-topic';
import { SheetError, SheetField } from '@/components/table/sheet-field';
import { TactileButton } from '@/components/table/tactile-button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import type { User } from '@/types';
import type { AvatarOption } from '@/types/player';
import { send } from '@/routes/verification';
import { t } from '@/lib/i18n';

type Props = {
    mustVerifyEmail: boolean;
    status?: string;
    /** Null when the handle may change now. */
    handleChangeableOn: string | null;
    avatars: AvatarOption[];
};

/** Settings need a login, so the user is always there; it is narrowed once, here. */
export default function Profile(props: Props) {
    const { user } = usePage().props.auth;

    return user === null ? null : <ProfileSettings {...props} user={user} />;
}

function ProfileSettings({
    mustVerifyEmail,
    status,
    handleChangeableOn,
    avatars,
    user,
}: Props & { user: User }) {
    const [email, setEmail] = useState(user.email);
    // The server stores addresses in lowercase, so only another address needs the password.
    const isChangingEmail = email.trim().toLowerCase() !== user.email;

    return (
        <>
            <Head title={t('Profile settings')} />

            <SettingsTopic
                name="profile"
                title={t('Profile')}
                description={t('Update your name and email address')}
            >
                <AuthForm
                    {...ProfileController.update.form()}
                    options={{
                        preserveScroll: true,
                    }}
                    resetOnError={['current_password']}
                    resetOnSuccess={['current_password']}
                    // The field for the password goes away, and may have the focus.
                    onSuccess={() => {
                        if (isChangingEmail) {
                            focusTopic('profile');
                        }
                    }}
                    className="flex flex-col gap-6"
                >
                    {(form) => (
                        <>
                            <SheetField
                                id="name"
                                label={t('Name')}
                                error={form.errors.name}
                            >
                                {(control) => (
                                    <Input
                                        {...control}
                                        defaultValue={user.name}
                                        name="name"
                                        required
                                        autoComplete="name"
                                        placeholder={t('Full name')}
                                    />
                                )}
                            </SheetField>

                            <SheetField
                                id="email"
                                label={t('Email address')}
                                error={form.errors.email}
                            >
                                {(control) => (
                                    <Input
                                        {...control}
                                        type="email"
                                        defaultValue={user.email}
                                        onChange={(event) =>
                                            setEmail(event.target.value)
                                        }
                                        name="email"
                                        required
                                        autoComplete="username"
                                        placeholder={t('Email address')}
                                    />
                                )}
                            </SheetField>

                            {isChangingEmail && (
                                <SheetField
                                    id="current_password"
                                    label={t('Current password')}
                                    help={t(
                                        'Enter your current password to change your email address.',
                                    )}
                                    error={form.errors.current_password}
                                >
                                    {(control) => (
                                        <PasswordInput
                                            {...control}
                                            name="current_password"
                                            autoComplete="current-password"
                                            required
                                        />
                                    )}
                                </SheetField>
                            )}

                            <SaveRow
                                form={form}
                                data-test="update-profile-button"
                            >
                                {t('Save')}
                            </SaveRow>
                        </>
                    )}
                </AuthForm>

                {mustVerifyEmail && user.email_verified_at === null && (
                    <UnverifiedEmail
                        hasBeenSent={status === 'verification-link-sent'}
                    />
                )}
            </SettingsTopic>

            <SettingsTopic
                name="handle"
                title={t('Handle')}
                description={t(
                    'You can change your handle once every 30 days. Nobody can take your old handle, not even you.',
                )}
            >
                <AuthForm
                    {...HandleController.update.form()}
                    options={{
                        preserveScroll: true,
                    }}
                    // The field is disabled now, and loses the focus.
                    onSuccess={() => focusTopic('handle')}
                    className="flex flex-col gap-6"
                >
                    {(form) => (
                        <>
                            <HandleField
                                defaultValue={user.handle ?? ''}
                                required
                                disabled={handleChangeableOn !== null}
                                help={
                                    handleChangeableOn === null
                                        ? handleHelp()
                                        : t(
                                              'You can change your handle again on :date.',
                                              {
                                                  date: handleChangeableOn,
                                              },
                                          )
                                }
                                error={form.errors.handle}
                            />

                            <SaveRow
                                form={form}
                                isDisabled={handleChangeableOn !== null}
                                data-test="update-handle-button"
                            >
                                {t('Change handle')}
                            </SaveRow>
                        </>
                    )}
                </AuthForm>
            </SettingsTopic>

            <SettingsTopic name="avatar" title={t('Avatar')}>
                <AuthForm
                    {...AvatarController.update.form()}
                    options={{
                        preserveScroll: true,
                    }}
                    className="flex flex-col gap-6"
                >
                    {(form) => (
                        <>
                            <AvatarPicker
                                avatars={avatars}
                                handle={user.handle ?? ''}
                                defaultValue={user.avatar}
                                error={form.errors.avatar}
                                hideLegend
                            />

                            <SaveRow
                                form={form}
                                data-test="update-avatar-button"
                            >
                                {t('Save')}
                            </SaveRow>
                        </>
                    )}
                </AuthForm>
            </SettingsTopic>

            <PublicProfile user={user} />

            <DeleteUser />
        </>
    );
}

/** A request of its own, so it stands outside the form with the address. */
function UnverifiedEmail({ hasBeenSent }: { hasBeenSent: boolean }) {
    return (
        <div className="flex flex-col gap-4 border-t border-line pt-6">
            <p className="text-body">
                {t('Your email address is unverified.')}
            </p>

            <FormStatus>
                {hasBeenSent &&
                    t(
                        'A new verification link has been sent to your email address.',
                    )}
            </FormStatus>

            <AuthForm
                {...send.form()}
                options={{
                    preserveScroll: true,
                }}
                className="flex flex-col items-start gap-4"
            >
                {({ processing, failure }) => (
                    <>
                        <FormFailure kind={failure} />

                        <TactileButton
                            type="submit"
                            variant="white"
                            isBusy={processing}
                            className="max-w-full hyphens-auto"
                        >
                            {t('Resend verification email')}
                        </TactileButton>
                    </>
                )}
            </AuthForm>
        </div>
    );
}

function PublicProfile({ user }: { user: User }) {
    const [isPublic, setIsPublic] = useState(user.profile_is_public);
    const handle = user.handle ?? '';

    return (
        <SettingsTopic
            name="public-profile"
            id="public-profile"
            title={t('Public profile')}
            description={t('Decide whether others can see your statistics.')}
        >
            <AuthForm
                {...ProfileVisibilityController.update.form()}
                transform={() => ({ profile_is_public: isPublic })}
                options={{
                    preserveScroll: true,
                }}
                className="flex flex-col gap-6"
            >
                {(form) => {
                    const error = form.errors.profile_is_public;

                    return (
                        <>
                            <div className="flex flex-col gap-2">
                                <label className="flex min-h-11 items-center gap-3 text-body">
                                    <Checkbox
                                        id="profile_is_public"
                                        checked={isPublic}
                                        onCheckedChange={(checked) =>
                                            setIsPublic(checked === true)
                                        }
                                        aria-invalid={error ? true : undefined}
                                        aria-describedby={
                                            error && 'profile_is_public-error'
                                        }
                                    />
                                    {t(
                                        'Show my profile to anyone with the link',
                                    )}
                                </label>
                                {error && (
                                    <SheetError id="profile_is_public-error">
                                        {error}
                                    </SheetError>
                                )}
                            </div>

                            <VisibilityDetails />

                            {user.profile_is_public && (
                                <div className="flex flex-col gap-3">
                                    <p className="text-small break-all">
                                        {t('Your profile:')}{' '}
                                        {window.location.origin +
                                            profilePath(handle)}
                                    </p>
                                    <ShareProfile handle={handle} isOnSheet />
                                </div>
                            )}

                            <SaveRow
                                form={form}
                                data-test="update-visibility-button"
                            >
                                {t('Save')}
                            </SaveRow>
                        </>
                    );
                }}
            </AuthForm>
        </SettingsTopic>
    );
}
