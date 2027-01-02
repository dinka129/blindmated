// Настройка упражнения, ввод ходов, ответы бота и итоговые действия.
import { checkVisionAnswer, createGame, createPieceGame, generateExercise, generatePieceExercise } from "./game.js";
import { pieceSymbols, renderBoard } from "./board.js";
import { setupReplay } from "./replay.js";
import { Recognition, canSpeak, createVoice, createVoiceWave, describeMove, matchVoiceMove, voiceCommand } from "./voice.js";

const resultLabels = {
    resigned: "Поражение — вы сдались",
    mate: "Победа — мат",
    capture: "Победа — король взят",
    vision: "Верно! Все клетки найдены",
    stalemate: "Ничья — пат",
    material: "Ничья — недостаточно фигур для мата",
    repetition: "Ничья — троекратное повторение",
    "fifty-moves": "Ничья — правило 50 ходов",
};
// Даём пользователю время заметить модалку, даже если поиск закончился почти мгновенно.
const minimumSolutionDialogDuration = 1200;
const selectedTopicsStorageKey = "blindmated-selected-topics";
const trainingPieces = {
    "vision-rook": { type: "r", vision: true, example: "Rb1, Rb4, Ra2, Rd2" },
    "vision-bishop": { type: "b", vision: true, example: "Ba1, Bd4, Ba3, Bc1" },
    "vision-queen": { type: "q", vision: true, example: "Qb1, Qb4, Qa2, Qd2, Qa1, Qd4, Qa3, Qc1" },
    "vision-knight": { type: "n", vision: true, example: "Na4, Nc4, Nd1, Nd3" },
    "training-rook": { type: "r", name: "ладьёй" },
    "training-bishop": { type: "b", name: "слоном" },
    "training-queen": { type: "q", name: "ферзём" },
    "training-knight": { type: "n", name: "конём" },
};
const exerciseOptions = {
    "pawn-1": { pieceType: "p", pieceCount: 1 },
    "queen-1": { pieceType: "q", pieceCount: 1 },
    "queen-2": { pieceType: "q", pieceCount: 2 },
    "rook-1": { pieceType: "r", pieceCount: 1 },
    "rook-2": { pieceType: "r", pieceCount: 2 },
};

export function setupTraining() {
    const settings = document.getElementById("training-settings");
    const training = settings.closest(".training");
    const exercisePanel = document.getElementById("training-exercise");
    const topicPicker = document.getElementById("endgame");
    const topicSummary = document.getElementById("topic-open");
    const topicClose = document.getElementById("topic-close");
    const topicClear = document.getElementById("topic-clear");
    const dialogTopicCount = document.getElementById("topic-dialog-count");
    const topicSelection = document.getElementById("endgame-selection");
    const selectedTopic = document.getElementById("selected-topic");
    const colorSelect = document.getElementById("color");
    const modeSelect = document.getElementById("mode");
    const selectedMode = document.getElementById("selected-mode");
    const difficultySelect = document.getElementById("difficulty");
    const selectedDifficulty = document.getElementById("selected-difficulty");
    const back = document.getElementById("training-back");
    const zoneRange = document.getElementById("zone");
    const setup = document.getElementById("setup");
    const positionTopic = document.getElementById("position-topic");
    const pieceInstructions = document.getElementById("piece-instructions");
    const positionClose = setup.querySelector(".position-dialog__close");
    const startMicrophone = document.getElementById("start-microphone");
    const positionCancel = document.getElementById("position-cancel");
    const positionActions = setup.querySelector(".position-dialog__actions");
    const startTraining = settings.querySelector(".training__start");
    const topicCount = startTraining.querySelector(".training__topic-count");
    const footerActions = document.querySelector(".training__footer-actions");
    const showPosition = document.getElementById("show-position");
    const showSolution = document.getElementById("show-solution");
    const solutionDialog = document.getElementById("solution-dialog");
    const solutionContent = solutionDialog.querySelector(".solution-dialog__content");
    const solutionLoader = solutionDialog.querySelector(".solution-dialog__loader");
    const solutionHeading = document.getElementById("solution-heading");
    const solutionDots = solutionDialog.querySelector(".solution-dialog__dots");
    const solutionMessage = document.getElementById("solution-message");
    const solutionClose = document.getElementById("solution-close");
    const positionActionLabel = document.getElementById("position-action-label");
    const positionActionIcon = document.getElementById("position-action-icon");
    const whitePieces = document.getElementById("white-pieces");
    const blackPieces = document.getElementById("black-pieces");
    const blackSide = document.getElementById("black-side");
    const moveHint = document.getElementById("move-hint");
    const play = document.getElementById("play");
    const moveHistory = document.getElementById("move-history");
    const moveList = document.getElementById("move-list");
    const undoMove = document.getElementById("undo-move");
    const repeatMove = document.getElementById("repeat-move");
    const turn = document.getElementById("turn");
    const turnStatus = document.getElementById("turn-status");
    const botMove = document.getElementById("bot-move");
    const visionAnswer = document.getElementById("vision-answer");
    const form = document.getElementById("move-form");
    const input = document.getElementById("move");
    const inputLabel = form.querySelector(".move-form__label");
    const moveActions = form.querySelector(".move-form__actions");
    const submitLabel = document.getElementById("submit-label");
    const speechControls = form.querySelector(".move-form__speech");
    let microphoneEnabled = false;
    const voiceOutput = document.getElementById("voice-output");
    const speechNote = document.getElementById("speech-note");
    const voiceControls = document.getElementById("voice-controls");
    const microphone = document.getElementById("microphone");
    const microphoneLabel = document.getElementById("microphone-label");
    const voiceStatus = document.getElementById("voice-status");
    const voiceWave = createVoiceWave(document.getElementById("voice-wave"));
    const voiceHint = document.getElementById("voice-hint");
    const volume = document.getElementById("voice-volume");
    const volumeValue = document.getElementById("volume-value");
    const submit = document.getElementById("submit-move");
    const error = document.getElementById("move-error");
    const resultActions = document.getElementById("result-actions");
    const resultDetails = document.getElementById("result-details");
    const restart = document.getElementById("restart");
    const next = document.getElementById("next");
    const copy = document.getElementById("copy");
    const copyButtons = [copy];
    const copyStatus = document.getElementById("copy-status");
    const copyFallback = document.getElementById("copy-fallback");
    const pgnField = document.getElementById("pgn");
    const showBoard = document.getElementById("show-board");
    const boardDialog = document.getElementById("board-dialog");
    const boardDialogClose = boardDialog.querySelector(".board-dialog__close");
    const boardDialogStatus = document.getElementById("board-dialog-status");
    const currentBoard = document.getElementById("current-board");

    let exercise;
    let previousTopic;
    let botDifficulty;
    let game;
    let result;
    let phase;
    let botTimer;
    let botWorker;
    let copyTimer;
    let solverWorker;
    let isInitialPreview = false;
    let isSolution = false;
    let solutionMoveCount = 0;
    const showReplay = setupReplay();
    let pendingMoves = [];
    const playedMoves = [];

    const promptForMove = message => {
        error.textContent = message;
        if (voiceOutput.checked) voice.speakPrompt(message);
    };

    const voice = createVoice({
        onListening: listening => {
            voiceWave.setListening(listening);
            if (!listening) voiceStatus.textContent = "";
        },
        onSpeaking: voiceWave.setSpeaking,
        onSpeechStart: () => clearError(),
        getVolume: () => volume.valueAsNumber / 100,
        canListen: () => phase === "white" && !exercise.targets && !document.hidden && !setup.open && !boardDialog.open && !solutionDialog.open,
        onStatus: (enabled, message) => {
            if (enabled && !microphoneEnabled) voiceWave.enable();
            if (!enabled) voiceWave.disable();
            microphoneEnabled = enabled;
            submit.disabled = phase === "bot";
            voiceHint.hidden = !enabled;
            microphoneLabel.textContent = enabled ? "Выключить микрофон" : "Включить микрофон";
            voiceStatus.textContent = message;
        },
        onError: message => {
            error.textContent = message;
        },
        onPhrase: phrases => {
            const moves = game.getLegalMoves();
            const position = { ...game.getCurrentPosition(), explainMove: game.explainMove };
            let reason;
            for (const phrase of phrases) {
                const command = voiceCommand(phrase);
                if (command === "resign") return resign();
                if (command === "undo") return undoLastTurn();
                if (command === "repeat") return repeatLastTurn();
                const matches = matchVoiceMove(phrase, moves, pendingMoves, position);
                if (!matches) continue;
                if (matches.reason) {
                    reason ??= matches.reason;
                    continue;
                }
                if (matches.length === 1) {
                    submitMove(matches[0].san, true);
                    return;
                }

                pendingMoves = matches;
                promptForMove(matches.some(move => move.promotion)
                    ? "В какую фигуру превратить пешку? Назовите фигуру или повторите ход полностью."
                    : "С какого поля? Назовите его или повторите ход полностью.");
                return;
            }
            promptForMove(reason ? "Ход невозможен. " + reason : "Не удалось распознать ход. Повторите его.");
        },
    });

    const focusMoveControl = () => {
        const control = microphoneEnabled ? microphone : input;
        control.focus();
        voice.listen();
    };

    voiceOutput.disabled = volume.disabled = !canSpeak;
    if (!Recognition || !canSpeak) {
        speechNote.hidden = false;
        speechNote.textContent = !Recognition && !canSpeak ? "Голосовые функции недоступны в этом браузере."
            : !Recognition ? "Голосовой ввод недоступен в этом браузере." : "Озвучка недоступна в этом браузере.";
    }

    microphone.addEventListener("click", () => {
        clearError();
        pendingMoves = [];
        if (microphoneEnabled) voice.stop();
        else voice.toggle();
    });
    voiceOutput.addEventListener("change", () => {
        if (!voiceOutput.checked) voice.cancelSpeech();
    });
    volume.addEventListener("input", () => {
        volumeValue.value = `${volume.value}%`;
        if (!volume.valueAsNumber) voice.cancelSpeech();
    });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) voice.pause();
        else voice.listen();
    });
    window.addEventListener("pagehide", () => voice.reset());

    const cancelBotTurn = () => {
        clearTimeout(botTimer);
        botWorker?.terminate();
        botWorker = null;
    };

    const returnToSettings = focusTarget => {
        voice.reset();
        cancelBotTurn();
        game = null;
        phase = "settings";
        exercisePanel.hidden = true;
        settings.hidden = false;
        training.classList.remove("training--finished");
        footerActions.hidden = true;
        focusTarget.focus();
    };

    // Состояние партии и ссылки на элементы интерфейса остаются локальными для тренировки.
    const resetCopyButton = () => {
        for (const button of copyButtons) button.classList.remove("copy-button--copied");
        copyStatus.textContent = "";
    };

    const clearError = () => {
        error.textContent = "";
        input.removeAttribute("aria-invalid");
        input.classList.remove("move-form__input--invalid");
    };

    const renderPositionPieces = (container, pieces, color) => {
        const tokens = pieces.map(notation => {
            const token = document.createElement("span");
            token.className = `training__position-piece training__position-piece--${color}`;
            token.textContent = notation;
            return token;
        });

        container.replaceChildren(...tokens);
    };

    const showTurn = (notation = "") => {
        const isBot = phase === "bot";
        undoMove.disabled = !playedMoves.length;
        repeatMove.disabled = !playedMoves.length || !canSpeak;
        submit.disabled = isBot;
        turn.textContent = exercise.targets
            ? exercise.pieceType === "n" ? "Куда может прыгнуть конь?" : "Какие клетки видит фигура дальше всего?"
            : isBot ? "Бот думает…" : notation
            ? exercise.type === "piece-training" ? "Ваш последний ход" : "Бот сыграл"
            : "Ваш ход";
        turnStatus.classList.toggle("training__turn-status--bot", isBot || Boolean(notation));
        botMove.textContent = notation;
        botMove.hidden = !notation;
        turn.classList.toggle("training__heading--thinking", isBot);
        if (!isBot) voice.listen();
    };

    const undoLastTurn = () => {
        if (!playedMoves.length) return promptForMove("Пока нет ходов для отмены.");
        cancelBotTurn();
        voice.cancelSpeech();
        game.undoTurn();
        if (playedMoves.at(-1).color === "b") playedMoves.pop();
        playedMoves.pop();
        while (moveList.children.length > playedMoves.length + 1) moveList.lastElementChild.remove();
        moveHistory.hidden = !playedMoves.length;
        pendingMoves = [];
        input.value = "";
        clearError();
        phase = "white";
        if (voiceOutput.checked) voice.speak("Ход отменён.");
        showTurn(playedMoves.at(-1)?.notation);
        focusMoveControl();
    };

    const repeatLastTurn = () => {
        if (!playedMoves.length) return promptForMove("Пока нет ходов для озвучки.");
        if (!canSpeak) return promptForMove("Озвучка недоступна в этом браузере.");
        if (!volume.valueAsNumber) return promptForMove("Громкость установлена на ноль.");
        clearError();
        voice.cancelSpeech();
        const last = playedMoves.at(-1);
        const player = last.color === "w" ? last : playedMoves.at(-2);
        voice.speak("Ваш ход. " + describeMove(player));
        if (last.color === "b") voice.speak("Ход бота. " + describeMove(last));
    };

    undoMove.addEventListener("click", undoLastTurn);
    repeatMove.addEventListener("click", repeatLastTurn);

    // Обновляет интерфейс после хода и завершает партию, если движок определил результат.
    const showMove = move => {
        playedMoves.push(move);
        const isWhite = move.color === "w";
        const number = isWhite ? `${move.number}.` : `${move.number}…`;
        const label = `${isWhite ? "Вы" : "Бот"} · ${number} ${move.notation}`;
        const entry = document.createElement("li");
        entry.className = "training__move";
        entry.dataset.replayStep = String(moveList.children.length);
        const moveButton = document.createElement("button");
        moveButton.className = "training__move-button";
        moveButton.type = "button";
        const moveLabel = document.createElement("span");
        moveLabel.className = "training__move-label";
        moveLabel.textContent = label;
        const movePiece = document.createElement("span");
        movePiece.classList.add("training__move-piece", `training__move-piece--${move.color === "w" ? "white" : "black"}`);
        movePiece.setAttribute("aria-hidden", "true");
        movePiece.textContent = pieceSymbols[move.piece];
        const moveTrailing = document.createElement("span");
        moveTrailing.className = "training__move-trailing";
        moveTrailing.append(movePiece);

        const status = move.result === "capture" ? "capture"
            : move.notation.endsWith("#") ? "mate" : move.notation.endsWith("+") ? "check" : null;
        if (status) {
            const alert = document.createElement("span");
            alert.classList.add("training__move-alert", `training__move-alert--${status}`);
            const alertLabel = document.createElement("span");
            alertLabel.textContent = status === "capture" ? "Взятие" : status === "mate" ? "Мат" : "Шах";
            const alertKing = document.createElement("span");
            alertKing.classList.add("training__move-alert-king", "training__move-alert-king--black");
            alertKing.setAttribute("aria-hidden", "true");
            alertKing.textContent = pieceSymbols.k;
            alert.append(alertLabel, alertKing);
            moveTrailing.append(alert);
        }

        moveButton.append(moveLabel, moveTrailing);
        entry.append(moveButton);
        moveHistory.hidden = false;
        moveList.append(entry);
        moveList.scrollTop = moveList.scrollHeight;
        if (!move.result) {
            phase = isWhite && exercise.type !== "piece-training" ? "bot" : "white";
            if (phase === "bot" && !isSolution) scheduleBotTurn();
        }
        if (!isSolution && voiceOutput.checked) voice.speak(describeMove(move));
        if (move.result) {
            finishGame(move.result);
            return;
        }

        showTurn(phase === "bot" ? "" : move.notation);
    };

    const finishGame = outcome => {
        phase = "finished";
        cancelBotTurn();
        if (outcome === "resigned") voice.reset();
        else voice.stop();
        training.classList.add("training--finished");
        result = outcome;
        const isVision = Boolean(exercise.targets);
        turn.textContent = isVision && isSolution ? "Правильный ответ"
            : isSolution
            ? `Решение: ${result === "capture" ? "взятие" : "мат"} за ${solutionMoveCount} ${solutionMoveCount === 1 ? "ход" : solutionMoveCount < 5 ? "хода" : "ходов"}`
            : resultLabels[result];
        turnStatus.classList.remove("training__turn-status--bot");
        botMove.hidden = true;
        visionAnswer.hidden = !isVision;
        if (isVision) renderPositionPieces(visionAnswer, exercise.targets, "white");
        turn.classList.remove("training__heading--thinking");
        if (setup.open) setup.close();
        footerActions.hidden = true;
        form.hidden = true;
        moveHistory.hidden = isVision;
        showReplay(game.getReplay(result), exercise.targets);
        resultDetails.prepend(turnStatus, moveHistory);
        moveHistory.classList.add("training__history--review");
        resultActions.hidden = false;
        next.focus();
        next.classList.add("game-result__action--programmatic-focus");
    };

    const resign = () => {
        if (phase === "white" || phase === "bot") finishGame("resigned");
    };

    document.getElementById("resign").addEventListener("click", resign);

    const openPosition = (preview = false) => {
        voice.pause();
        isInitialPreview = preview;
        startMicrophone.parentElement.hidden = !preview || microphone.disabled;
        positionCancel.hidden = !preview;
        positionActions.classList.toggle("position-dialog__actions--preview", preview);
        // В первом просмотре закрытие снаружи и по Escape запрещено; остаётся кнопка «Начать».
        setup.setAttribute("closedby", preview ? "none" : "any");
        positionActionLabel.textContent = preview ? "Начать" : "Закрыть";
        positionActionIcon.setAttribute("d", preview ? "m8 5 12 7-12 7Z" : "m6 6 12 12M18 6 6 18");
        setup.showModal();
        positionClose.focus();
        positionClose.classList.add("position-dialog__close--programmatic-focus");
    };

    const startGame = (position, { preview = true } = {}) => {
        playedMoves.length = 0;
        voice.reset();
        pendingMoves = [];
        cancelBotTurn();
        exercise = position;
        const isPieceTraining = exercise.type === "piece-training";
        const isVision = Boolean(exercise.targets);
        voiceControls.hidden = isVision;
        speechControls.hidden = isVision;
        microphone.disabled = isVision || !Recognition;
        inputLabel.textContent = isVision ? "Введите ответ" : "Введите ход";
        input.maxLength = isVision ? 64 : 12;
        submitLabel.textContent = isVision ? "Проверить" : "Сыграть";
        moveActions.hidden = isVision;
        visionAnswer.hidden = true;
        const pieceLetter = isPieceTraining ? exercise.pieceType.toUpperCase() : "";
        game = isPieceTraining ? createPieceGame(exercise) : createGame(exercise);
        selectedDifficulty.hidden = isPieceTraining;
        const isPawnEndgame = position.pieceType === "p";
        voiceHint.textContent = isPawnEndgame
            ? "Например, «е восемь в ферзя» или «пешка на е семь»."
            : isPieceTraining ? "Назовите поле, например «дэ четыре»."
            : "Например, «ферзь на дэ четыре» или «король цэ два».";
        pieceInstructions.hidden = !isPieceTraining && !isPawnEndgame;
        if (isPawnEndgame) {
            pieceInstructions.textContent = "Превратите пешку в ферзя или ладью и поставьте мат. При выборе слона или коня партия закончится вничью.";
        }
        if (isVision) {
            const task = exercise.pieceType === "n"
                ? "Укажите все клетки в пределах зоны, куда конь может прыгнуть за один ход."
                : "Укажите самую дальнюю клетку в каждом доступном направлении.";
            pieceInstructions.textContent = `${task} Перечислите клетки в любом порядке через запятую или пробел.`;
        } else if (isPieceTraining) {
            const piece = trainingPieces[previousTopic];
            pieceInstructions.textContent = `Ходите ${piece.name} внутри зоны и возьмите неподвижного короля.`;
        }
        showSolution.hidden = false;
        for (const button of copyButtons) button.hidden = isPieceTraining;
        blackSide.hidden = blackPieces.hidden = isVision;
        blackSide.textContent = isPieceTraining ? "Чёрные · цель" : "Чёрные · бот";
        moveHint.textContent = isVision
            ? `Пример для b2 в зоне a1–d4 — ${trainingPieces[previousTopic].example}.`
            : isPieceTraining
            ? `Латиницей, например ${pieceLetter}a3. Для взятия короля введите ${pieceLetter}xa3.`
            : isPawnEndgame
            ? `Например, ${position.whitePieces[0][0]}8=Q. Ферзь — Q, ладья — R, слон — B, конь — N.`
            : "Латиницей, например Qd4 или Kc2.";
        phase = "white";
        isSolution = false;
        solutionMoveCount = 0;
        positionTopic.textContent = selectedTopic.textContent;
        zoneRange.textContent = position.label;
        const whitePosition = isPieceTraining
            ? [`${pieceLetter}${position.whitePieces[0]}`]
            : [`K${position.whiteKing}`, ...position.whitePieces.map(square => `${isPawnEndgame ? "" : position.pieceType.toUpperCase()}${square}`)];
        renderPositionPieces(whitePieces, whitePosition, "white");
        renderPositionPieces(blackPieces, position.blackKing ? [`K${position.blackKing}`] : [], "black");
        settings.hidden = true;
        training.classList.remove("training--finished");
        exercisePanel.hidden = false;
        footerActions.hidden = false;
        input.value = "";
        clearError();
        showTurn();
        moveHistory.hidden = true;
        if (moveHistory.classList.contains("training__history--review")) {
            resultActions.before(moveHistory);
            moveHistory.classList.remove("training__history--review");
        }
        form.before(turnStatus);
        moveList.replaceChildren();
        const initialEntry = document.createElement("li");
        initialEntry.className = "training__move";
        initialEntry.dataset.replayStep = "0";
        const initialButton = document.createElement("button");
        initialButton.className = "training__move-button";
        initialButton.type = "button";
        const initialLabel = document.createElement("span");
        initialLabel.className = "training__move-label";
        initialLabel.textContent = "Исходная позиция";
        initialButton.append(initialLabel);
        initialEntry.append(initialButton);
        moveList.append(initialEntry);
        resultActions.hidden = true;
        clearTimeout(copyTimer);
        resetCopyButton();
        copyFallback.hidden = true;
        form.hidden = false;
        play.hidden = false;
        if (preview) openPosition(true);
        else focusMoveControl();
    };

    for (const control of [colorSelect, modeSelect, difficultySelect, startMicrophone, voiceOutput, volume]) {
        const storageKey = `blindmated-${control.id}`;
        const isCheckbox = control.type === "checkbox";
        try {
            const savedValue = sessionStorage.getItem(storageKey);
            if (isCheckbox) {
                control.checked = savedValue === "true" && (control === startMicrophone ? Boolean(Recognition) : canSpeak);
            } else if (control === volume) {
                if (savedValue !== null) volume.value = savedValue;
            } else {
                const savedOption = [...control.options].find(option => option.value === savedValue && !option.disabled);
                if (savedOption) control.value = savedOption.value;
            }
        } catch (error) {
            console.warn(`Could not restore ${control.id} from session storage.`, error);
        }

        control.addEventListener("change", () => {
            try {
                sessionStorage.setItem(storageKey, isCheckbox ? String(control.checked) : control.value);
            } catch (error) {
                console.warn(`Could not save ${control.id} to session storage.`, error);
            }
        });
    }

    volumeValue.value = `${volume.value}%`;

    const getSelectedTopics = () => [...topicPicker.querySelectorAll("input:checked")];
    const getTopicLabel = topic => topic.nextElementSibling.textContent;
    const isEndgame = topic => Boolean(topic.closest("[data-endgame]"));

    const updateTopicSelection = () => {
        const topics = getSelectedTopics();
        topicSelection.textContent = topics.length === 1
            ? getTopicLabel(topics[0])
            : topics.length ? `Выбрано тем: ${topics.length}` : "Выберите темы";
        topicCount.textContent = topics.length;
        startTraining.disabled = topics.length === 0;
    };

    try {
        const storedTopics = sessionStorage.getItem(selectedTopicsStorageKey);
        if (storedTopics !== null) {
            const selectedTopics = JSON.parse(storedTopics);
            if (Array.isArray(selectedTopics) && selectedTopics.every(topic => typeof topic === "string")) {
                for (const input of topicPicker.querySelectorAll('input[name="topic"]')) {
                    input.checked = selectedTopics.includes(input.value);
                }
            }
        }
    } catch (error) {
        console.warn("Could not restore selected topics from session storage.", error);
    }

    let selectedTopics = getSelectedTopics().map(topic => topic.value);

    updateTopicSelection();
    const updateDialogTopicCount = () => {
        const count = getSelectedTopics().length;
        dialogTopicCount.textContent = `(${count})`;
        topicClear.disabled = count === 0;
    };
    const focusTopicClose = () => {
        topicClose.focus();
        topicClose.classList.add("position-dialog__close--programmatic-focus");
    };
    topicPicker.addEventListener("change", updateDialogTopicCount);
    topicClear.addEventListener("click", () => {
        for (const topic of getSelectedTopics()) topic.checked = false;
        updateDialogTopicCount();
        focusTopicClose();
    });
    topicSummary.addEventListener("click", () => {
        updateDialogTopicCount();
        topicPicker.showModal();
        focusTopicClose();
    });
    topicClose.addEventListener("blur", () => {
        topicClose.classList.remove("position-dialog__close--programmatic-focus");
    });
    topicClose.addEventListener("click", () => {
        selectedTopics = getSelectedTopics().map(topic => topic.value);
        updateTopicSelection();
        try {
            sessionStorage.setItem(selectedTopicsStorageKey, JSON.stringify(selectedTopics));
        } catch (error) {
            console.warn("Could not save selected topics to session storage.", error);
        }
        topicPicker.close();
    });
    topicPicker.addEventListener("close", () => {
        for (const input of topicPicker.querySelectorAll('input[name="topic"]')) {
            input.checked = selectedTopics.includes(input.value);
        }
    });
    topicPicker.addEventListener("click", event => {
        if (event.target !== topicPicker) return;

        const { left, right, top, bottom } = topicPicker.getBoundingClientRect();
        const outside = event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
        if (outside) topicPicker.close();
    });
    for (const name of ["color", "mode", "difficulty"]) {
        const help = document.getElementById(`${name}-help`);
        const dialog = document.getElementById(`${name}-dialog`);
        const close = dialog.querySelector(".position-dialog__close");
        help.addEventListener("click", () => {
            dialog.showModal();
            close.focus();
            close.classList.add("position-dialog__close--programmatic-focus");
        });
        close.addEventListener("blur", () => {
            close.classList.remove("position-dialog__close--programmatic-focus");
        });
        dialog.addEventListener("click", event => {
            if (event.target !== dialog) return;

            const { left, right, top, bottom } = dialog.getBoundingClientRect();
            const outside = event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
            if (outside) dialog.close();
        });
    }

    const startRandomExercise = previousExercise => {
        const topics = getSelectedTopics();
        if (topics.length === 0) return;

        const candidates = topics.length > 1 ? topics.filter(topic => topic.value !== previousTopic) : topics;
        const topic = candidates[Math.floor(Math.random() * candidates.length)];
        const trainingPiece = trainingPieces[topic.value];
        const isPieceTraining = Boolean(trainingPiece);
        const createPosition = () => {
            if (isPieceTraining) return generatePieceExercise(trainingPiece.type, trainingPiece.vision);
            const { pieceType, pieceCount } = exerciseOptions[topic.value];
            return generateExercise(pieceType, pieceCount);
        };
        let position = createPosition();
        while (previousExercise && (isPieceTraining
            ? previousExercise.type === position.type && previousExercise.pieceType === position.pieceType
                && previousExercise.whitePieces[0] === position.whitePieces[0]
                && previousExercise.blackKing === position.blackKing && previousExercise.label === position.label
            : position.fen === previousExercise.fen)) position = createPosition();

        previousTopic = topic.value;
        selectedTopic.textContent = trainingPiece?.vision
            ? getTopicLabel(topic)
            : `${isPieceTraining ? "Тренировка" : "Эндшпиль"} — ${getTopicLabel(topic)}`;
        selectedMode.textContent = modeSelect.selectedOptions[0].label;
        botDifficulty = isEndgame(topic) ? "maximum" : difficultySelect.value;
        const difficultyLabel = [...difficultySelect.options].find(option => option.value === botDifficulty).label;
        selectedDifficulty.textContent = `Сложность бота — ${difficultyLabel}`;
        startGame(position);
    };

    settings.addEventListener("submit", event => {
        event.preventDefault();
        startRandomExercise();
    });

    showPosition.addEventListener("click", () => openPosition());

    showBoard.addEventListener("click", () => {
        if (!game) return;
        voice.pause();

        const position = game.getCurrentPosition();
        renderBoard(currentBoard, position);
        boardDialogStatus.textContent = exercise.targets ? "Стартовая позиция"
            : position.checkedKing
            ? `Шах ${position.turn === "w" ? "белому" : "чёрному"} королю`
            : `Ход ${position.turn === "w" ? "белых" : "чёрных"}`;
        boardDialog.showModal();
        boardDialogClose.focus();
        boardDialogClose.classList.add("board-dialog__close--programmatic-focus");
    });

    boardDialogClose.addEventListener("blur", () => {
        boardDialogClose.classList.remove("board-dialog__close--programmatic-focus");
    });

    boardDialog.addEventListener("click", event => {
        if (event.target !== boardDialog) return;

        const { left, right, top, bottom } = boardDialog.getBoundingClientRect();
        const outside = event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
        if (outside && boardDialog.open) boardDialog.close();
    });

    boardDialog.addEventListener("close", () => {
        if (phase === "white" || phase === "bot") focusMoveControl();
    });

    const showSolutionError = message => {
        solutionContent.setAttribute("aria-busy", "false");
        solutionLoader.hidden = true;
        solutionHeading.textContent = "Не удалось найти решение";
        solutionMessage.textContent = message;
        solutionMessage.hidden = false;
        solutionClose.hidden = false;
        solutionClose.focus();
    };

    const revealSolution = moves => {
        startGame(exercise, { preview: false });
        isSolution = true;
        solutionMoveCount = exercise.type === "piece-training" ? moves.length : Math.ceil(moves.length / 2);

        for (const solutionMove of moves) {
            const move = game.playSolutionMove(solutionMove);
            if (!move) throw new Error("Линия решения содержит недопустимый ход.");
            showMove(move);
        }
    };

    showSolution.addEventListener("click", () => {
        if (!exercise || solverWorker) return;
        if (exercise.targets) {
            isSolution = true;
            return finishGame("vision");
        }
        voice.pause();

        const searchStartedAt = performance.now();
        solutionHeading.replaceChildren(document.createTextNode("Бот решает"), solutionDots);
        solutionMessage.hidden = true;
        solutionClose.hidden = true;
        solutionLoader.hidden = false;
        solutionContent.setAttribute("aria-busy", "true");
        solutionDialog.showModal();
        solutionHeading.focus();
        showSolution.disabled = true;

        let worker;
        try {
            worker = new Worker(new URL("./solution-worker.js", import.meta.url), { type: "module" });
        } catch {
            showSolution.disabled = false;
            showSolutionError("Не удалось запустить поиск решения.");
            return;
        }
        solverWorker = worker;

        const finishSearch = () => {
            worker.terminate();
            if (solverWorker === worker) solverWorker = null;
            showSolution.disabled = false;
        };

        worker.addEventListener("message", event => {
            finishSearch();
            const { status, moves } = event.data;
            const remainingDuration = Math.max(0, minimumSolutionDialogDuration - (performance.now() - searchStartedAt));

            setTimeout(() => {
                if (status === "found") {
                    solutionContent.setAttribute("aria-busy", "false");
                    solutionDialog.close();
                    try {
                        revealSolution(moves);
                    } catch (error) {
                        showSolutionError(error.message);
                        solutionDialog.showModal();
                    }
                    return;
                }

                const message = exercise.type === "piece-training"
                    ? "Не удалось найти путь к королю."
                    : status === "not-found"
                    ? "Не удалось подтвердить форсированный мат в пределах глубины поиска."
                    : "Поиск не успел подтвердить форсированный мат. Попробуйте ещё раз.";
                showSolutionError(message);
            }, remainingDuration);
        });

        worker.addEventListener("error", () => {
            finishSearch();
            const remainingDuration = Math.max(0, minimumSolutionDialogDuration - (performance.now() - searchStartedAt));
            setTimeout(() => showSolutionError("Во время поиска произошла ошибка."), remainingDuration);
        });

        worker.postMessage(exercise.type === "piece-training"
            ? { exercise }
            : { fen: exercise.fen, zone: exercise.zone });
    });

    solutionClose.addEventListener("click", () => solutionDialog.close());
    solutionDialog.addEventListener("close", voice.listen);

    const startWithMicrophone = () => {
        if (startMicrophone.checked && !microphone.disabled) voice.toggle();
    };

    positionClose.addEventListener("click", () => {
        if (isInitialPreview) {
            setup.setAttribute("closedby", "any");
        }
        if (setup.open) setup.close();
        if (isInitialPreview) startWithMicrophone();
    });

    positionCancel.addEventListener("click", () => {
        if (!isInitialPreview) return;

        isInitialPreview = false;
        setup.setAttribute("closedby", "any");
        if (setup.open) setup.close();
        returnToSettings(startTraining);
    });

    positionClose.addEventListener("blur", () => {
        positionClose.classList.remove("position-dialog__close--programmatic-focus");
    });

    setup.addEventListener("close", () => {
        isInitialPreview = false;
        // Фокусируем поле после завершения закрытия нативного диалога и возврата фокуса браузером.
        setTimeout(() => {
            if (!setup.open && (phase === "white" || phase === "bot")) focusMoveControl();
        }, 0);
    });

    setup.addEventListener("cancel", event => {
        if (isInitialPreview) event.preventDefault();
    });

    setup.addEventListener("click", event => {
        if (isInitialPreview || event.target !== setup) return;

        const { left, right, top, bottom } = setup.getBoundingClientRect();
        const outside = event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
        if (outside) setup.close();
    });

    back.addEventListener("click", () => returnToSettings(topicSummary));

    const scheduleBotTurn = () => {
        let defense;
        // Search during the existing pause and fall back if the worker misses it.
        botTimer = setTimeout(() => {
            cancelBotTurn();
            const move = defense && game.playSolutionMove(defense);
            showMove(move ?? game.playBot());
        }, 450);

        if (botDifficulty !== "maximum") return;

        try {
            botWorker = new Worker(new URL("./solution-worker.js", import.meta.url), { type: "module" });
        } catch {
            return;
        }

        const worker = botWorker;
        worker.addEventListener("message", event => {
            if (botWorker === worker) defense = event.data.move;
        }, { once: true });
        worker.postMessage({ fen: exercise.fen, zone: exercise.zone, history: game.getMoveHistory() });
    };

    const submitAnswer = answer => {
        const message = checkVisionAnswer(exercise, answer);
        if (!message) return finishGame("vision");
        input.setAttribute("aria-invalid", "true");
        input.classList.add("move-form__input--invalid");
        error.textContent = message;
    };

    const submitMove = (notation, fromVoice = false) => {
        if (phase !== "white") return;

        const move = game.playWhite(notation);

        if (!move) {
            if (fromVoice) {
                promptForMove("Ход невозможен. Указан неверный знак шаха или мата.");
                return;
            }
            error.textContent = notation ? "Недопустимый ход. Проверьте нотацию и границы зоны." : "Введите ход.";
            input.setAttribute("aria-invalid", "true");
            input.classList.add("move-form__input--invalid");
            return;
        }

        voice.pause();
        input.value = "";
        pendingMoves = [];
        clearError();
        showMove(move);
    };

    form.addEventListener("submit", event => {
        event.preventDefault();
        if (phase !== "white") return;
        input.focus();
        if (exercise.targets) return submitAnswer(input.value.trim());
        submitMove(input.value.trim());
    });

    input.addEventListener("input", clearError);
    const restartExercise = () => {
        startGame(exercise, { preview: false });
        startWithMicrophone();
    };
    restart.addEventListener("click", restartExercise);

    const startNextExercise = () => startRandomExercise(exercise);

    next.addEventListener("blur", () => next.classList.remove("game-result__action--programmatic-focus"));
    next.addEventListener("click", startNextExercise);

    // Копируем PGN; если Clipboard API недоступен, показываем текст в запасном поле.
    const copyParty = async () => {
        const completedGame = game;
        const pgn = completedGame.getPgn(result);

        try {
            await navigator.clipboard.writeText(pgn);
            if (game !== completedGame) return;

            copyFallback.hidden = true;
            clearTimeout(copyTimer);
            for (const button of copyButtons) button.classList.add("copy-button--copied");
            copyStatus.textContent = "";
            copyTimer = setTimeout(resetCopyButton, 2200);
        } catch {
            if (game !== completedGame) return;

            clearTimeout(copyTimer);
            resetCopyButton();
            copyStatus.textContent = "Запись можно скопировать из поля ниже.";
            copyFallback.hidden = false;
            pgnField.value = pgn;
            pgnField.select();
            pgnField.focus();
        }
    };

    for (const button of copyButtons) button.addEventListener("click", copyParty);
}

