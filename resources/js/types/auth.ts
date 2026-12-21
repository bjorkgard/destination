export type User = {
    id: number;
    name: string;
    email: string;
    /** Null for an account from before handles, until it chooses one. */
    handle: string | null;
    avatar: string | null;
    profile_is_public: boolean;
    role: 'player' | 'admin';
    email_verified_at: string | null;
    two_factor_enabled?: boolean;
    created_at: string;
    updated_at: string;
    [key: string]: unknown;
};

export type Auth = {
    /** Null for a guest. */
    user: User | null;
};

export type Passkey = {
    id: number;
    name: string;
    authenticator: string | null;
    created_at_diff: string;
    last_used_at_diff: string | null;
};

export type TwoFactorSetupData = {
    svg: string;
    url: string;
};

export type TwoFactorSecretKey = {
    secretKey: string;
};
