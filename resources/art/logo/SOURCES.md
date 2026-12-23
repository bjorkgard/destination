# Sources of the logo

A hanging lamp whose light forms a game pawn. We drew it ourselves, from no other picture. All rights reserved.

## Drawings

- `mark.svg`: from 48 px and up.
- `small-mark.svg`: from 16 to 36 px, and the favicon. Its edges lie on whole pixels at 16 and 32 px, except the sides of the cord.
- `mark-square.svg`: the mark without round corners, for Apple, which rounds them itself.
- `mark-maskable.svg`: the mark at 80%, inside the circle that every mask keeps. Only the cord goes on to the edge.
- `lockup-light.svg` and `lockup-dark.svg`: the mark and the name, for light and dark grounds.

The lamp has the same shapes in all but `small-mark.svg`. Change it in every file.

## The name

- **What:** "Game Room" in Familjen Grotesk SemiBold (600), version 2.002, as paths with the font's kerning and -0.01 em between letters. The font file is not in git.
- **Creator:** The Familjen Grotesk Project Authors, <https://github.com/Familjen-Sthlm/Familjen-Grotesk>.
- **Licence:** [SIL Open Font License 1.1](https://openfontlicense.org).
- **File:** <https://fonts.bunny.net/familjen-grotesk/files/familjen-grotesk-latin-600-normal.woff2>
- **SHA-256:** `4becdcd6d182685a5bc7f961e49f8991538cd42acabf4ffbba72654f26743620`

## Export

With Google Chrome and ImageMagick 7 installed:

    python3 -I resources/art/logo/export.py

It writes the icons to `public/` and the lockups to `docs/images/`. Give a folder to write there instead, and set `CHROME` to use another Chrome.
