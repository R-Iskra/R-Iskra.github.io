# r-iskra.github.io

My portfolio site: plain HTML, CSS and JavaScript with no build step, so GitHub Pages serves the files as they are.

## Editing content

Everything you read on the page is in `index.html`:

- **Journal:** each project has a card in `.entry-grid` and a full write-up in an `<article class="entry-page">` with a matching `id`. To add one, copy an existing card and article, give them a new `id`, and add an icon to `assets/icons/`. The arrows and keyboard navigation pick up new entries on their own.
- **Skills:** the `core-stack` and `toolbox` lists. The item counts are added by the script.
- **Records:** the Education and Work timelines.
- **Letters and footer:** contact links. Commented-out examples for email, LinkedIn and a résumé sit next to the GitHub link; fill them in and uncomment them, in both places.

## Files

```
index.html            all the content
css/style.css         all the styling; colors and fonts are variables at the top
js/main.js            ornaments, journal routing, page-turn arrows, toolbox counts
js/matchmaker.js      the live matchmaking simulation on the Matchmaking entry
js/dust.js            the drifting dust in the background
assets/emblem.svg     the dragon ouroboros in the hero and footer
assets/ornaments/     the crest, the frame corner and the page-turn arrow
assets/icons/         one icon per journal entry
assets/*.png          images used by journal entries
favicon.svg           browser tab icon
.nojekyll             tells GitHub Pages to skip Jekyll and serve the files as they are
```

## Without JavaScript

The page still works with scripts off. Every journal entry shows in full below the cards; what's missing is the one-entry-at-a-time view, the ornament frames, the toolbox counts, the simulation and the dust.

## AI Disclosure

I designed the site and wrote its content; much of the code and all the artwork were built with Claude (Anthropic). The projects shown are my own work; see their repos for the code.
