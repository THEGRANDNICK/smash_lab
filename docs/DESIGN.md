# Smash Lab – design guide

How the site looks and speaks, so new parts fit in. It follows the structure of its sister projects
Court and Carnivinion (see `docs/DESIGN.md` in the Carnivinion repository). Smash Lab is a website,
so their app-only rules (tab bar, sheets, haptics) do not apply.

If this guide and the site disagree, find out which is right and fix the other in the same change.

## Look

The **paper court** is Smash Lab's costume: card stock, masking tape, felt, hard offset shadows
(owner decision 2026-12-22). It lives in surfaces, labels and pictures. The structure under it stays
calm: one column on phones, cards, one main action per screen.

## Colour

Colours are used by name (`@theme` in `src/index.css`), never as hex values in a component.
Illustrations (`PaperScene`, `QuizIcon`, `WorkshopRacket`) may keep their own palette.

| Colour | Means |
|---|---|
| Yellow (`shuttle-500`) fill | the action. Also the bars of a rating |
| Green (`court-700`) fill | selected |
| Dark orange (`shuttle-700`) | text accents on light ground |
| `reel` / `rival` | racket A / racket B in a comparison |
| Red | errors and deleting, always with a word |

Every part works in light and dark, with at least 4.5 : 1 contrast for text.

## Controls

Classes in `src/index.css`. Use these before inventing one. Add `focus-ring` to each.

| Need | Class |
|---|---|
| Main action, one per screen | `btn btn-primary` |
| Any other action | `btn btn-outline` |
| Quiet action | `btn-text` |
| Filter or choice | `chip` with `aria-pressed`; it turns green by itself |

- Targets are at least 40 px in both directions. Links inside running text are the exception.
- The header's "Find my string" is an outline button, and is hidden on the start page and in the quiz.
- Deleting takes two taps: the button asks "Really delete?" for four seconds. No browser dialogs.

## Icons

- One family: `Icon.tsx`, 24 grid, 1.8 outline, round ends, in the colour of the text. Need another? Add it to `iconPaths.ts`.
- An icon comes with a word. Only the menu button stands alone, and it has an `aria-label`.
- No emoji on buttons, filters, headings or ratings. The cut-paper pictures in the quiz are art, not icons.
- A rating always shows its name, never just a symbol.

## Start page

It answers "what do I tap?" and stays short: the opening card, the two classics, the strings with a
popularity rank, and "Browse all strings". The whole lineup lives on its own page only.

## Type

Space Grotesk everywhere. Body text 14 to 16 px, secondary text 13 px (`text-xs`), capital tags and
chart labels 11 px. Nothing is set smaller; labels inside a chart shrink with the chart.

## Words

- Short, friendly, no jargon without an explanation.
- One name per thing: the quiz button is always "Find my string".
- Buttons say what happens, never "OK".

## Before a change is done

1. Clear what to tap, with one yellow button in view?
2. Right at 320, 390 and 1280 px, in light and dark?
3. Nothing cut off or sticking out?
4. Reachable by keyboard, with a visible focus?
5. Empty and error states written?
