import { GameTable } from '@/games/destination-goteborg/pages/games/show';
import type { GuideScript } from '@/lib/guide';
import type { GameMap, Rules } from '@/types/game';

/** The game page, played from the positions that the server has played through the engine. */
export default function Guide({
    guide,
    map,
    rules,
}: {
    guide: GuideScript;
    map: GameMap;
    rules: Rules;
}) {
    return (
        <GameTable game={guide.start} map={map} rules={rules} guide={guide} />
    );
}
