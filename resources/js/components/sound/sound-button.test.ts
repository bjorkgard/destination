import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, expect, it, vi } from 'vite-plus/test';
import type { TactileButtonProps } from '@/components/table/tactile-button';
import { setLocaleFrom } from '@/lib/i18n';
import type { SoundChoice } from '@/lib/sound';
import { SoundButton } from './sound-button';

const { sound, plate } = vi.hoisted(() => ({
    sound: {
        choice: { isOn: true, volume: 'low' } as SoundChoice,
        choose: vi.fn(),
    },
    plate: {} as { onClick: () => void },
}));

vi.mock('@/hooks/use-sounds', () => ({ useSoundChoice: () => sound.choice }));
vi.mock('@/lib/sound', () => ({ chooseSound: sound.choose }));

vi.mock('@/components/table/tactile-button', async (importOriginal) => {
    const actual =
        await importOriginal<
            typeof import('@/components/table/tactile-button')
        >();

    return {
        ...actual,
        TactileButton: (props: TactileButtonProps) => {
            plate.onClick = props.onClick as () => void;

            return createElement(actual.TactileButton, props);
        },
    };
});

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

beforeEach(() => {
    vi.clearAllMocks();
});

function draw(isOn: boolean): string {
    sound.choice = { isOn, volume: 'high' };

    return renderToStaticMarkup(createElement(SoundButton));
}

it.each([
    [true, 'true'],
    [false, 'false'],
])(
    'is a switch named Sound that says its state when on is %s',
    (isOn, checked) => {
        const button = /<button[^>]*>/.exec(draw(isOn))![0];

        expect(button).toContain('role="switch"');
        expect(button).toContain('aria-label="Sound"');
        expect(button).toContain(`aria-checked="${checked}"`);
    },
);

it('crosses the loudspeaker when sound is off', () => {
    expect(draw(true)).toContain('lucide-volume2');
    expect(draw(true)).not.toContain('lucide-volume-x');
    expect(draw(false)).toContain('lucide-volume-x');
});

it.each([true, false])(
    'turns to the other state when on is %s, and leaves the volume',
    (isOn) => {
        draw(isOn);
        plate.onClick();

        expect(sound.choose).toHaveBeenCalledExactlyOnceWith({ isOn: !isOn });
    },
);
