All of these files come from Google Fonts under the SIL Open Font License 1.1, cut down to Latin letters and to the widths and weights used here.

- `headline.woff2`: Roboto Serif, by Commercial Type for Google
- `text.woff2`, `text-italic.woff2`: Source Serif 4, by Frank Grießhammer, Adobe
- `franklin.woff2`: Libre Franklin, by Impallari Type
- `song.woff2`: Noto Serif SC Black, by Adobe. Only the characters in `song.txt`, which are the ones in the Chinese pages' own titles. To change a title, add its characters to `song.txt` and cut the font again: `fonttools varLib.instancer NotoSerifSC[wght].ttf wght=900 -o black.ttf`, then `pyftsubset black.ttf --text-file=song.txt --flavor=woff2 --layout-features='' --no-hinting --output-file=song.woff2`. The full-width comma is narrowed from 1000 to 620 units, because at title size its empty half reads as a hole.
