# Story2Video: AI Video Maker

One-page app. Story idea -> local AI writes the script -> Bangla voice (Cartesia or Vosu) -> code-drawn video -> download.

![Interface](docs/screenshots/interface.png)

## Gallery
![Vertical looks](docs/screenshots/gallery-vertical.png)

| Landscape 16:9 | Square 1:1 |
|---|---|
| ![](docs/screenshots/frame-05-ocean-landscape.png) | ![](docs/screenshots/frame-06-bangladesh-matrix.png) |

Screenshots use a mock local AI and mock voice server, so the model name and audio are placeholders.

## Run
Double-click `start.bat` (needs Python 3). It opens http://localhost:8765.
You can also open `index.html` in Chrome, but then blocked local AI or API calls cannot use the proxy.

## Flow
1. Type a story idea, press Generate script. It scans Ollama, LM Studio, llama.cpp, KoboldCpp, Jan, GPT4All and text-generation-webui.
   No AI running? Paste your own script and press "Use my text as script".
2. Edit scenes (text, emoji, background, duration, optional image per scene).
3. Voice: paste your Cartesia key, press Load voices, pick a Bangla voice, press Generate voice.
   Vosu: set its endpoint URL in the panel (see note in the app).
4. Pick format, theme, background, captions, transitions, music.
5. Render and download. Export records the preview in real time, so a 60 s video takes about 60 s.

## Notes
- Keys stay in your browser storage (untick "Remember keys" to avoid saving them).
- Cartesia is called as POST https://api.cartesia.ai/tts/bytes (wav, 44.1 kHz). Model default sonic-3.5, language bn.
- Add more themes in `js/engine.js` (PALETTES) and more backgrounds in the BG object.
- Files: `js/engine.js` video engine, `js/ai.js` local AI, `js/tts.js` voice, `js/app.js` UI, `server.py` tiny local server.
