# The Last Christmas Star · Cinematic 3D ASCII Christmas Tree

A real-time WebGL / Three.js 3D ASCII Christmas storytelling experience featuring a 5-scene audio-synchronized film opening, custom GLSL shaders, selective HDR bloom, interactive snow physics, a 3-bus Web Audio soundtrack, and personalized shareable gift hunts.

## Highlights

- **100% Pure 3D ASCII Sculpture:** Layered evergreen foliage (`#`, `%`, `&`, `X`, `V`, `*`, `+`), bark trunk (`|`, `H`, `:`), 3D spherical ornaments (`@`, `O`, `0`, `o`, `*`), 3D golden starburst, wrapped gift boxes with bows, snowfall, stars, and ground snow contours rendered via instanced monospace glyphs.
- **5-Scene Audio-Synchronized Film Intro (*The Last Christmas Star*):**
  1. *The Silence* — Midnight snowfall, winter wind, distant cathedral bells, and sparse piano.
  2. *The Star* — Golden star awakens in the winter sky.
  3. *The Awakening* — Golden stardust cascades downward.
  4. *The Creation* — Existing 3D ASCII tree assembles from swirling particles while fairy lights flicker on.
  5. *The Reveal* — Brief silence, blazing star illumination, orchestral crescendo, and `MERRY CHRISTMAS` reveal in royal `Cinzel Decorative` typography.
- **3-Bus Web Audio Engine:** Independent `Master`, `Voice`, `SFX / Bells`, and `Orchestra` sliders with automatic narration ducking and mute control.
- **Interactive Snow & Gift Hunt:** Pointer hover creates a 3D snow breeze; clicking/tapping triggers radial snow gusts. Visitors arriving via a personalized share link (`?to=Name&msg=...`) can tap the 3D gift boxes under the tree to discover their hidden gift card and random Christmas wish.

## Personalized Share Links

Share a personalized experience using query parameters (or via the **Share (`↗`)** button in the bottom control pill):

```text
https://akshxdhh.github.io/ascii-christmas/?to=Sarah&msg=Warmest+wishes+this+Christmas!
```

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## License

Released under the [MIT License](./LICENSE) — © 2026 [akshxdhh](https://github.com/akshxdhh).
