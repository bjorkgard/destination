import type { ReactNode } from 'react';
import { ProfilePart } from '@/components/players/profile-part';
import { t, tc } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { GamePartProps, Split } from '@/types/profile';
import { FeverShape, feverColor } from './components/fever';
import { RoleSymbol } from './components/role-symbol';
import { difficultyName, feverName, roleName } from './lib/names';
import type { Difficulty, Fever, Role } from './types';

type Tally = { games: number; wins: number };

type FeverCount = { fever: Fever; cured: number; eradicated: number };

/** From SummarizeProfile in the game's module. */
type ProfileDetails = Record<
    Split,
    {
        /** Always all four. */
        fevers: FeverCount[];
        outbreaks: number;
        /** Only those played, easiest first. */
        difficulties: ({ difficulty: Difficulty } & Tally)[];
        /** Only those played, most games first. */
        roles: ({ role: Role } & Tally)[];
    }
>;

export function Details({ details, split }: GamePartProps<ProfileDetails>) {
    const { fevers, outbreaks, difficulties, roles } = details[split];
    // Every game has one difficulty.
    const played = difficulties.reduce((sum, { games }) => sum + games, 0);

    return (
        <>
            <ProfilePart title={t('The four fevers')}>
                {/* The four colours are made for a dark ground. */}
                <ul className="four-fevers grid grid-cols-2 gap-x-4 gap-y-6 rounded-box bg-felt p-4 text-on-felt sm:grid-cols-4 sm:p-6">
                    {fevers.map((count) => (
                        <FeverPlace key={count.fever} {...count} />
                    ))}
                </ul>
                <p>
                    {t(':outbreaks in :games', {
                        outbreaks: tc(
                            ':count outbreak|:count outbreaks',
                            outbreaks,
                        ),
                        games: tc(':count game|:count games', played),
                    })}
                </p>
            </ProfilePart>
            <div className="grid gap-6 sm:gap-10 md:grid-cols-2">
                <ProfilePart title={t('Difficulty')}>
                    <ul>
                        {difficulties.map(({ difficulty, ...tally }) => (
                            <TallyRow key={difficulty} {...tally}>
                                {difficultyName(difficulty)}
                            </TallyRow>
                        ))}
                    </ul>
                </ProfilePart>
                <ProfilePart title={t('The roles')}>
                    <ul>
                        {roles.map(({ role, ...tally }) => (
                            <TallyRow
                                key={role}
                                symbol={
                                    <RoleSymbol
                                        role={role}
                                        className="size-5"
                                    />
                                }
                                {...tally}
                            >
                                {roleName(role)}
                            </TallyRow>
                        ))}
                    </ul>
                </ProfilePart>
            </div>
        </>
    );
}

function FeverPlace({ fever, cured, eradicated }: FeverCount) {
    return (
        <li className="flex min-w-0 flex-col items-center gap-1 text-center">
            <FeverShape
                fever={fever}
                className={cn(
                    'mb-1 size-12 forced-colors:text-[CanvasText]!',
                    cured === 0 && 'opacity-40',
                )}
                style={{ color: feverColor(fever) }}
            />
            <span className="font-semibold">{feverName(fever)}</span>
            <span className="text-small tabular-nums">
                {cured === 0
                    ? t('Not cured yet')
                    : tc('Cured :count time|Cured :count times', cured)}
            </span>
            {eradicated > 0 && (
                <span className="text-small tabular-nums">
                    {tc(
                        'Eradicated :count time|Eradicated :count times',
                        eradicated,
                    )}
                </span>
            )}
        </li>
    );
}

function TallyRow({
    symbol,
    games,
    wins,
    children,
}: Tally & { symbol?: ReactNode; children: ReactNode }) {
    return (
        <li className="flex min-h-11 items-center gap-3 border-t border-line py-1">
            {symbol}
            <span className="min-w-0 flex-1 wrap-anywhere">{children}</span>
            <span className="text-end tabular-nums">
                {[
                    tc(':count game|:count games', games),
                    tc(':count win|:count wins', wins),
                ].join(', ')}
            </span>
        </li>
    );
}
