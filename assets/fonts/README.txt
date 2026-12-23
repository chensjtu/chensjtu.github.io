Fonts of this site and their jobs

cy-serif.woff2         What is said and what is made: name, headings, lead sentences, titles of works.
cy-serif-medium.woff2  The same for smaller titles.
                       Cut from Spectral. SIL OFL 1.1, LICENSE-Spectral.txt
cy-song.woff2          The Chinese of the serif. Made from FandolSong: thin strokes strengthened for light
                       text on dark. GPL v3 with font exception, LICENSE-Fandol.txt
inter-latin.woff2      What explains and what is pressed. Inter, Latin only. SIL OFL 1.1, LICENSE-Inter.txt
cy-mono.woff2          What is counted: dates, years, data files. Cut from IBM Plex Mono.
                       SIL OFL 1.1, LICENSE-Plex.txt
cy-hand.woff2          The hand: the second name on the cover and the invitation at the end.
                       Cut from EB Garamond Medium Italic. SIL OFL 1.1, LICENSE-EBGaramond.txt
cy-kai.woff2           The Chinese of the hand, six characters. Made from FandolKai.
                       GPL v3 with font exception, LICENSE-Fandol.txt

make_fonts.py makes all of them except Inter, and is the source of the two Chinese ones
(original fonts: https://ctan.org/pkg/fandol). cy-song holds only the characters used in
headings and lead sentences: run it again when one of those changes. Until then a new
character shows in the system's font.
