import { TableSurface } from '@/components/table/table-surface';
import { TactileButton } from '@/components/table/tactile-button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useSounds } from '@/hooks/use-sounds';
import { SoundButton } from './sound-button';
import { SoundVolume } from './sound-volume';
import tapUrl from './tap.mp3?url&no-inline';

/** The switch, the volume in a menu, and a sound played as a game does. The choice is the real one of this browser. */
export function PreviewSound() {
    const play = useSounds({ tap: tapUrl });

    return (
        <TableSurface className="py-6 sm:p-6">
            <TableSurface
                material="felt"
                className="mx-auto grid max-w-5xl grid-cols-1 gap-8 px-3 py-8 max-sm:rounded-none sm:p-8"
            >
                <h2 className="text-heading">Sound</h2>
                <div className="flex flex-wrap items-center gap-6">
                    <SoundButton />
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <TactileButton variant="white">Menu</TactileButton>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                            align="start"
                            collisionPadding={8}
                            className="w-72 max-w-[calc(100vw-1rem)]"
                        >
                            <SoundVolume />
                        </DropdownMenuContent>
                    </DropdownMenu>
                    <TactileButton onClick={() => play('tap')}>
                        Play a sound
                    </TactileButton>
                </div>
            </TableSurface>
        </TableSurface>
    );
}
