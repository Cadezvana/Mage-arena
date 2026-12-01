# Mage-arena

A first-person 3D spell-casting game. Chant spells by typing, then fire them at training targets.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # spell logic tests
npm run build    # production build in dist/
```

## Controls

| Input | Action |
| --- | --- |
| Click | Start / look around (mouse) |
| W A S D | Move |
| Shift | Open the chant box |
| Enter | New line in your chant |
| Ctrl+Enter | Cast the chant now (no spell name needed) |
| Esc | Cancel chanting |
| Left click | Fire the held spell |

Typing `cast fireball`, `cast water`, `cast air` or `cast earth` auto-casts as soon as the name is finished.
The spell is then held in a magic circle in front of you until you left click.

## Spells

Four basic elements: **Fireball** (fire), **Water**, **Air**, **Earth**.

Chant power is calculated as `length × keywords × extra words × rhyme`:

- **Length:** longer chants are stronger, very short ones are weak.
- **Keywords:** words related to the element (e.g. *flame*, *blaze*, *ember* for fire) make the spell much stronger. Each unique match adds a large bonus.
- **Extra words:** any other words add only a slight bonus.
- **Rhyme:** when the last words of lines rhyme (e.g. *flame* / *name*), the spell gets a large bonus per rhyming pair.

Keyword lists and tuning values live in `src/spells.js`.
