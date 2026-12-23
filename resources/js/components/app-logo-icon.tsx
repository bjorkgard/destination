import type { SVGAttributes } from 'react';

/** The small mark, for 16 to 36 px. The same shapes as public/favicon.svg; draw both in resources/art/logo/. */
export default function AppLogoIcon(props: SVGAttributes<SVGElement>) {
    return (
        <svg {...props} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
            <rect width="64" height="64" rx="14" fill="#0f1b26" />
            <path
                d="M22 35h20v1C43.8 44 46.05 49.6 51 52v1H13v-1C17.95 49.6 20.2 44 22 36z"
                fill="#ffc478"
            />
            <rect x="8" y="52" width="48" height="8" rx="4" fill="#ffe3bd" />
            <path
                d="M29 0h6V8.38A12 12 0 0 1 40.94 28H46a4 4 0 0 1 4 4Q50 36 42 36H22Q14 36 14 32a4 4 0 0 1 4 -4H23.06A12 12 0 0 1 29 8.38z"
                fill="#fcfcfa"
            />
        </svg>
    );
}
