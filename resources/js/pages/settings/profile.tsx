import { Form, Head, usePage } from '@inertiajs/react';
import { Link } from '@inertiajs/react';
import { useState } from 'react';
import ProfileVisibilityController from '@/actions/App/Http/Controllers/Settings/ProfileVisibilityController';
import HandleController from '@/actions/App/Http/Controllers/Settings/HandleController';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import DeleteUser from '@/components/delete-user';
import { HandleField, handleHelp } from '@/components/handle-fields';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import {
    ShareProfile,
    VisibilityDetails,
    profilePath,
} from '@/components/players/visibility';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { edit } from '@/routes/profile';
import type { Auth } from '@/types';
import { send } from '@/routes/verification';
import { t } from '@/lib/i18n';

type PageProps = {
    auth: Auth;
};

export default function Profile({
    mustVerifyEmail,
    status,
    handleChangeableOn,
}: {
    mustVerifyEmail: boolean;
    status?: string;
    /** Null when the handle may change now. */
    handleChangeableOn: string | null;
}) {
    const { auth } = usePage<PageProps>().props;
    const [email, setEmail] = useState(auth.user.email);
    // The server stores addresses in lowercase, so only another address needs the password.
    const isChangingEmail = email.trim().toLowerCase() !== auth.user.email;

    return (
        <>
            <Head title={t('Profile settings')} />

            <h1 className="sr-only">{t('Profile settings')}</h1>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title={t('Profile')}
                    description={t('Update your name and email address')}
                />

                <Form
                    {...ProfileController.update.form()}
                    options={{
                        preserveScroll: true,
                    }}
                    resetOnError={['current_password']}
                    resetOnSuccess={['current_password']}
                    className="space-y-6"
                >
                    {({ processing, errors }) => (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="name">{t('Name')}</Label>

                                <Input
                                    id="name"
                                    className="mt-1 block w-full"
                                    defaultValue={auth.user.name}
                                    name="name"
                                    required
                                    autoComplete="name"
                                    placeholder={t('Full name')}
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.name}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="email">
                                    {t('Email address')}
                                </Label>

                                <Input
                                    id="email"
                                    type="email"
                                    className="mt-1 block w-full"
                                    defaultValue={auth.user.email}
                                    onChange={(event) =>
                                        setEmail(event.target.value)
                                    }
                                    name="email"
                                    required
                                    autoComplete="username"
                                    placeholder={t('Email address')}
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.email}
                                />
                            </div>

                            {isChangingEmail && (
                                <div className="grid gap-2">
                                    <Label htmlFor="current_password">
                                        {t('Current password')}
                                    </Label>

                                    <PasswordInput
                                        id="current_password"
                                        name="current_password"
                                        className="mt-1 block w-full"
                                        autoComplete="current-password"
                                        placeholder={t('Current password')}
                                        required
                                    />

                                    <p className="text-sm text-muted-foreground">
                                        {t(
                                            'Enter your current password to change your email address.',
                                        )}
                                    </p>

                                    <InputError
                                        message={errors.current_password}
                                    />
                                </div>
                            )}

                            {mustVerifyEmail &&
                                auth.user.email_verified_at === null && (
                                    <div>
                                        <p className="-mt-4 text-sm text-muted-foreground">
                                            {t(
                                                'Your email address is unverified.',
                                            )}{' '}
                                            <Link
                                                href={send()}
                                                as="button"
                                                className="text-foreground underline decoration-neutral-300 underline-offset-4 transition-colors duration-300 ease-out hover:decoration-current! dark:decoration-neutral-500"
                                            >
                                                {t(
                                                    'Click here to re-send the verification email.',
                                                )}
                                            </Link>
                                        </p>

                                        {status ===
                                            'verification-link-sent' && (
                                            <div className="mt-2 text-sm font-medium text-green-600">
                                                {t(
                                                    'A new verification link has been sent to your email address.',
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}

                            <div className="flex items-center gap-4">
                                <Button
                                    disabled={processing}
                                    data-test="update-profile-button"
                                >
                                    {t('Save')}
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </div>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title={t('Handle')}
                    description={t(
                        'You can change your handle once every 30 days. Nobody can take your old handle, not even you.',
                    )}
                />

                <Form
                    {...HandleController.update.form()}
                    options={{
                        preserveScroll: true,
                    }}
                    className="space-y-6"
                >
                    {({ processing, errors }) => (
                        <>
                            <HandleField
                                className="mt-1 block w-full"
                                defaultValue={auth.user.handle ?? ''}
                                required
                                disabled={handleChangeableOn !== null}
                                help={
                                    handleChangeableOn === null
                                        ? handleHelp()
                                        : t(
                                              'You can change your handle again on :date.',
                                              { date: handleChangeableOn },
                                          )
                                }
                                error={errors.handle}
                            />

                            <div className="flex items-center gap-4">
                                <Button
                                    disabled={
                                        processing ||
                                        handleChangeableOn !== null
                                    }
                                    data-test="update-handle-button"
                                >
                                    {t('Change handle')}
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </div>

            <PublicProfile />

            <DeleteUser />
        </>
    );
}

function PublicProfile() {
    const { auth } = usePage<PageProps>().props;
    const [isPublic, setIsPublic] = useState(auth.user.profile_is_public);
    const handle = auth.user.handle ?? '';

    return (
        <div id="public-profile" className="scroll-mt-4 space-y-6">
            <Heading
                variant="small"
                title={t('Public profile')}
                description={t(
                    'Decide whether others can see your statistics.',
                )}
            />

            <Form
                {...ProfileVisibilityController.update.form()}
                transform={() => ({ profile_is_public: isPublic })}
                options={{
                    preserveScroll: true,
                }}
                className="space-y-6"
            >
                {({ processing, errors, recentlySuccessful }) => (
                    <>
                        <div className="flex items-center gap-3">
                            <Checkbox
                                id="profile_is_public"
                                checked={isPublic}
                                onCheckedChange={(checked) =>
                                    setIsPublic(checked === true)
                                }
                            />
                            <Label htmlFor="profile_is_public">
                                {t('Show my profile to anyone with the link')}
                            </Label>
                        </div>

                        <InputError message={errors.profile_is_public} />

                        <VisibilityDetails />

                        {auth.user.profile_is_public && (
                            <div className="space-y-2">
                                <p className="text-sm break-all">
                                    {t('Your profile:')}{' '}
                                    {window.location.origin +
                                        profilePath(handle)}
                                </p>
                                <ShareProfile handle={handle} />
                            </div>
                        )}

                        <div className="flex items-center gap-4">
                            <Button
                                disabled={processing}
                                data-test="update-visibility-button"
                            >
                                {t('Save')}
                            </Button>

                            {recentlySuccessful && (
                                <p
                                    role="status"
                                    className="text-sm text-muted-foreground"
                                >
                                    {t('Saved.')}
                                </p>
                            )}
                        </div>
                    </>
                )}
            </Form>
        </div>
    );
}

Profile.layout = () => ({
    breadcrumbs: [
        {
            title: t('Profile settings'),
            href: edit(),
        },
    ],
});
