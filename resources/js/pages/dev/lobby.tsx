import AppLayout from '@/layouts/app-layout';
import Lobby from '@/pages/lobby';
import { lobby } from '@/routes';
import type { LobbyProps } from '@/types/lobby';

/** Three games that do not exist. The one played latest is the last by name, and one has no address. */
const PREVIEW: LobbyProps = {
    games: [
        {
            slug: 'archipelago-post',
            name: 'Archipelago Post',
            description:
                'Carry the mail between the islands before the last ferry leaves, and never twice with the same boat.',
            version: '0.4.0',
            isBeta: true,
            lastPlayed: '3 Dec 2025',
            address: lobby.url(),
        },
        {
            slug: 'market-hall',
            name: 'Market Hall',
            description: 'Sell the last fish of the day.',
            version: '2.0.1',
            isBeta: false,
            lastPlayed: null,
            address: null,
        },
        {
            slug: 'winter-harbour',
            name: 'Winter Harbour',
            description: 'Bring every ship home before the ice does.',
            version: '1.12.3',
            isBeta: false,
            lastPlayed: '18 Dec',
            address: lobby.url(),
        },
    ],
    statistics: {
        people: { games: 18, wins: 7 },
        bots: { games: 140, wins: 61 },
        played: [
            {
                slug: 'winter-harbour',
                name: 'Winter Harbour',
                people: { games: 18, wins: 7 },
                bots: { games: 128, wins: 60 },
            },
            {
                slug: 'archipelago-post',
                name: 'Archipelago Post',
                people: { games: 0, wins: 0 },
                bots: { games: 12, wins: 1 },
            },
        ],
    },
};

/** The preview of the lobby with several games, for those who build it. Only where the site is developed or tested. */
export default function LobbyPreview() {
    return (
        <AppLayout>
            <Lobby {...PREVIEW} />
        </AppLayout>
    );
}
