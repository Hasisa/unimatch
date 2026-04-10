# UniMatch MVP

Single-page startup landing site plus a lightweight Node backend for live AI application evaluation.

## Local run

1. Create a `.env` file.
2. Add:

```env
OPENROUTER_API_KEY=your_new_key
OPENROUTER_MODEL=openai/gpt-oss-120b:free
PORT=3000
HOST=127.0.0.1
```

3. Start the app:

```bash
npm start
```

4. Open `http://127.0.0.1:3000`

## Deploy to Render

1. Push this project to GitHub.
2. In Render, create a new Blueprint deployment from the repo.
3. Render will read [render.yaml](/Users/hesenismayilov/Desktop/unt/render.yaml).
4. In the Render dashboard, set `OPENROUTER_API_KEY` to a valid key.
5. Deploy and share the generated public URL.

## Notes

- Do not commit `.env`.
- If the result card says `Demo mode`, the live API key is missing or invalid.
- In production hosting, `HOST` should be `0.0.0.0`.
