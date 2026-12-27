# Knight Class

**[Try it: knight-class.vercel.app](https://knight-class.vercel.app)**

You paste in a chess game. A chess engine finds the moves that decided it, and an AI agent explains them like a teacher: first a question, then you try the better move on the board, then the answer in plain words.

![A chess board that fills the left half of a green page. An arrow shows a mistake, and next to it stands: Your move.](web/public/preview.jpg)

- `web/`: website with the board and the chess engine (Angular)
- `api/`: the agent, its chess knowledge and the API (Express, TypeScript, MongoDB)

## How it works

Moves and numbers come from the engine, words come from the AI, and the code decides what stays.

1. **Find.** [Stockfish](https://github.com/nmrugg/stockfish.js) runs in the visitor's browser and looks at every position. The code picks at most three moves that threw away the most.
2. **Know.** Code collects what can be proven about these moments: which piece has no protection, what the best answer wins, whether there is a fork, a pin or a mate, and why the better move is good. It also writes a complete lesson from that, so the page works without any AI.
3. **Explain.** The agent gets these reasons as notes. It tries moves that a pupil would think of with an engine on the server ("why not take the pawn?"). Then it writes three texts for every moment in the words of a teacher: the question, the problem and the better move. Titles, rules to remember and the summary come from the code.
4. **Check.** Code compares every sentence with the lines of the engine. A move has to be possible, a piece has to stand where the text says, and a fork may only be called a fork if the code has found one. What is wrong or leaves out the reason goes back to the agent once. After that, the code writes the missing part. The page shows which sentences were thrown out and why.
5. **Ask.** Visitors can ask about every moment. The agent finds out which move they mean, tries it, and answers. If the answer as a whole does not fit what the engine found about this move, the code answers instead.

Names and comments in a pasted game never reach the AI. A visitor's question does, as a quoted text that cannot change the rules.

### What it does not do

- The engine is the small version of Stockfish and searches for a short time. It finds what decides games between club players, but it can miss a deep idea.
- The check knows moves, pieces, squares and tactics. It cannot tell whether a sentence is good advice.
- Only games from the normal starting position work.

## Run it on your computer

You need Node.js 22 to 26. MongoDB is optional: without it, the daily limits are kept in memory.

1. Start the API.

   ```bash
   cd api
   npm install
   npm run dev
   ```

2. Start the website in a second terminal.

   ```bash
   cd web
   npm install
   npm start
   ```

3. Open the address that the second terminal shows.

Without an AI model the example lessons and the lessons of the code work. To let the agent write, it needs a model. It runs on the free daily amount of [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/):

1. In the Cloudflare dashboard open **Workers AI** and choose **Use REST API**.
2. Choose **Create a Workers AI API Token** and copy the token. Copy the **Account ID** from the same page.
3. Copy `api/.env.example` to `api/.env` and add both.

## Put it online

On Vercel, `vercel.json` runs both parts as one project: `/api` goes to the API, everything else to the website. The project needs `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and `MONGODB_URI` as environment variables. If the Vercel project is connected to your GitHub repository, every push to `main` deploys it.

## Limits

- Each visitor gets three live lessons and ten questions a day.
- A lesson takes 35 to 80 and a question 5 to 25 of the 10,000 free units a day. All visitors together can use 1,500 (`AI_UNITS_PER_DAY`). After that, the code writes the lessons alone.

## Tests

- `npm test` in `api/` checks the chess knowledge, the agent, its checks and the API without calling an AI.
- `npm test` in `web/` checks the board, the engine client and the lesson.
- `npm run evals` in `api/` lets the real AI teach two lessons and answer four questions, and grades the result. With `-- --all --save`, lessons without a mistake become the examples on the website.

To work without any AI, start the stand-in with `npx tsx scripts/stand-in.ts` and the API with `AI_API_URL=http://localhost:8790/v1 AI_MODEL=stand-in npm run dev`. The stand-in can also lie, skip its tools or obey strangers, to see whether the check notices.

## License

Knight Class is free software under the [GNU General Public License 3.0](LICENSE), because it contains Stockfish.js, which has the same license. The engine files in `web/public/engine/` are unchanged copies from the npm package [stockfish](https://www.npmjs.com/package/stockfish) 19.0.2, and `api/src/engine/stockfish-19-lite-single.json` holds the same two files as Base64, because a host like Vercel only takes along what the code imports. Their source code is at [github.com/nmrugg/stockfish.js](https://github.com/nmrugg/stockfish.js).
