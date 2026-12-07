# Zillion

A daily trivia game where the rarer your answer, the deeper you sink. Each day has 7 prompts. You get 25 seconds per prompt to name something that fits, and obscure answers score more than obvious ones.

Personal project, built with React, Vite and TypeScript.

## Running it

Needs Node 22.12 or newer.

```
npm ci
npm run dev
```

Then open the address it prints. The dev server checks answers using the files in `question-bank-data/`.

To play the built version locally:

```
npm run build
node run-local.mjs
```

That serves the game at http://127.0.0.1:4173.

## Tests

```
npm test
```

## Question bank

There are 1,008 prompts across 144 daily dives, with about 3 million answers in total. Each answer has a points value (10, 15, 30, 60, 85 or 100) depending on how rare it is.

- `src/data/archive.json` has the prompts, dates and answer counts, but no answers
- `question-bank-data/` has the answers, gzipped and split into four files
- `server/question-bank/shards.json` says where each prompt's answers are in those files

Daily plays the dive for that date. Once the dates run out it cycles through all 144 dives in a fixed shuffled order. Practice picks 7 random prompts.

To rebuild the bank from a new scrape:

```
python3 scripts/build-archive-bank.py path/to/zillion_all.csv
```

## Building for different hosts

`npm run build` builds the app plus a server bundle in `dist/server/`, which checks answers so the browser never sees the full answer lists. It's written for Cloudflare Workers with an R2 bucket. After deploying, upload the answer files with:

```
node scripts/upload-question-bank.mjs https://your-site
```

`npm run build:vercel` puts together a `vercel-site/` folder that runs the same server as a Vercel function. Deploy it with `npx vercel --prod` from inside that folder.

`npm run build:artifact` builds a static version in `dist-static/` that checks answers in the browser instead, for hosts with no server.
