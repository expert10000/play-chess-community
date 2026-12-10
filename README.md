# Play Chess Community v0.2

Free educational chess website. No account, backend or tracking. A local Stockfish 19.0.1 lite single-thread WebAssembly worker provides analysis and play against the engine. chess.js 1.4.0 validates moves and parses PGN/FEN.

## Run locally
Requires Node.js 22. Run npm install, npm test, npm run dev. Run npm run build and npm run preview for a production preview.

## Publish
In Settings → Pages choose GitHub Actions. Run the Publish community site workflow manually. Expected URL: https://expert10000.github.io/play-chess-community/.

## Release checks
Validate UCI startup, score sign, bestmove legality, reset/undo while analysis runs, promotion, FEN and PGN, opening examples and mate puzzles on desktop and mobile. Verify complete matching Stockfish GPLv3 corresponding source, NNUE network and build instructions before distribution; retain notices and matching source access. Generate and commit package-lock.json after successful npm install and switch to npm ci. Keep Pages educational and noncommercial.

## Roadmap
Piece gallery, opening trees, annotated games, community discussions, shared PGN. No online multiplayer or account service yet.
