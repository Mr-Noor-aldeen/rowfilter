# Keep the rows that match

> Part of a set of small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

Filtering a file down to the rows that matter is the step people do in a spreadsheet and then break: the filter applies to a selection instead of the whole sheet, or a column of numbers sorts as text and the "greater than 1000" filter misses half of them.

https://mr-noor-aldeen.github.io/rowfilter/

## What it does

- Pick a column, a condition, a value, and add it. Add as many as you need.
- Conditions combine with **and** (all must hold) or **or** (any one is enough).
- `contains`, `does not contain`, `is exactly`, `is not`, `starts with`, `ends with`, `is greater than`, `is at least`, `is less than`, `is at most`, `is empty`, `is not empty`.
- Upper and lower case are ignored unless you turn that off.
- Remove the matching rows instead of keeping them, for "everything except these".
- The count of kept and dropped rows is on screen before you download, and the download is only the kept rows with the header.

## How it compares

Text conditions compare as text, trimmed of surrounding spaces. The four comparison conditions (`greater than`, `at least`, `less than`, `at most`) compare as numbers when both the cell and your value are numbers, using the same reader as the rest of this set: `1,240.50`, `1.240,50`, `(500)` as -500.

A blank or unreadable cell is **not** "less than 0". It is left out of a numeric comparison rather than treated as zero, because a filter that silently includes blanks is the one that ruins a report.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Twenty-seven checks: case folding on and off, trimmed equality, `is not`, starts/ends, numeric comparison against thousands separators and European decimals, negatives, blanks left out of numeric comparison, empty and not-empty, and/or, invert, the kept and dropped counts, the header row untouched, no conditions keeping everything, a condition on a missing column being ignored, text comparison on a non-numeric column, CSV quoting in and out, semicolon files, Arabic-Indic digits compared as numbers, and Arabic words found when they differ only in their vowel marks, a tatweel, or the spelling of alef, ya or ta marbuta.
