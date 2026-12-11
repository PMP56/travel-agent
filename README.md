# Travel Agent

Travel Agent turns a plain-language trip request into an editable, day-by-day itinerary with a map and links to its sources. Prashanna Paudel and Sanjog Gaihre built it to learn how to design and orchestrate AI agents.

[Try Travel Agent](https://travel-agent-frontend-aisd.pages.dev/)

![Travel Agent home page](travel-agent.png)

## How it works

1. **Intake** turns your request into a structured trip brief and resolves the destination.
2. **Destination, Climate, Places, and Food** run in parallel. They use Wikivoyage, Wikipedia, and historical ERA5 weather data via Open-Meteo. Places selects from retrieved candidates with coordinates and makes at most 32 Wikipedia requests per lookup.
3. **Composer** groups nearby stops into days. **Critic** checks for issues such as duplicate stops, empty days, and long distances. A blocking issue can trigger one rewrite and a second review.

The React app shows live progress from a Cloudflare Worker. Editing the brief reruns planning from the updated fields. Reordering, moving, or removing a stop happens in the browser.

## Run locally

Install Git, Node.js 24, and npm. You only need a Cloudflare account if you want to generate new itineraries.

### 1. Configure and start the frontend

```bash
git clone https://github.com/PMP56/travel-agent.git
cd travel-agent/frontend
npm ci
cp .env.example .env
npm run dev -- --host localhost --port 5173 --strictPort
```

The copy command creates `frontend/.env` with this setting.

```dotenv
VITE_API_ENDPOINT=http://localhost:8787
```

Set `VITE_API_ENDPOINT` to the Worker’s base URL, without a trailing slash or an API path. Restart Vite after changing the file. This URL is visible in the browser, so keep credentials out of all `VITE_` variables.

Open [http://localhost:5173](http://localhost:5173) and choose **see a finished plan** to explore and edit the bundled Kyoto itinerary. The sample works without the Worker or an AI account.

### 2. Start the Worker for live generation

In a second terminal, start from the root of the cloned `travel-agent` repository.

```bash
cd worker
npm ci
npx wrangler login
npx wrangler whoami
npm run dev -- --port 8787
```

Wrangler uses your Cloudflare login and the `AI` binding already defined in `worker/wrangler.toml`. The model runs on Cloudflare Workers AI even during local development, so live generation uses your Cloudflare account’s quota. The Worker needs no `worker/.env`, `worker/.dev.vars`, or OpenAI API key.

With both servers running, check the Worker from another terminal.

```bash
curl -fsS http://localhost:8787/
```

The response should say `AI Travel Agent Worker is running!`. Then submit a request in the frontend, such as “Three relaxed days in Kyoto in April with temples and street food.” The Worker health check confirms the server is up. Generating a plan also checks Cloudflare authentication and access to Workers AI. If intake says you’re not logged in, run `npx wrangler login` again from `worker/` and restart the Worker.

### Build and preview the frontend

`npm run build` uses `frontend/.env.production`, which points to this project's deployed Worker. To preview a production build against your own Worker, create the ignored file `frontend/.env.production.local` with the appropriate URL. For a locally running Worker, use this value.

```dotenv
VITE_API_ENDPOINT=http://localhost:8787
```

Run these commands from `frontend/` and open [http://localhost:4173](http://localhost:4173).

```bash
npm run build
npm run preview -- --host localhost --port 4173 --strictPort
```

If you host the frontend on a different domain or port, add that frontend origin to the [Worker's CORS allowlist](worker/src/utils/helpers.ts).

## API and checks

| Endpoint | Input and response |
| --- | --- |
| `POST /api/v2/brief` | Accepts a `message` and returns the plan as JSON. |
| `POST /api/v2/stream` | Accepts a `message` or an edited `brief` with an optional `place`. Streams progress and the final result as Server-Sent Events. |

After installing both packages, run the checks from the repository root.

```bash
(cd worker && npm run typecheck && npm test)
(cd frontend && npm run lint && npm test && npm run build)
```

To rescore the saved parser responses without calling Workers AI, run these commands from the repository root with Python 3.

```bash
python3 docs/eval/score_parser.py docs/eval/results_nov20_1-10.json
python3 docs/eval/score_parser.py docs/eval/results_nov21_11-20.json
```
