const pieceNames = {
    p: { w: "Белая пешка", b: "Чёрная пешка" },
    k: { w: "Белый король", b: "Чёрный король" },
    q: { w: "Белый ферзь", b: "Чёрный ферзь" },
    r: { w: "Белая ладья", b: "Чёрная ладья" },
    b: { w: "Белый слон", b: "Чёрный слон" },
    n: { w: "Белый конь", b: "Чёрный конь" },
};
export const pieceSymbols = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
const boardStates = new WeakMap();
const pieceMotions = new WeakMap();

function isSamePiece(first, second) {
    return first?.type === second?.type && first?.color === second?.color;
}

function findMovedPiece(previousPosition, position, movingColor) {
    if (!previousPosition || !movingColor) return null;

    const previousPieces = new Map(previousPosition.cells.map(cell => [cell.square, cell.piece]));
    const currentPieces = new Map(position.cells.map(cell => [cell.square, cell.piece]));
    const from = previousPosition.cells.find(({ square, piece }) => {
        return piece?.color === movingColor && !isSamePiece(piece, currentPieces.get(square));
    });
    const to = position.cells.find(({ square, piece }) => {
        return piece?.color === movingColor && !isSamePiece(piece, previousPieces.get(square));
    });

    return from && to ? { from: from.square, to: to.square, piece: from.piece } : null;
}

function getSpringState(offset, velocity, elapsed, frequency) {
    const coefficient = velocity + frequency * offset;
    const decay = Math.exp(-frequency * elapsed);

    return {
        offset: (offset + coefficient * elapsed) * decay,
        velocity: (velocity - frequency * coefficient * elapsed) * decay,
    };
}

function stopPieceMotion(element, keepVelocity = false) {
    const motion = pieceMotions.get(element);
    let velocity;

    if (motion && keepVelocity) {
        const elapsed = Math.max(0, (performance.now() - motion.startedAt) / 1000);
        velocity = {
            x: getSpringState(motion.offsetX, motion.velocityX, elapsed, motion.frequency).velocity,
            y: getSpringState(motion.offsetY, motion.velocityY, elapsed, motion.frequency).velocity,
        };
    }

    motion?.animation.cancel();
    pieceMotions.delete(element);
    element.classList.remove("replay__piece--moving");
    element.style.removeProperty("transform");

    return velocity;
}

function animatePieceTo(element, startRect, endRect, velocity = { x: 0, y: 0 }) {
    const offsetX = startRect.left - endRect.left;
    const offsetY = startRect.top - endRect.top;
    if (Math.hypot(offsetX, offsetY, velocity.x, velocity.y) < 0.5) return;

    const frequency = 18;
    const getStateAt = elapsed => ({
        x: getSpringState(offsetX, velocity.x, elapsed, frequency),
        y: getSpringState(offsetY, velocity.y, elapsed, frequency),
    });
    let duration = 0.8;

    for (let elapsed = 0.12; elapsed < duration; elapsed += 0.01) {
        const state = getStateAt(elapsed);
        if (Math.abs(state.x.offset) < 0.3 && Math.abs(state.y.offset) < 0.3
            && Math.abs(state.x.velocity) < 8 && Math.abs(state.y.velocity) < 8) {
            duration = elapsed;
            break;
        }
    }

    const frameCount = Math.ceil(duration * 120);
    const keyframes = Array.from({ length: frameCount + 1 }, (_, index) => {
        const progress = index / frameCount;
        const elapsed = duration * progress;
        const state = getStateAt(elapsed);
        const x = index === frameCount ? 0 : state.x.offset;
        const y = index === frameCount ? 0 : state.y.offset;

        return {
            offset: progress,
            transform: `translate(${x}px, ${y}px)`,
        };
    });
    const motion = {
        offsetX,
        offsetY,
        velocityX: velocity.x,
        velocityY: velocity.y,
        frequency,
        startedAt: performance.now(),
    };
    element.classList.add("replay__piece--moving");
    const animation = element.animate(keyframes, {
        duration: duration * 1000,
        easing: "linear",
        fill: "both",
    });

    motion.animation = animation;
    pieceMotions.set(element, motion);
    animation.addEventListener("finish", () => {
        if (pieceMotions.get(element) !== motion) return;

        animation.cancel();
        pieceMotions.delete(element);
        element.classList.remove("replay__piece--moving");
    }, { once: true });
}

function createBoardState(board, cells) {
    board.replaceChildren();
    const squareElements = new Map();
    const boardWidth = cells.length === 64 ? 8 : 4;
    const zone = new Set(cells.filter(cell => cell.inZone).map(cell => cell.square));
    let row;

    for (const [index, { square, inZone }] of cells.entries()) {
        if (index % boardWidth === 0) row = board.insertRow();

        const cell = row.insertCell();
        cell.className = "replay__square";
        if (boardWidth === 8) {
            cell.classList.toggle("replay__square--outside", !inZone);
            if (inZone) {
                const file = square.charCodeAt(0);
                const rank = Number(square[1]);
                if (!zone.has(`${String.fromCharCode(file - 1)}${rank}`)) cell.classList.add("replay__square--zone-left");
                if (!zone.has(`${String.fromCharCode(file + 1)}${rank}`)) cell.classList.add("replay__square--zone-right");
                if (!zone.has(`${square[0]}${rank + 1}`)) cell.classList.add("replay__square--zone-top");
                if (!zone.has(`${square[0]}${rank - 1}`)) cell.classList.add("replay__square--zone-bottom");
            }
        }

        const coordinate = document.createElement("span");
        coordinate.className = "replay__coordinate";
        coordinate.textContent = square;
        cell.append(coordinate);
        squareElements.set(square, cell);
    }

    const state = { squares: cells.map(cell => cell.square), zone: cells.map(cell => cell.inZone), squareElements, pieces: new Map() };
    boardStates.set(board, state);
    return state;
}

function getBoardState(board, cells) {
    const state = boardStates.get(board);
    const hasSameSquares = state?.squares.length === cells.length
        && state.squares.every((square, index) => square === cells[index].square && state.zone[index] === cells[index].inZone);
    if (hasSameSquares) return state;

    if (state) {
        for (const { element } of state.pieces.values()) stopPieceMotion(element);
    }

    return createBoardState(board, cells);
}

function updatePieceElement(element, piece, square, position, isMate) {
    const isKingInCheck = square === position.checkedKing;
    const name = pieceNames[piece.type][piece.color];
    const label = isKingInCheck ? `${name} · ${isMate ? "мат" : "под шахом"}` : name;

    element.className = `replay__piece replay__piece--${piece.color === "w" ? "white" : "black"}`;
    element.setAttribute("role", "img");
    element.setAttribute("aria-label", label);
    element.textContent = pieceSymbols[piece.type];
}

export function renderBoard(board, position, transition) {
    const { cells, notation, checkedKing, attackers, capturedSquare, targetSquares } = position;
    const state = getBoardState(board, cells);
    const movedPiece = findMovedPiece(transition?.previousPosition, position, transition?.movingColor);
    const movingEntry = movedPiece && state.pieces.get(movedPiece.from);
    const canAnimateMove = movingEntry
        && movingEntry.color === transition?.movingColor
        && isSamePiece(movingEntry, movedPiece.piece);
    const startRect = canAnimateMove ? movingEntry.element.getBoundingClientRect() : null;
    const movingVelocity = canAnimateMove ? stopPieceMotion(movingEntry.element, true) : null;

    for (const { element } of state.pieces.values()) {
        if (element !== movingEntry?.element) stopPieceMotion(element);
    }

    const isMate = notation?.endsWith("#");
    const nextPieces = new Map();

    for (const [index, { square, piece }] of cells.entries()) {
        const cell = state.squareElements.get(square);
        const isDark = (square.charCodeAt(0) - 97 + Number(square[1])) % 2 === 1;
        cell.classList.toggle("replay__square--dark", Boolean(isDark));
        const isTarget = targetSquares?.includes(square) ?? false;
        cell.classList.toggle("replay__square--target", isTarget);
        if (isTarget) cell.setAttribute("aria-label", `${square} — целевая клетка`);
        else cell.removeAttribute("aria-label");
        cell.classList.remove("replay__square--check", "replay__square--mate", "replay__square--threatened");

        const isKingInCheck = square === checkedKing;
        const givesCheck = attackers.includes(square);
        if (square === capturedSquare) cell.classList.add("replay__square--mate", "replay__square--threatened");
        if (isKingInCheck || givesCheck) {
            cell.classList.add(isMate ? "replay__square--mate" : "replay__square--check");
            if (isKingInCheck) cell.classList.add("replay__square--threatened");
        }

        if (!piece) continue;

        const existingEntry = canAnimateMove && movedPiece.to === square
            ? movingEntry
            : state.pieces.get(square);
        const entry = existingEntry && isSamePiece(existingEntry, piece)
            ? existingEntry
            : { type: piece.type, color: piece.color, element: document.createElement("span") };

        entry.type = piece.type;
        entry.color = piece.color;
        updatePieceElement(entry.element, piece, square, position, isMate);
        nextPieces.set(square, entry);
    }

    const nextElements = new Set([...nextPieces.values()].map(entry => entry.element));
    for (const { element } of state.pieces.values()) {
        if (nextElements.has(element)) continue;

        stopPieceMotion(element);
        element.remove();
    }

    for (const [square, entry] of nextPieces) {
        state.squareElements.get(square).append(entry.element);
    }

    state.pieces = nextPieces;

    if (canAnimateMove && startRect) {
        const destination = nextPieces.get(movedPiece.to)?.element;
        const endRect = destination?.getBoundingClientRect();
        if (!destination || !endRect) return;

        animatePieceTo(destination, startRect, endRect, movingVelocity);
    }
}
