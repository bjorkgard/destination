import { router } from '@inertiajs/react';
import { reloadIfGated } from '@/lib/gate';
import { inTime } from '@/lib/live';
import type { RoomAnswer } from '@/games/destination-goteborg/lib/room';
import type { RoomData } from '@/types/room';

/** Loads the room page again behind the scenes. Its answer is the new page, whatever became of the room. */
export function reloadRoom(): Promise<RoomAnswer | null> {
    return inTime(
        (onCancelToken) =>
            new Promise((resolve) => {
                router.reload({
                    onCancelToken,
                    onSuccess: ({ props }) => {
                        const room = props.room as RoomData | null | undefined;

                        resolve({ version: room?.version ?? null, errors: {} });
                    },
                    onError: (errors) => resolve({ version: null, errors }),
                    onHttpException: ({ status, headers }) => {
                        if (reloadIfGated(status)) {
                            return false;
                        }

                        // A room that is gone has a page too. A limit does not end the lobby.
                        if (headers['x-inertia'] && status !== 429) {
                            return;
                        }

                        resolve(null);

                        return false;
                    },
                    onNetworkError: () => {
                        resolve(null);

                        return false;
                    },
                });
            }),
    );
}
