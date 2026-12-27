import { t } from '@/lib/i18n';
import type { BotLevel } from '@/types/game';

export function botLevelName(level: BotLevel): string {
    switch (level) {
        case 'easy':
            return t('Easy');
        case 'normal':
            return t('Normal');
        case 'hard':
            return t('Hard');
    }
}

export function botName(level: BotLevel): string {
    switch (level) {
        case 'easy':
            return t('Easy bot');
        case 'normal':
            return t('Normal bot');
        case 'hard':
            return t('Hard bot');
    }
}
