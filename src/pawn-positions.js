const adjacent = (a, b) => Math.abs(a % 4 - b % 4) <= 1 && Math.abs(Math.floor(a / 4) - Math.floor(b / 4)) <= 1;
const squares = Array.from({ length: 16 }, (_, index) => index);
const neighbors = squares.map(square => squares.filter(target => target !== square && adjacent(square, target)));
const key = (white, pawn, black) => (white * 16 + pawn) * 16 + black;

function buildPositions() {
    const positions = new Map();
    for (const white of squares) {
        for (const black of squares) {
            if (adjacent(white, black)) continue;
            for (const pawn of squares.slice(0, 12)) {
                if (pawn === white || pawn === black) continue;
                const attacks = target => adjacent(pawn, target)
                    && (target === pawn + 3 || target === pawn + 5);
                const whiteMoves = neighbors[white]
                    .filter(target => target !== pawn && !adjacent(target, black))
                    .map(target => key(target, pawn, black));
                const advance = pawn + 4;
                const canAdvance = advance !== white && advance !== black;
                if (canAdvance && advance < 12) whiteMoves.push(key(white, advance, black));
                const blackMoves = neighbors[black]
                    .filter(target => !adjacent(target, white) && !attacks(target))
                    .map(target => key(white, pawn, target));
                positions.set(key(white, pawn, black), {
                    white, pawn, black, whiteMoves, blackMoves,
                    check: attacks(black),
                    whiteWin: canAdvance && advance >= 12,
                    blackWin: !blackMoves.length && attacks(black),
                });
            }
        }
    }

    // A capture leads to a draw. Unresolved cycles also remain draws.
    let changed = true;
    while (changed) {
        changed = false;
        for (const position of positions.values()) {
            if (!position.whiteWin && position.whiteMoves.some(move => positions.get(move).blackWin)) {
                position.whiteWin = true;
                changed = true;
            }
            if (!position.blackWin && position.blackMoves.length
                && position.blackMoves.every(move => positions.get(move)?.whiteWin)) {
                position.blackWin = true;
                changed = true;
            }
        }
    }
    return [...positions.values()].filter(position => position.whiteWin && !position.check && position.blackMoves.length);
}

const positions = buildPositions();

export function randomPawnPosition() {
    return positions[Math.floor(Math.random() * positions.length)];
}
