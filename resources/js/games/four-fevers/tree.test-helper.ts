/** What a page is made of when all its parts are drawn: only what the browser gets. */
export type Drawn = {
    type: string;
    /** React makes a new element when it changes. */
    key: string | null;
    props: Record<string, unknown> & { className?: string };
    parent: Drawn | null;
    children: (Drawn | string)[];
};

type Element = {
    $$typeof: symbol;
    type: unknown;
    key: string | null;
    props: Record<string, unknown> & { children?: unknown };
};

type Context = { $$typeof: symbol; _currentValue: unknown };

// Without an import of react, so that a test can use this file in its mock of react.
const ELEMENT = Symbol.for('react.transitional.element');
const CONTEXT = Symbol.for('react.context');
const FRAGMENT = Symbol.for('react.fragment');

const contexts = new Map<unknown, unknown>();
let isDrawingParts = false;

const contextValue = (context: Context) =>
    contexts.has(context) ? contexts.get(context) : context._currentValue;

/** The hooks of the parts, which keep nothing and run no effects, as when a server draws them. */
const staticHooks: Record<string, (...args: never[]) => unknown> = {
    useState: (initial: unknown) => [
        typeof initial === 'function' ? initial() : initial,
        () => {},
    ],
    useRef: (current: unknown) => ({ current }),
    useMemo: (make: () => unknown) => make(),
    useCallback: (callback: unknown) => callback,
    useEffect: () => undefined,
    useLayoutEffect: () => undefined,
    useEffectEvent: (callback: unknown) => callback,
    useSyncExternalStore: (_: unknown, read: () => unknown) => read(),
    useId: () => 'id',
    useContext: contextValue,
    use: contextValue,
};

/** For vi.mock('react'): the hooks of the page while that runs, and the static ones while its parts are drawn. */
export function hooksFor(
    page: Record<string, unknown>,
): Record<string, unknown> {
    return Object.fromEntries(
        Object.keys(staticHooks).map((name) => [
            name,
            (...args: never[]) =>
                isDrawingParts || !(name in page)
                    ? staticHooks[name](...args)
                    : (page[name] as (...args: never[]) => unknown)(...args),
        ]),
    );
}

/** Draws all parts of what a page has returned. Parts from packages that wrap their function, as the icons, draw nothing. */
export function drawParts(page: unknown): Drawn {
    const root: Drawn = {
        type: 'root',
        key: null,
        props: {},
        parent: null,
        children: [],
    };

    isDrawingParts = true;

    try {
        add(page, root);
    } finally {
        isDrawingParts = false;
    }

    return root;
}

function add(node: unknown, parent: Drawn) {
    if (typeof node === 'string' || typeof node === 'number') {
        parent.children.push(String(node));
    } else if (Array.isArray(node)) {
        node.forEach((one) => add(one, parent));
    } else if ((node as Element | null)?.$$typeof === ELEMENT) {
        addElement(node as Element, parent);
    }
}

function addElement({ type, key, props }: Element, parent: Drawn) {
    if (typeof type === 'string') {
        const drawn: Drawn = {
            type,
            key,
            props: { ...props },
            parent,
            children: [],
        };

        parent.children.push(drawn);
        add(props.children, drawn);
    } else if (typeof type === 'function') {
        add(type(props), parent);
    } else if (type === FRAGMENT) {
        add(props.children, parent);
    } else if ((type as Context).$$typeof === CONTEXT) {
        const had = contexts.has(type);
        const before = contexts.get(type);

        contexts.set(type, props.value);
        add(props.children, parent);

        if (had) {
            contexts.set(type, before);
        } else {
            contexts.delete(type);
        }
    }
}

export const textOf = (node: Drawn | string): string =>
    typeof node === 'string' ? node : node.children.map(textOf).join('');

export function all(node: Drawn): Drawn[] {
    return node.children.flatMap((child) =>
        typeof child === 'string' ? [] : [child, ...all(child)],
    );
}

/** What a selector finds. It knows attributes, one inside another, and lists of them. */
export function select(root: Drawn, selector: string): Drawn[] {
    const paths = selector.split(',').map((path) => path.trim().split(' '));

    return all(root).filter((node) =>
        paths.some((path) => matches(node, path)),
    );
}

function matches(node: Drawn, path: string[]): boolean {
    if (!hasAttributes(node, path.at(-1)!)) {
        return false;
    }

    const outer = path.slice(0, -1);

    if (outer.length === 0) {
        return true;
    }

    for (let { parent } = node; parent !== null; { parent } = parent) {
        if (matches(parent, outer)) {
            return true;
        }
    }

    return false;
}

function hasAttributes({ props }: Drawn, part: string): boolean {
    const attributes = [...part.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)];

    if (attributes.map(([text]) => text).join('') !== part) {
        throw new Error(`The test cannot read the selector "${part}".`);
    }

    return attributes.every(
        ([, name, value]) =>
            props[name] != null &&
            (value === undefined ||
                `${props[name] as string | number}` === value),
    );
}

/** Whether it shows where the list of actions lies on the table, or else where a button opens it. */
export function isShown(node: Drawn, hasList: boolean): boolean {
    for (let at: Drawn | null = node; at !== null; at = at.parent) {
        const classes = (at.props.className ?? '').split(/\s+/);
        const inList = classes.filter(
            (name) => hasList && name.startsWith('four-fevers-list:'),
        );
        const isHidden = inList.some((name) => name.endsWith(':hidden'))
            ? true
            : classes.includes('hidden') &&
              !inList.some((name) => /:(grid|(inline-)?flex)$/.test(name));

        if (isHidden) {
            return false;
        }
    }

    return true;
}
