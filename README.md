# The Last Christmas Star — 3D ASCII Christmas

An interactive 3D ASCII Christmas tree and audio-synchronized storytelling experience built for desktop and mobile browsers. Every tree needle, ornament, gift box, star, and snowflake is rendered in real time as monospace ASCII characters in WebGL.

**Live Demo:** https://akshxdhh.github.io/ascii-christmas/

## Tech Stack

- **3D & Shaders:** Three.js, Instanced WebGL Geometry, Custom GLSL Shaders, Selective HDR Bloom (`UnrealBloomPass`)
- **Audio:** Web Audio API (layered soundtrack, atmospheric SFX, synced voiceover narration)
- **Frontend & Tooling:** Vanilla JavaScript (ES Modules), HTML5 Canvas ASCII Atlas, CSS3, Vite
- **Deployment:** GitHub Actions & GitHub Pages

## How to Use

1. **Start the Story:** Click **ENTER EXPERIENCE** (or **Skip** anytime during the narration).
2. **Explore in 3D:** Drag or swipe to orbit, pinch or scroll to zoom, and move across or tap the sky to stir the snow.
3. **Open a Gift:** Tap any gift box beneath the tree to reveal a Christmas wish card.
4. **Share a Greeting:** Use **↗ Share** in the bottom control bar to create a private greeting link for someone special (names and notes stay encoded inside a short opaque token), plus **♫ / ≡** for audio controls, **↻** to toggle rotation, **⌖** to re-center, and **✦** to replay.

Run locally:

```bash
npm install
npm run dev
```

## Credits

- **Creator & Developer:** [akshxdhh](https://github.com/akshxdhh)
- **Typography:** Cinzel Decorative, Cinzel, Playfair Display, JetBrains Mono (Google Fonts)
- **License:** [MIT](./LICENSE)
