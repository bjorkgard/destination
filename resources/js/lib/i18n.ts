export type Locale = 'sv' | 'en';

type Replacements = Record<string, string | number>;

/** The texts of the language in use, by their English text. English itself has none: the key is the text. */
let translations: Record<string, string> = {};

/** Every set of texts received, by language: the server sends each once and may leave it out later. */
const received: Partial<Record<Locale, Record<string, string>>> = {};

let locale: Locale = 'sv';

/** The language this document was first rendered in; null until the first page. */
let documentLocale: Locale | null = null;

/** Takes the language from the props of a page, before the page shows. */
export function setLocaleFrom(props: {
    locale?: unknown;
    translations?: unknown;
}): void {
    if (props.locale !== 'sv' && props.locale !== 'en') {
        return;
    }

    locale = props.locale;
    documentLocale ??= locale;

    const sent = props.translations as
        | { locale?: Locale; texts?: Record<string, string> }
        | undefined;

    if ((sent?.locale === 'sv' || sent?.locale === 'en') && sent.texts) {
        received[sent.locale] = sent.texts;
    }

    translations = received[locale] ?? {};

    if (typeof document !== 'undefined') {
        document.documentElement.lang = locale;
    }
}

/**
 * Whether a page now shown is in another language than this document. Texts are memoised per component, so only
 * a full load makes them all match; the load answers in the page's language, so it cannot repeat.
 */
export function pageNeedsReload(props: { locale?: unknown }): boolean {
    return (
        documentLocale !== null &&
        (props.locale === 'sv' || props.locale === 'en') &&
        props.locale !== documentLocale
    );
}

export function currentLocale(): Locale {
    return locale;
}

/** The text in the language in use, with each ":name" replaced. */
export function t(key: string, replacements: Replacements = {}): string {
    return replace(translations[key] ?? key, replacements);
}

/**
 * The form of the text for a count, as Laravel's trans_choice chooses it: "{1} One|[2,*] :count many", or
 * "one|many". ":count" is the count, with a real minus sign.
 */
export function tc(
    key: string,
    count: number,
    replacements: Replacements = {},
): string {
    const forms = (translations[key] ?? key).split('|');
    const chosen =
        forms.find((form) => matches(form, count)) ??
        forms.filter((form) => !/^\s*[{[]/.test(form))[
            Math.abs(count) === 1 ? 0 : 1
        ] ??
        forms.at(-1)!;

    return replace(chosen.replace(/^\s*(\{[^}]*\}|\[[^\]]*\])\s*/, ''), {
        count: count < 0 ? `−${-count}` : count,
        ...replacements,
    });
}

function matches(form: string, count: number): boolean {
    const exact = /^\s*\{([^}]*)\}/.exec(form);

    if (exact !== null) {
        return exact[1].split(',').map(Number).includes(count);
    }

    const range = /^\s*\[([^,\]]*),([^\]]*)\]/.exec(form);

    if (range === null) {
        return false;
    }

    const [from, to] = [range[1].trim(), range[2].trim()];

    return (
        (from === '*' || count >= Number(from)) &&
        (to === '*' || count <= Number(to))
    );
}

function replace(text: string, replacements: Replacements): string {
    return Object.keys(replacements)
        .sort((a, b) => b.length - a.length)
        .reduce(
            (result, name) =>
                // A function, because a "$&" in a plain string would mean something.
                result.replaceAll(`:${name}`, () => String(replacements[name])),
            text,
        );
}
