import { renderBoard } from "./board.js";

// Отрисовка доски и навигация по завершённой партии.
export function setupReplay() {
    const resultPanel = document.getElementById("result-actions");
    const moveList = document.getElementById("move-list");
    const status = document.getElementById("replay-status");
    const board = document.getElementById("replay-board");
    const heading = document.getElementById("replay-heading");
    const controls = document.querySelector(".replay__controls");
    const start = document.getElementById("replay-start");
    const back = document.getElementById("replay-back");
    const forward = document.getElementById("replay-forward");
    const end = document.getElementById("replay-end");
    const buttonAnimations = new WeakMap();
    let positions;
    let step = 0;

    const animateKeyboardPress = button => {
        buttonAnimations.get(button)?.cancel();
        const animation = button.animate([
            { scale: "1" },
            { scale: "0.96", offset: 0.4 },
            { scale: "1" },
        ], {
            duration: 180,
            easing: "ease-out",
        });

        buttonAnimations.set(button, animation);
        animation.addEventListener("finish", () => {
            if (buttonAnimations.get(button) === animation) buttonAnimations.delete(button);
        }, { once: true });
    };

    // Перерисовываем позицию и синхронизируем её с подсветкой списка ходов.
    const render = previousStep => {
        const position = positions[step];
        const transition = Number.isInteger(previousStep) && Math.abs(step - previousStep) === 1
            ? {
                previousPosition: positions[previousStep],
                movingColor: positions[Math.min(step, previousStep)].turn,
            }
            : undefined;
        renderBoard(board, position, transition);

        status.textContent = step ? `${step} / ${positions.length - 1} · ${position.notation}` : "Стартовая позиция";
        start.setAttribute("aria-disabled", String(step === 0));
        back.setAttribute("aria-disabled", String(step === 0));
        forward.setAttribute("aria-disabled", String(step === positions.length - 1));
        end.setAttribute("aria-disabled", String(step === positions.length - 1));

        const previous = moveList.querySelector(".training__move--current");
        if (previous) {
            previous.classList.remove("training__move--current");
            previous.removeAttribute("aria-current");
        }
        const current = moveList.children[step];
        if (!current) return;

        current.classList.add("training__move--current");
        current.setAttribute("aria-current", "step");
        const listBounds = moveList.getBoundingClientRect();
        const rowBounds = current.getBoundingClientRect();
        if (rowBounds.top < listBounds.top) moveList.scrollTop += rowBounds.top - listBounds.top;
        if (rowBounds.bottom > listBounds.bottom) moveList.scrollTop += rowBounds.bottom - listBounds.bottom;
    };

    const setStep = nextStep => {
        if (!positions) return;

        const previousStep = step;
        step = Math.max(0, Math.min(nextStep, positions.length - 1));
        render(previousStep);
    };

    start.addEventListener("click", () => setStep(0));
    back.addEventListener("click", () => setStep(step - 1));
    forward.addEventListener("click", () => setStep(step + 1));
    end.addEventListener("click", () => setStep(positions?.length - 1));

    moveList.addEventListener("click", event => {
        if (!(event.target instanceof Element)) return;

        const moveButton = event.target.closest(".training__move-button");
        if (!moveButton || !moveList.contains(moveButton)) return;

        const moveEntry = moveButton.closest(".training__move");
        const targetStep = Number(moveEntry?.dataset.replayStep);
        if (!Number.isInteger(targetStep) || targetStep < 0) return;

        setStep(targetStep);
    });

    // Стрелки листают партию только вне полей ввода и после появления результата.
    document.addEventListener("keydown", event => {
        if (!positions || resultPanel.closest("[hidden]") || event.defaultPrevented) return;
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]")) return;
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;

        event.preventDefault();
        let pressedButton = forward;

        if (event.key === "ArrowDown") {
            pressedButton = start;
            setStep(0);
        } else if (event.key === "ArrowUp") {
            pressedButton = end;
            setStep(positions.length - 1);
        } else if (event.key === "ArrowLeft") {
            pressedButton = back;
            setStep(step - 1);
        } else {
            setStep(step + 1);
        }

        animateKeyboardPress(pressedButton);
        moveList.children[step]?.querySelector(".training__move-button")?.focus();
    });

    return (replayPositions, targets) => {
        const staticPosition = Boolean(targets);
        const targetSquares = targets?.map(notation => notation.slice(1));
        heading.textContent = staticPosition ? "Стартовая позиция" : "Просмотр партии";
        status.hidden = controls.hidden = staticPosition;
        const zone = new Set(replayPositions[0].cells.map(cell => cell.square));
        const files = "abcdefgh";
        const squares = Array.from({ length: 64 }, (_, index) => `${files[index % 8]}${8 - Math.floor(index / 8)}`);
        positions = replayPositions.map(position => {
            const pieces = new Map(position.cells.map(cell => [cell.square, cell.piece]));
            return {
                ...position,
                targetSquares,
                cells: squares.map(square => ({ square, piece: pieces.get(square) ?? null, inZone: zone.has(square) })),
            };
        });
        step = 0;
        render();
        if (staticPosition) positions = null;
    };
}

