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

## Training Lab — Move Advisor (first increment)
Open Training Lab from the homepage, select a piece and a legal destination. The board is not changed until Play proposed move. Two local Stockfish searches compare the best move and candidate at the same depth, from the moving side's perspective. Green: <=40 evaluation units lost; amber: 41–100; red: >100; mate scores handled separately. Scores are normalized engine values, not literal material counts. The sampled continuation reports an immediate opponent capture and net material changes, not a guarantee of future play. Try another move, Stop, changing mode, reset, undo and import cancel pending searches. No server or API.

### Acceptance before merge/deploy
- npm test and npm run build pass; check the deployed engine loads with the Pages subpath.
- White and Black candidate scores have the correct orientation; bound-only results are not classified.
- A hanging queen is warned about; a sound sacrifice need not be red; missed mate and allowed mate are separate cases.
- Proposal does not alter FEN/PGN/history until confirmed; cancellation and reset cannot commit stale analysis.
- Check promotion, checkmate, mobile viewport, and keyboard navigation manually.
- Verify corresponding Stockfish source and license distribution before release.

### Training Lab stages 2–5
- Move Quality Map: select one piece, then evaluate all legal moves at depth 8–10 (bounded by the selected depth). Searches are sequential and cancellable. A promotion square shows its best known variant; select the promotion explicitly for individual review. Gray means evaluation unavailable. The map is a shallow estimate, not a proof.
- Threat Explorer: geometric attacks and defenders on both sides. ! means attacked without geometric defense, × attacked with defense, ○ undefended but not currently attacked. Pinned pieces can still appear as geometric attackers; these overlays are not legal capture or exchange proofs.
- What If?: navigate up to eight plies of the candidate PV on the main board. The FEN input, PGN export and actual history remain those of the original game. Return to game to confirm or reject.
- Tactical Explorer: geometric non-pawn double attacks, absolute and relative pin candidates, skewer candidates, and newly opened attacks by stationary sliders in the sampled PV. Not exhaustive tactical or material verification. 
- Three example positions open directly in training mode. All five modules share the existing chessboard at #training/#play.
- No change to Android, no new dependencies and no server.

### Additional acceptance
Check rapid piece changes, map cancellation, reset and import during a search, underpromotion, early mate score, preview back/next/return, FEN/PGN preservation, overlay labels in both orientations, and responsive touch targets. Run on desktop and mobile with the real WASM engine. Verify GPL corresponding source before public release.

## Coached games (v0.3)
- Training Lab / Play White vs Stockfish: propose, review and confirm a White move; Stockfish automatically replies as Black.
- Training Lab / Play Black vs Stockfish: board flips, Stockfish opens as White and responds after each confirmed Black move.
- Training Lab / Move Advisor (both sides): retain manual analysis. The two uncoached engine modes remain available.
- Move Advisor searches at full strength; the opponent uses the selected game skill. The coach panel is first, with optional automatic destination evaluation and collapsible advanced settings.
- Undo restores the previous human decision position (one or two plies); Black's initial engine opening is retained. Pause Stockfish and Continue controls allow interruption and retry. Preview never commits moves. Switching modes retains the current position; use New game to restart.
- Acceptance: play both colors using a real browser, cancel a pending reply, undo during and after reply, check terminal game behavior, compare opponent skill vs coach strength, verify automatic map cancellation and mobile layout. Automated tests cover the pure turn/undo/legality functions; real browser qualification remains separate.

## Quick Coach (v0.4)
Quick play is the default in the three Training Lab modes: select a piece, select its destination, and the legal move is committed immediately. The coach compares the chosen move with the best move using the pre-move FEN. The opponent automatically replies after review (or after a recoverable review failure). The last move review stays visible during and after the reply. The board temporarily locks during review; undo/reset/mode change cancels stale work. Review before playing remains available, including the continuation preview. Show best move highlights the suggested source and destination on request, and the optional auto-map still colors legal destinations. Promotion requires a piece choice. Verify both colors, review error/cancellation, hint, undo, game termination and mobile layout in an actual browser before treating this as fully qualified.

## Progressive Hint and Advisor (v0.5)
The default game is coached White versus Stockfish. The toolbar beneath the board offers two independent actions. Hint first reveals only the recommended piece (blue outline), Show move reveals the destination, Make move explicitly commits the legal suggestion and automatically reviews it before the computer reply. The board remains unchanged during both reveal steps; Clear hint or selection of another piece discards it. Advisor toggles between quick play (two clicks and retrospective review) and pre-move evaluation (select source and destination, inspect green/amber/red feedback, then Make move or Play anyway). Bad legal moves are not forbidden; illegal moves cannot be played. Move Quality Map remains optional. Test the three-click sequence, board flip, reset/undo, stale hints, opponent turns, promotion and red override in a real browser. Unit tests cover the pure stage/legality/label functions.

## Studio visual polish (v0.6)
A compact responsive game workspace with active player strips, unified piece silhouettes, last move/check highlighting, progressive Hint steps and directional arrow, expandable training tools and import/export, and stronger Advisor feedback. Board squares remain stable DOM elements across engine messages. Actual forward moves use a 180 ms transition where the preceding FEN matches; previews, flips, reset/undo and reduced-motion mode do not animate as forward moves. No change to chess rules, Stockfish worker path or Hint/Advisor evaluation. The Chromium smoke test checks square identity, three hint stages, arrow visibility and board orientation, real opponent reply, and 390px mobile overflow. Screenshots are retained as studio-visual-evidence in GitHub Actions. Manual visual review on a physical phone remains required.

### Staunton chessmen
The Studio now uses original Staunton-inspired vector artwork in pieces.js: six distinct silhouettes, each rendered in ivory or ebony, with no external image/font dependency. SVG art stays inside the stable square elements and moves with the existing 180 ms transition. This is a new web-specific design, not a copy of the native Android assets. Browser checks verify all 32 starting pieces and all twelve piece codes. The CI runner is pinned to Ubuntu 24.04 to avoid the unsupported ubuntu26.04 Playwright environment.

### Pages asset recovery
If a browser displays raw HTML without the board, open the canonical URL with the trailing slash and refresh, or use the inline Reload latest version notice. The notice works without the app JavaScript or stylesheet. Pages builds retain recent hashed JS/CSS bundles from prior releases (up to 20 files plus the current bundles) through the Actions cache; initial migration attempts to recover the currently deployed assets. This reduces cached HTML pointing to deleted files. The Chromium smoke test checks computed board styling, then blocks the JS bundle, verifies the notice and tests recovery after unblocking. This is defensive hardening; the exact cause of the reported live screenshot has not been independently confirmed.

## Advise / confirm (v0.7)
Click Advise below the board to switch from Quick play to pre-move advice. Select a piece and destination. The board displays a provisional position; the live FEN, PGN, move history, and side to move remain unchanged. The engine assesses the original position and the proposed move, then displays green/amber/red feedback and enables Confirm move (Confirm · play anyway for a red result). Cancel proposal or Undo discards the provisional move. Only confirmation commits the move and starts the opponent's response. Advise stays enabled across turns; toggle it off for two-click play with retrospective analysis. Progressive Hint remains separate. Unit tests cover isolation, stale confirmation, captures, promotion and castling; Chromium exercises a confirmed opening move and rejection of a queen-losing move using real Stockfish.

### Advisor — compare top moves (P04b)
After assessing a proposal, use **Compare top 3 moves** to request a separate, cancellable Stockfish MultiPV search (up to three legal moves, depth capped at 12). The list shows SAN, moving-side score, loss relative to rank 1 in that search, and sampled reply. It can differ from the single-PV assessment above. Select a row to replace and reassess the proposal; only Confirm move commits it. Cancellation or position changes discard results. Incomplete or bounded search results are not presented as comparable lines.

### Advisor — compact decision layout (P04c)
The board-side Advisor is the only proposal/confirmation surface. Confirm/Cancel appear immediately after the evaluation and any capture warning, followed by alternative selection, preview, comparison and a collapsed **Why this move?** evidence section. The sidebar contains mode, collapsed last-played-move review, coach preferences, training tools and game history. The active Hint or Advise progress strip is shown, not both. The continuation preview remains read-only.
