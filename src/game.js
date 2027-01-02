import { Chess } from "chess.js";
import { randomPawnPosition } from "./pawn-positions.js";

const files = "abcdefgh";
const zoneOrigins = [
    { firstFile: 0, firstRank: 1, location: "нижний левый угол" },
    { firstFile: 0, firstRank: 5, location: "верхний левый угол" },
    { firstFile: 4, firstRank: 1, location: "нижний правый угол" },
    { firstFile: 4, firstRank: 5, location: "верхний правый угол" },
    { firstFile: 2, firstRank: 3, location: "центр" },
];

// В тренировке легальными считаются только ходы, которые заканчиваются внутри выделенной зоны.
function movesInZone(chess, zone) {
    return chess.moves({ verbose: true }).filter(move => zone.includes(move.to));
}

function createFen(whiteKing, whitePieces, blackKing, turn, pieceType) {
    const ranks = Array.from({ length: 8 }, () => Array(8).fill("1"));
    const pieces = [
        [whiteKing, "K"],
        ...whitePieces.map(square => [square, pieceType.toUpperCase()]),
        [blackKing, "k"],
    ];

    for (const [[file, rank], piece] of pieces) {
        ranks[8 - Number(rank)][files.indexOf(file)] = piece;
    }

    const placement = ranks.map(rank => rank.join("").replace(/1+/g, empty => empty.length)).join("/");
    return `${placement} ${turn} - - 0 1`;
}

function getPositionView(chess, zone, notation = "") {
    const turn = chess.turn();
    const checkedKing = chess.inCheck() ? chess.findPiece({ type: "k", color: turn })[0] : null;
    const attackers = checkedKing ? chess.attackers(checkedKing, turn === "w" ? "b" : "w") : [];
    const squares = [...zone].sort((a, b) => Number(b[1]) - Number(a[1]) || a.localeCompare(b));

    return {
        notation,
        turn,
        checkedKing,
        attackers,
        cells: squares.map(square => ({ square, piece: chess.get(square) })),
    };
}

// Перебираем случайные расстановки, пока обе стороны не получат допустимую стартовую позицию.
function generateZone(origin = zoneOrigins[Math.floor(Math.random() * zoneOrigins.length)]) {
    const { firstFile, firstRank, location } = origin;
    const zone = Array.from({ length: 16 }, (_, index) => {
        return `${files[firstFile + index % 4]}${firstRank + Math.floor(index / 4)}`;
    });
    const label = `${zone[0]}–${zone.at(-1)}`;
    return { zone, label, location };
}

export function generateExercise(pieceType = "q", pieceCount = 2) {
    if (pieceType === "p") {
        const area = generateZone(zoneOrigins[Math.random() < 0.5 ? 1 : 3]);
        const position = randomPawnPosition();
        const whiteKing = area.zone[position.white];
        const blackKing = area.zone[position.black];
        const whitePieces = [area.zone[position.pawn]];
        const fen = createFen(whiteKing, whitePieces, blackKing, "w", pieceType);
        return { ...area, fen, whiteKing, whitePieces, pieceType, blackKing };
    }
    const { zone, label, location } = generateZone();

    while (true) {
        const available = [...zone];
        const drawSquare = () => available.splice(Math.floor(Math.random() * available.length), 1)[0];
        const whiteKing = drawSquare();
        const whitePieces = Array.from({ length: pieceCount }, drawSquare).sort();
        const blackKing = drawSquare();
        const fen = createFen(whiteKing, whitePieces, blackKing, "w", pieceType);

        // Не начинаем с позиции, где чёрному королю уже шах или некуда ходить до первого хода белых.
        const blackToMove = new Chess(createFen(whiteKing, whitePieces, blackKing, "b", pieceType));
        if (blackToMove.inCheck() || !movesInZone(blackToMove, zone).length) continue;
        if (!movesInZone(new Chess(fen), zone).length) continue;

        return { fen, zone, label, location, whiteKing, whitePieces, pieceType, blackKing };
    }
}

function isPieceMove(pieceType, from, to) {
    const fileDistance = Math.abs(files.indexOf(from[0]) - files.indexOf(to[0]));
    const rankDistance = Math.abs(Number(from[1]) - Number(to[1]));
    if (fileDistance === 0 && rankDistance === 0) return false;
    if (pieceType === "n") return (fileDistance === 1 && rankDistance === 2) || (fileDistance === 2 && rankDistance === 1);
    const straight = fileDistance === 0 || rankDistance === 0;
    const diagonal = fileDistance === rankDistance;
    return pieceType === "r" ? straight : pieceType === "b" ? diagonal : straight || diagonal;
}

export function generatePieceExercise(pieceType, vision = false) {
    const { zone, label, location } = generateZone();
    const piece = zone[Math.floor(Math.random() * zone.length)];
    const exercise = { type: "piece-training", pieceType, zone, label, location, whitePieces: [piece] };
    if (vision) {
        const [left, bottom] = zone[0];
        const [right, top] = zone.at(-1);
        const targets = zone.filter(square => {
            if (!isPieceMove(pieceType, piece, square)) return false;
            if (pieceType === "n") return true;
            // Only a changing coordinate can reach the end of a ray.
            const [file, rank] = square;
            return (file !== piece[0] && (file === left || file === right))
                || (rank !== piece[1] && (rank === bottom || rank === top));
        });
        return { ...exercise, targets: targets.map(square => pieceType.toUpperCase() + square) };
    }

    const targets = zone.filter(square => square !== piece && !isPieceMove(pieceType, piece, square)
        && zone.some(intermediate => isPieceMove(pieceType, piece, intermediate)
            && isPieceMove(pieceType, intermediate, square)));
    const blackKing = targets[Math.floor(Math.random() * targets.length)];
    return { ...exercise, blackKing };
}

export function checkVisionAnswer(exercise, answer) {
    if (!answer) return "Введите ответ.";
    const entries = answer.split(/\s*,\s*|\s+/);
    const letter = exercise.pieceType.toUpperCase();
    if (entries.some(entry => entry[0] !== letter || !/^[a-h][1-8]$/.test(entry.slice(1)))) {
        return `Разделяйте клетки запятыми или пробелами. Перед каждой клеткой укажите ${letter}.`;
    }
    const unique = new Set(entries);
    if (unique.size !== entries.length) return "Укажите каждую клетку только один раз.";
    if (entries.some(entry => !exercise.targets.includes(entry))) {
        return "В ответе есть лишние клетки. Проверьте координаты.";
    }
    if (entries.length < exercise.targets.length) return "Указаны не все клетки.";
    return "";
}

export function solvePieceExercise(exercise) {
    const start = exercise.whitePieces[0];
    const queue = [{ square: start, moves: [] }];
    const visited = new Set([start]);

    for (let index = 0; index < queue.length; index += 1) {
        const { square, moves } = queue[index];
        for (const target of exercise.zone) {
            if (visited.has(target) || !isPieceMove(exercise.pieceType, square, target)) continue;
            const nextMoves = [...moves, { from: square, to: target }];
            if (target === exercise.blackKing) return { status: "found", moves: nextMoves };
            visited.add(target);
            queue.push({ square: target, moves: nextMoves });
        }
    }

    return { status: "not-found" };
}

export function createPieceGame(exercise) {
    let pieceSquare = exercise.whitePieces[0];
    let captured = false;
    const positions = [];
    const getCurrentPosition = (notation = "") => ({
        notation,
        turn: "w",
        checkedKing: null,
        attackers: [],
        capturedSquare: captured ? exercise.blackKing : null,
        cells: [...exercise.zone]
            .sort((a, b) => Number(b[1]) - Number(a[1]) || a.localeCompare(b))
            .map(square => ({
                square,
                piece: square === pieceSquare ? { type: exercise.pieceType, color: "w" }
                    : !captured && square === exercise.blackKing ? { type: "k", color: "b" } : null,
            })),
    });
    positions.push(getCurrentPosition());

    const legalMoves = () => {
        if (captured || exercise.targets) return [];
        const piece = exercise.pieceType;
        return exercise.zone.filter(to => isPieceMove(piece, pieceSquare, to)).map(to => {
            const capture = to === exercise.blackKing ? "x" : "";
            return { from: pieceSquare, to, piece, san: `${piece.toUpperCase()}${capture}${to}` };
        });
    };

    const playWhite = notation => {
        const move = legalMoves().find(candidate => candidate.san === notation);
        if (!move) return null;

        pieceSquare = move.to;
        captured = move.to === exercise.blackKing;
        positions.push(getCurrentPosition(notation));
        return { number: positions.length - 1, notation, color: "w", piece: exercise.pieceType, result: captured ? "capture" : null };
    };

    return {
        getLegalMoves: legalMoves,
        explainMove() {
            return "Эта фигура не ходит так.";
        },
        playWhite,
        undoTurn() {
            if (positions.length === 1) return;
            positions.pop();
            captured = false;
            pieceSquare = positions.at(-1).cells.find(cell => cell.piece?.color === "w").square;
        },
        playSolutionMove(move) {
            if (move.from !== pieceSquare) return null;
            const capture = move.to === exercise.blackKing ? "x" : "";
            return playWhite(`${exercise.pieceType.toUpperCase()}${capture}${move.to}`);
        },
        getCurrentPosition,
        getReplay() {
            return positions;
        },
    };
}

// Оборачиваем chess.js правилами зоны и интерфейсом, нужным тренировке.
export function createGame(exercise) {
    const chess = new Chess(exercise.fen);
    const legalMoves = () => movesInZone(chess, exercise.zone);

    const getResult = () => {
        if (!legalMoves().length) return chess.inCheck() ? "mate" : "stalemate";
        if (chess.isInsufficientMaterial()) return "material";
        if (chess.isThreefoldRepetition()) return "repetition";
        if (chess.isDrawByFiftyMoves()) return "fifty-moves";

        return null;
    };

    const play = ({ from, to, promotion }) => {
        const number = chess.moveNumber();
        const { san, color, piece } = chess.move({ from, to, promotion });
        const result = getResult();
        const notation = result === "mate" ? san.replace(/\+$/, "#") : san;

        return { number, notation, color, piece, result };
    };

    const withoutCheck = notation => notation.replace(/[+#]$/, "");

    return {
        getLegalMoves: legalMoves,
        explainMove(sources, target) {
            const possible = chess.moves({ verbose: true }).some(move => move.to === target
                && sources.some(cell => cell.square === move.from));
            if (possible) return "Проверьте обозначение взятия или превращения.";
            if (chess.isAttacked(target, "b") && sources.every(cell => cell.piece.type === "k")) {
                return "Король не может пойти на поле под ударом.";
            }
            return "Фигура не может попасть на это поле по правилам движения или из-за препятствия.";
        },
        playWhite(notation) {
            const move = legalMoves().find(candidate => withoutCheck(candidate.san) === withoutCheck(notation));
            if (!move) return null;

            const played = play(move);

            // Игрок может не вводить знак шаха или мата; если знак указан, проверяем его точность.
            if (/[+#]$/.test(notation) && notation !== played.notation) {
                chess.undo();
                return null;
            }

            return played;
        },

        playSolutionMove(solutionMove) {
            const move = legalMoves().find(candidate => candidate.from === solutionMove.from
                && candidate.to === solutionMove.to
                && (candidate.promotion ?? "") === (solutionMove.promotion ?? ""));
            if (!move) return null;

            return play(move);
        },

        getCurrentPosition() {
            return getPositionView(chess, exercise.zone);
        },

        getMoveHistory() {
            return chess.history();
        },

        undoTurn() {
            if (chess.turn() === "w") chess.undo();
            chess.undo();
        },

        // Для простого соперника предпочитаем взятия, иначе выбираем случайный легальный ход.
        playBot() {
            const moves = legalMoves();
            const captures = moves.filter(move => move.captured);
            const choices = captures.length ? captures : moves;
            return play(choices[Math.floor(Math.random() * choices.length)]);
        },

        getReplay(result) {
            const moves = chess.history({ verbose: true });
            const positions = [{ fen: exercise.fen, notation: "" }, ...moves.map((move, index) => ({
                fen: move.after,
                notation: result === "mate" && index === moves.length - 1 ? move.san.replace(/\+$/, "#") : move.san,
            }))];

            return positions.map(({ fen, notation }) => {
                return getPositionView(new Chess(fen), exercise.zone, notation);
            });
        },

        getPgn(result) {
            chess.setHeader("Event", "blindmated");
            chess.setHeader("White", "Player");
            chess.setHeader("Black", "Bot");
            chess.setHeader("Result", result === "mate" ? "1-0" : result === "resigned" ? "0-1" : "1/2-1/2");
            chess.setComment(`Blindmated 4x4. Playing area: ${exercise.label.replace("–", "-")}.`);

            // Оставляем стандартную SAN-нотацию, чтобы PGN открывался в обычных шахматных просмотрщиках.
            return chess.pgn({ maxWidth: 80 });
        },
    };
}
