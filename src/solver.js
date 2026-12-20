import { Chess } from "chess.js";

const mateScore = 10_000;
const maximumNodes = 1_500_000;
const timeLimit = 8_000;
const maximumDepth = 32;

// Ищет кратчайший форсированный мат, соблюдая границы выбранной зоны.
export function solveMate(fen, zone) {
    return searchPosition(fen, zone);
}

export function findDefense(fen, zone, history) {
    return searchPosition(fen, zone, history);
}

function searchPosition(fen, zone, history) {
    const isDefense = history !== undefined;
    const chess = new Chess(fen);
    for (const move of history ?? []) chess.move(move);

    const deadline = performance.now() + (isDefense ? 300 : timeLimit);
    let nodes = 0;
    let bestMove = null;
    const drawScore = isDefense ? -1 : 0;

    const orderedMoves = moves => moves.map(move => {
        chess.move({ from: move.from, to: move.to, promotion: move.promotion });
        const priority = (chess.inCheck() ? 100 : 0) + (move.captured ? 10 : 0);
        chess.undo();
        return { move, priority };
    }).sort((left, right) => right.priority - left.priority).map(item => item.move);

    const search = (depth, ply, alpha, beta) => {
        nodes += 1;
        if (nodes >= maximumNodes || performance.now() >= deadline) {
            throw new Error("search-limit");
        }

        const moves = chess.moves({ verbose: true }).filter(move => zone.includes(move.to));
        if (!moves.length) {
            if (!chess.inCheck()) return { score: drawScore, line: [] };
            return {
                score: chess.turn() === "w" ? -mateScore + ply : mateScore - ply,
                line: [],
            };
        }

        if (chess.isInsufficientMaterial() || chess.isThreefoldRepetition() || chess.isDrawByFiftyMoves()) {
            return { score: drawScore, line: [] };
        }
        if (!depth) return { score: 0, line: [] };

        const maximizing = chess.turn() === "w";
        let bestScore = maximizing ? -Infinity : Infinity;
        let bestLine = [];

        for (const move of orderedMoves(moves)) {
            chess.move({ from: move.from, to: move.to, promotion: move.promotion });
            let child;
            try {
                child = search(depth - 1, ply + 1, alpha, beta);
            } finally {
                chess.undo();
            }

            const improves = maximizing ? child.score > bestScore : child.score < bestScore;
            if (improves) {
                bestScore = child.score;
                bestLine = [{ from: move.from, to: move.to, promotion: move.promotion }, ...child.line];
            }

            if (maximizing) {
                alpha = Math.max(alpha, bestScore);
            } else {
                beta = Math.min(beta, bestScore);
            }
            if (alpha >= beta) break;
        }

        return { score: bestScore, line: bestLine };
    };

    for (let depth = 1; depth <= maximumDepth; depth += 1) {
        try {
            const result = search(depth, 0, -Infinity, Infinity);
            if (isDefense) {
                bestMove = result.line[0] ?? null;
                // A forced mate at this depth resolves the fastest win against the strongest defense.
                if (Math.abs(result.score) >= mateScore - depth || !bestMove) break;
                continue;
            }
            if (result.score > 0) return { status: "found", moves: result.line, nodes, depth };
        } catch (error) {
            if (error.message !== "search-limit") throw error;
            if (isDefense) break;
            return { status: "limit", nodes, depth: depth - 1 };
        }
    }

    return isDefense ? { move: bestMove } : { status: "not-found", nodes, depth: maximumDepth };
}
