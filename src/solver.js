import { Chess } from "chess.js";

const mateScore = 10_000;
const maximumNodes = 1_500_000;
const timeLimit = 8_000;
const maximumDepth = 32;

// Ищет кратчайший путь к мату, соблюдая границы выбранной зоны.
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
    const positions = new Map();
    const moveCache = new Map();

    const orderedMoves = moves => moves.map(move => {
        chess.move({ from: move.from, to: move.to, promotion: move.promotion });
        const priority = (chess.inCheck() ? 100 : 0) + (move.captured ? 10 : 0)
            + (move.promotion === "q" ? 20 : 0);
        chess.undo();
        return { move, priority };
    }).sort((left, right) => right.priority - left.priority).map(item => item.move);

    const search = (depth, ply, alpha, beta) => {
        nodes += 1;
        if (nodes >= maximumNodes || performance.now() >= deadline) {
            throw new Error("search-limit");
        }

        const placement = fen.includes("P") ? chess.fen().split(" ", 2).join(" ") : null;
        if (placement && chess.isThreefoldRepetition()) return { score: drawScore, line: [] };
        const key = placement && `${depth}:${placement}`;
        const cached = key && positions.get(key);
        if (cached && (cached.exact || cached.score >= beta && cached.lower || cached.score <= alpha && cached.upper)) {
            return cached;
        }
        let moves = moveCache.get(placement);
        if (!moves) {
            moves = orderedMoves(chess.moves({ verbose: true }).filter(move => zone.includes(move.to)));
            if (placement) moveCache.set(placement, moves);
        }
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

        const lowerBound = alpha;
        const upperBound = beta;
        const maximizing = chess.turn() === "w";
        let bestScore = maximizing ? -Infinity : Infinity;
        let bestLine = [];

        for (const move of moves) {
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

        const result = { score: bestScore, line: bestLine };
        if (key) {
            positions.set(key, {
                ...result,
                exact: bestScore > lowerBound && bestScore < upperBound,
                lower: bestScore >= upperBound,
                upper: bestScore <= lowerBound,
            });
        }
        return result;
    };

    for (let depth = 1; depth <= maximumDepth; depth += 1) {
        try {
            const result = search(depth, 0, -Infinity, Infinity);
            if (isDefense) {
                bestMove = result.line[0] ?? null;
                // A forced win at this depth resolves the fastest win against the strongest defense.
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
