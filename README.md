# English Sentence & Meaning Practice

## Files
- `index.html` — page structure
- `style.css` — large-font responsive styling
- `app.js` — navigation, matching, checking, and connector lines
- `data.json` — editable lesson content and sentence data

## Run it
Because the page loads `data.json` with `fetch()`, run it through a local web server rather than opening `index.html` directly.

For example, in this folder run:
```bash
python3 -m http.server 8000
```
Then open `http://localhost:8000`.

## JSON structure
`texts` contains text objects. Each text has a `title` and `sentences`.
Each sentence has:
- `id`: unique sentence ID
- `english`: complete English sentence
- `translation`: complete Chinese translation
- `parts`: an ordered list that reconstructs the English sentence exactly

A `parts` item can be:
- Plain text: `{"text":"The ", "kind":"plain"}`
- A vocabulary word: `{"text":"library ", "kind":"word", "pos":"noun", "meaning":"图书馆"}`
- A phrase: `{"text":"focus on ", "kind":"phrase", "meaning":"专注于"}`

Keep spaces and punctuation in `text` exactly as they appear in the full sentence. Annotated word/phrase items appear in the Chinese meaning row in the same order. Phrases all use the same purple color. Word colors are based on `pos`: noun (blue), verb (red), adjective (green), adverb (purple), pronoun (orange), preposition (teal), conjunction (gold), other (gray).
