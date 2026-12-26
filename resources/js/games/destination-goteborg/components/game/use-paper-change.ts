import { useEffect, useEffectEvent } from 'react';

/** What lies over the table, and leaves something else under the pointer when it comes or goes. */
const PAPERS = ['[data-slip]', '[data-lamp="message"]', '[role="dialog"]'];

function holdsPaper(node: Node): boolean {
    return (
        node instanceof Element &&
        PAPERS.some(
            (paper) =>
                node.matches(paper) || node.querySelector(paper) !== null,
        )
    );
}

/**
 * Runs when a message, a slip or a sheet comes, changes or goes, whatever the cause, and when the page itself comes. It
 * follows the page as it is drawn, because each seat keeps its own sheet, and a sheet is there until it has faded. The
 * browser tells before it handles the next press.
 */
export function usePaperChange(onChange: () => void) {
    const tell = useEffectEvent(onChange);

    useEffect(() => {
        const papers = new MutationObserver((changes) => {
            if (
                changes.some(
                    ({ type, addedNodes, removedNodes }) =>
                        type === 'attributes' ||
                        [...addedNodes, ...removedNodes].some(holdsPaper),
                )
            ) {
                tell();
            }
        });

        tell();
        // The paper of a slip stays when the slip is about something else.
        papers.observe(document.body, {
            subtree: true,
            childList: true,
            attributeFilter: ['data-slip'],
        });

        return () => papers.disconnect();
    }, []);
}
