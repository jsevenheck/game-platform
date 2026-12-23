# Blackout content

These CSV files are the only source for Blackout's content. Every server start deletes the
content tables and rebuilds them from here, so edit these files, never the database.

| File                           | Required columns     | Optional column   |
| ------------------------------ | -------------------- | ----------------- |
| `categories.csv`               | `name_en`, `name_de` |                   |
| `tasks.csv`                    | `text_en`, `text_de` | `requires_letter` |
| `default_excluded_letters.csv` | `letter`             |                   |

- `requires_letter` accepts `1/0`, `true/false`, `yes/no` and `ja/nein`; without it, a task
  needs a letter. Put `{letter}` where the letter belongs in the text.
- `,` and `;` both work as delimiters. Duplicates and rows with an empty required column are
  skipped.

```csv
text_en,text_de,requires_letter
Starts with letter {letter},Beginnt mit dem Buchstaben {letter},1
Has exactly two syllables,Hat genau zwei Silben,0
```
