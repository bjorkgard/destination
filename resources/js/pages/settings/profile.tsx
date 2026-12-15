import { Form, Head, usePage } from '@inertiajs/react';
import { Link } from '@inertiajs/react';
import { useState } from 'react';
import ProfileVisibilityController from '@/actions/App/Http/Controllers/Settings/ProfileVisibilityController';
import HandleController from '@/actions/App/Http/Controllers/Settings/HandleController';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import DeleteUser from '@/components/delete-user';
import { HANDLE_HELP, HandleField } from '@/components/handle-fields';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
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

    return (
        <>
            <Head title="Profile settings" />

            <h1 className="sr-only">Profile settings</h1>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title="Profile"
                    description="Update your name and email address"
                />

                <Form
                    {...ProfileController.update.form()}
                    options={{
                        preserveScroll: true,
                    }}
                    className="space-y-6"
                >
                    {({ processing, errors }) => (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="name">Name</Label>

                                <Input
                                    id="name"
                                    className="mt-1 block w-full"
                                    defaultValue={auth.user.name}
                                    name="name"
                                    required
                                    autoComplete="name"
                                    placeholder="Full name"
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.name}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="email">Email address</Label>

                                <Input
                                    id="email"
                                    type="email"
                                    className="mt-1 block w-full"
                                    defaultValue={auth.user.email}
                                    name="email"
                                    required
                                    autoComplete="username"
                                    placeholder="Email address"
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.email}
                                />
                            </div>

                            {mustVerifyEmail &&
                                auth.user.email_verified_at === null && (
                                    <div>
                                        <p className="-mt-4 text-sm text-muted-foreground">
                                            Your email address is unverified.{' '}
                                            <Link
                                                href={send()}
                                                as="button"
                                                className="text-foreground underline decoration-neutral-300 underline-offset-4 transition-colors duration-300 ease-out hover:decoration-current! dark:decoration-neutral-500"
                                            >
                                                Click here to re-send the
                                                verification email.
                                            </Link>
                                        </p>

                                        {status ===
                                            'verification-link-sent' && (
                                            <div className="mt-2 text-sm font-medium text-green-600">
                                                A new verification link has been
                                                sent to your email address.
                                            </div>
                                        )}
                                    </div>
                                )}

                            <div className="flex items-center gap-4">
                                <Button
                                    disabled={processing}
                                    data-test="update-profile-button"
                                >
                                    Save
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </div>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title="Handle"
                    description="You can change your handle once every 30 days. Nobody can take your old handle, not even you."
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
                                        ? HANDLE_HELP
                                        : `You can change your handle again on ${handleChangeableOn}.`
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
                                    Change handle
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
                title="Public profile"
                description="Decide whether others can see your statistics."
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
                                Show my profile to anyone with the link
                            </Label>
                        </div>

                        <InputError message={errors.profile_is_public} />

                        <VisibilityDetails />

                        {auth.user.profile_is_public && (
                            <div className="space-y-2">
                                <p className="text-sm break-all">
                                    Your profile:{' '}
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
                                Save
                            </Button>

                            {recentlySuccessful && (
                                <p
                                    role="status"
                                    className="text-sm text-muted-foreground"
                                >
                                    Saved.
                                </p>
                            )}
                        </div>
                    </>
                )}
            </Form>
        </div>
    );
}

Profile.layout = {
    breadcrumbs: [
        {
            title: 'Profile settings',
            href: edit(),
        },
    ],
};
