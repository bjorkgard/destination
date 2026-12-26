import { expect, it } from 'vite-plus/test';
import { layerFileOf } from './layer';

it('finds the layer of a game by its slug', async () => {
    await expect(
        layerFileOf('destination-goteborg')?.(),
    ).resolves.toHaveProperty('sizes');
});
