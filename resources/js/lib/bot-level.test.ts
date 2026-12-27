import { expect, it } from 'vite-plus/test';
import { botLevelName, botName } from './bot-level';

it.each([
    ['easy', 'Easy', 'Easy bot'],
    ['normal', 'Normal', 'Normal bot'],
    ['hard', 'Hard', 'Hard bot'],
] as const)('names the level %s and its bot', (level, name, bot) => {
    expect(botLevelName(level)).toBe(name);
    expect(botName(level)).toBe(bot);
});
