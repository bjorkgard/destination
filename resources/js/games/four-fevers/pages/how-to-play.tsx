import { Link, usePage } from '@inertiajs/react';
import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Banner } from '@/components/game/banner';
import { CardPage } from '@/components/rooms/card-page';
import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { show } from '@/routes/four-fevers';
import { match as guidedMatch } from '@/routes/four-fevers/how-to-play';
import { wayBack } from '../lib/guide';
import { difficultyName, roleName } from '../lib/names';
import { ROLES, abilitiesOf } from '../lib/roles';
import type { DifficultyOption, Rules } from '../types';

/** The short rules, with their numbers from the game, and the way to the guided match. */
export default function HowToPlay({
    rules,
    difficulties,
}: {
    /** How many Epidemic cards there are depends on the difficulty. */
    rules: Omit<Rules, 'epidemicCards'>;
    difficulties: DifficultyOption[];
}) {
    const { url } = usePage();
    const query = wayBack(url);
    const play = (
        <TactileButton href={guidedMatch({ query })}>
            {t('Play the guided match')}
        </TactileButton>
    );
    const backToMatch = query.from !== undefined && (
        <Link
            href={query.from}
            className="inline-block self-start py-2 underline"
        >
            {t('Back to the match')}
        </Link>
    );

    return (
        <CardPage
            title={t('How to play')}
            banner={
                query.room !== undefined && (
                    <Banner tone="warning" icon={TriangleAlert} isAlert={false}>
                        {t(
                            'Your match goes on without you. A turn has three minutes. After two missed turns in a row a bot takes your seat, and if it still has it at the end, it counts as leaving early.',
                        )}{' '}
                        {backToMatch}
                    </Banner>
                )
            }
        >
            <p>
                {t(
                    'You are a team against four fevers that spread over the world. Find all :count cures together. You all win, or you all lose.',
                    { count: rules.cures },
                )}
            </p>
            {play}
            <Part heading={t('A turn')}>
                <ol className="grid list-decimal gap-1 ps-5">
                    <li>
                        {t('Take up to :count actions.', {
                            count: rules.actions,
                        })}
                    </li>
                    <li>
                        {t(
                            'Draw :count cards. More than :limit in your hand, and you discard.',
                            {
                                count: rules.cardsPerDraw,
                                limit: rules.handLimit,
                            },
                        )}
                    </li>
                    <li>
                        {t(
                            'The fevers spread: :least to :most infection cards are turned, and each puts a piece in its city.',
                            {
                                least: Math.min(...rules.infectionRates),
                                most: Math.max(...rules.infectionRates),
                            },
                        )}
                    </li>
                </ol>
            </Part>
            <Part heading={t('The actions')}>
                <Terms
                    terms={[
                        [
                            t('Move'),
                            t(
                                'Go to a city next to yours. Or fly: to the city of a card you pay, anywhere with the card of the city you are in, or free between two stations.',
                            ),
                        ],
                        [
                            t('Treat'),
                            t(
                                'Take away one piece where you are, or all of that fever once it is cured.',
                            ),
                        ],
                        [
                            t('Share'),
                            t(
                                'Give or take the card of the city that you are both in.',
                            ),
                        ],
                        [
                            t('Build'),
                            t(
                                'Pay the card of the city you are in, and it gets a research station.',
                            ),
                        ],
                        [
                            t('Cure'),
                            t(
                                'At a research station, pay :count cards of one fever.',
                                { count: rules.cardsForCure },
                            ),
                        ],
                    ]}
                />
                <p>
                    {t(
                        "Event cards can be played on anyone's turn, and take no action.",
                    )}
                </p>
            </Part>
            <Part heading={t('Outbreaks and epidemics')}>
                <p>
                    {t(
                        'A city holds :count pieces of a fever. If it would get one more, it breaks out: every city next to it gets a piece instead.',
                        { count: rules.piecesPerCity },
                    )}
                </p>
                <p>
                    {t(
                        'An epidemic fills a city, can make more cards turn each time, and puts the used infection cards back on top. The same cities are then hit again.',
                    )}
                </p>
                <p>
                    {t('Epidemics in a match:')}{' '}
                    {difficulties
                        .map(
                            ({ value, epidemicCards }) =>
                                `${difficultyName(value)}: ${epidemicCards}`,
                        )
                        .join(', ')}
                </p>
            </Part>
            <Part heading={t('The roles')}>
                <Terms
                    terms={ROLES.map((role) => [
                        roleName(role),
                        // Its first sentence is the gist. The role card in the match has all of it.
                        abilitiesOf(role)[0].text.replace(/\. .*/, '.'),
                    ])}
                />
            </Part>
            <Part heading={t('How it ends')}>
                <p>
                    {t('You win as soon as all :count cures are found.', {
                        count: rules.cures,
                    })}
                </p>
                <p>
                    {t(
                        'You lose at outbreak number :outbreaks, when a piece is needed and all :pieces of that fever are on the map, or when a player must draw and fewer than :cards cards are left.',
                        {
                            outbreaks: rules.outbreaks,
                            pieces: rules.piecesPerFever,
                            cards: rules.cardsPerDraw,
                        },
                    )}
                </p>
            </Part>
            {play}
            {backToMatch || (
                <Link href={show()} className="self-start py-2 underline">
                    {t('Back')}
                </Link>
            )}
        </CardPage>
    );
}

function Part({ heading, children }: { heading: string; children: ReactNode }) {
    return (
        <section className="grid gap-2">
            <h2 className="text-lg font-semibold">{heading}</h2>
            {children}
        </section>
    );
}

function Terms({ terms }: { terms: [string, string][] }) {
    return (
        <dl className="grid gap-1.5">
            {terms.map(([term, text]) => (
                <div key={term}>
                    <dt className="inline font-semibold">{term}:</dt>{' '}
                    <dd className="inline">{text}</dd>
                </div>
            ))}
        </dl>
    );
}
