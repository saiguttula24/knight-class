# Knight Class

**[Try it: knight-class.vercel.app](https://knight-class.vercel.app)**

Lost a chess game? Win it back. You type your name from Lichess or Chess.com, and every game you lost lately lies on a shelf as a fallen king. You play on from the move that threw the win away, against an opponent about as strong as the real one. When the opponent gives up, your king stands up again.

No account and nothing to install. Without an account at a chess site there is a king of the day, or a game right here.

![Four squares of a chess board. On the left the white king lies on the ground next to the black one: Lost a game? On the right it stands, and the black king lies: Win it back.](web/public/preview.jpg)

- `web/`: website with the board, the shelf and the chess engine (Angular)
- `api/`: the AI coach, the chess knowledge and the API (Express, TypeScript, MongoDB)

## How it works

1. **Find.** The visitor's browser loads the last lost games. [Stockfish](https://github.com/nmrugg/stockfish.js) runs in the browser too, goes through a game from the end, and stops at the last moment when the player was winning. The first king is ready after about two seconds, the others are prepared in the background.
2. **Play.** From there the player goes on. The opponent looks only a few moves ahead and makes mistakes, more of them on the lower levels, because even the easiest rating of Stockfish is too strong for beginners. A move that gives the win away is stopped at once: the board shows the answer, one sentence says what is lost, and the next try is free.
3. **Explain.** After the win, an AI agent explains what went wrong in the game. It gets the facts from code, tries moves with an engine on the server, and writes.
4. **Check.** Code compares every sentence with the lines of the engine. A move has to be possible, a piece has to stand where the text says, and a fork may only be called a fork if the code has found one. What is wrong goes back to the agent once, then the code writes a sentence of its own. The page shows what was thrown out.
5. **Remember.** After 1, 3, 7 and 21 days a king that stands begins to wobble and wants to see the move that saved it. After four times it stands firm.

People should come back because it helps them. There are no streaks to lose, no countdowns and no messages that ask them to return.

Everything about a player stays in the browser: the name, the games and the kings. Only the moves of a game go to the server when the coach explains it. Names and comments from a pasted game never reach the AI. A visitor's question does, as a quoted text that cannot change the rules.

### What it does not do

- The engine is the small version of Stockfish and searches for a short time. It finds what decides games between club players, but it can miss a deep idea.
- The check knows moves, pieces, squares and tactics. It cannot tell whether a sentence is good advice.
- How strong the opponent plays is measured against Stockfish and other levels, not against people.
- New games from Chess.com can take up to twelve hours to arrive. Pasting a game always works.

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

Without an AI model everything works, and the code writes the explanations. To let the agent write, it needs a model. It runs on the free daily amount of [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/):

1. In the Cloudflare dashboard open **Workers AI** and choose **Use REST API**.
2. Choose **Create a Workers AI API Token** and copy the token. Copy the **Account ID** from the same page.
3. Copy `api/.env.example` to `api/.env` and add both.

## Put it online

On Vercel, `vercel.json` runs both parts as one project: `/api` goes to the API, everything else to the website. The project needs `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and `MONGODB_URI` as environment variables. If the Vercel project is connected to your GitHub repository, every push to `main` deploys it.

## Limits

- Each visitor can win back as many games as they like, because the engine runs in the browser.
- The AI coach explains six games and answers ten questions for each visitor a day. All visitors together can use 1,500 of the 10,000 free units (`AI_UNITS_PER_DAY`). After that, the code writes the explanations alone.

## Tests

- `npm test` in `api/` checks the chess knowledge, the agent, its checks and the API without calling an AI.
- `npm test` in `web/` checks the board, loading games, the turning point, the rescue, the shelf and the pages.
- `npm run evals` in `api/` lets the real AI teach two lessons and answer four questions, and grades the result. With `-- --all --save`, lessons without a mistake become the examples on the website.
- `npx tsx scripts/kings/make.ts` in `api/` makes the kings of the day again: weak engines play hundreds of games against each other, and the best thrown-away wins are kept. That takes about two hours.

To work without any AI, start the stand-in with `npx tsx scripts/stand-in.ts` and the API with `AI_API_URL=http://localhost:8790/v1 AI_MODEL=stand-in npm run dev`. The stand-in can also lie, skip its tools or obey strangers, to see whether the check notices.

## License

Knight Class is not affiliated with [Chess.com](https://www.chess.com) or [Lichess](https://lichess.org). The visitor's browser loads public games from both, and nobody else gets the name.

Knight Class is free software under the [GNU General Public License 3.0](LICENSE), because it contains Stockfish.js, which has the same license. The engine files in `web/public/engine/` are unchanged copies from the npm package [stockfish](https://www.npmjs.com/package/stockfish) 19.0.2, and `api/src/engine/stockfish-19-lite-single.json` holds the same two files as Base64, because a host like Vercel only takes along what the code imports. Their source code is at [github.com/nmrugg/stockfish.js](https://github.com/nmrugg/stockfish.js).
