const pieces = { k: "король", q: "ферзь", r: "ладья", b: "слон", n: "конь", p: "пешка" };
const promotions = { q: "ферзя", r: "ладью", b: "слона", n: "коня" };
const files = { a: "а", b: "бэ", c: "цэ", d: "дэ", e: "е", f: "эф", g: "жэ", h: "аш" };
const ranks = ["", "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь"];
const words = {
    ...Object.fromEntries(Object.entries(pieces).map(([key, value]) => [value, key.toUpperCase()])),
    ...Object.fromEntries(Object.entries(promotions).map(([key, value]) => [value, key.toUpperCase()])),
    ...Object.fromEntries(Object.entries(files).map(([key, value]) => [value, key])),
    ...Object.fromEntries(ranks.slice(1).map((value, index) => [value, String(index + 1)])),
    б: "b", бе: "b", ц: "c", це: "c", д: "d", де: "d", э: "e", ф: "f",
    ж: "g", же: "g", г: "g", гэ: "g", ге: "g", х: "h", ха: "h",
    эй: "a", би: "b", си: "c", ди: "d", и: "e", джи: "g",
    берет: "x", бьет: "x", взятие: "x", взять: "x", шах: "+", мат: "#",
};

function normalize(phrase) {
    const tokens = phrase.toLowerCase().replaceAll("ё", "е")
        .replace(/([а-я])([1-8])/g, "$1 $2")
        .split(/[^a-zа-я0-9+#=]+/)
        .filter(Boolean);
    return tokens
        .map((word, index) => {
            if (word !== "с") return word;
            const next = words[tokens[index + 1]] ?? tokens[index + 1];
            return /^[1-8]$/.test(next) && tokens[index + 2] !== "на" ? "цэ" : word;
        })
        .filter(word => !["с", "из", "на", "в", "поле", "превращение", "превращается", "ход"].includes(word))
        .map(word => words[word] ?? word)
        .join("");
}

export function voiceCommand(phrase) {
    const text = phrase.toLowerCase().replaceAll("ё", "е").replace(/[^а-я ]/g, "").trim().replace(/\s+/g, " ");
    if (text === "сдаться" || text === "сдаюсь" || text === "я сдаюсь") return "resign";
    if (/^(?:отмена|назад|(?:отменить|отмени|вернуть|верни|откатить|откати)(?: (?:последний )?ход)?)$/.test(text)) {
        return "undo";
    }
    if (/^(?:озвучить|озвучь|повторить|повтори|напомнить|напомни|скажи)(?: (?:последний |последние )?ход(?:ы)?)?$/.test(text)) {
        return "repeat";
    }
    return null;
}

export function matchVoiceMove(phrase, moves, pending = [], position) {
    const text = normalize(phrase);
    if (pending.some(move => move.promotion) && /^[QRBN]$/.test(text)) {
        return pending.filter(move => move.promotion === text.toLowerCase());
    }
    if (pending.some(move => !move.promotion) && /^[a-h][1-8]$/.test(text)) {
        const choices = pending.filter(move => move.from === text);
        if (!choices.length) return { reason: "С этого поля нельзя выполнить указанный ход." };
        return choices;
    }

    const match = /^([KQRNBP]?)([a-h][1-8]|[a-h]|[1-8])?(x?)([a-h][1-8])(?:=?([QRBN]))?([+#]?)$/.exec(text);
    if (!match) return null;
    const [, piece, origin, capture, target, promotion, check] = match;
    const matches = moves.filter(move => move.to === target
        && (!piece || piece.toLowerCase() === move.piece)
        && (!origin || move.from.includes(origin))
        && (!capture || move.san.includes("x"))
        && (!promotion || move.promotion === promotion.toLowerCase()));
    // The game validates explicit check and mate markers against the restricted playing area.
    if (!matches.length) {
        const cell = position.cells.find(cell => cell.square === target);
        const sources = position.cells.filter(cell => cell.piece?.color === "w"
            && (!piece || cell.piece.type === piece.toLowerCase()) && (!origin || cell.square.includes(origin)));
        const reason = !cell ? "Поле за пределами игровой зоны."
            : !sources.length ? "В указанной позиции нет такой фигуры."
            : cell.piece?.color === "w" ? "Поле занято вашей фигурой."
            : capture && !cell.piece ? "На этом поле нечего брать."
            : promotion ? "Здесь пешка не может превратиться в указанную фигуру."
            : position.checkedKing ? "Этот ход не спасает короля от шаха."
            : position.explainMove(sources, target);
        return { reason };
    }
    return matches.map(({ from, promotion, san }) => ({ from, promotion, san: san.replace(/[+#]$/, "") + check }));
}

function saySquare(square) {
    return [...square].map(char => files[char] ?? ranks[char]).join(" ");
}

export function describeMove(move) {
    const [, origin, capture, target, promotion, check] =
        /^[KQRBN]?([a-h][1-8]|[a-h]|[1-8])?(x?)([a-h][1-8])(?:=([QRBN]))?([+#]?)$/.exec(move.notation);
    return [
        pieces[move.piece],
        origin && "с " + saySquare(origin),
        capture && "берёт",
        saySquare(target),
        promotion && "превращение в " + promotions[promotion.toLowerCase()],
        check === "#" ? "мат" : check === "+" ? "шах" : "",
    ].filter(Boolean).join(" ");
}

export const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
export const canSpeak = Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);

export function createVoiceWave(canvas) {
    const drawing = canvas.getContext("2d");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const samples = new Float32Array(512);
    let stream;
    let audio;
    let input;
    let analyser;
    let frame;
    let requesting = false;
    let speaking = false;
    let level = 0;

    function release() {
        input?.disconnect();
        stream?.getTracks().forEach(track => track.stop());
        stream = input = analyser = null;
    }

    function enable() {
        if (!drawing || !window.AudioContext || !navigator.mediaDevices?.getUserMedia) return;
        // Unlock Web Audio directly from the microphone button's user gesture.
        try {
            audio = new AudioContext();
            if (audio.state !== "running") audio.resume().catch(() => release());
        } catch {
            audio = null;
        }
    }

    async function measure() {
        if (requesting || !audio) return;
        requesting = true;
        try {
            const source = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (canvas.hidden || stream || !audio) {
                source.getTracks().forEach(track => track.stop());
                return;
            }
            stream = source;
            analyser = audio.createAnalyser();
            analyser.fftSize = samples.length;
            input = audio.createMediaStreamSource(stream);
            input.connect(analyser);
        } catch {
            // Speech recognition can still drive the indicator without a separate audio stream.
            release();
        } finally {
            requesting = false;
        }
    }

    function draw(time) {
        let target = speaking ? 0.5 + 0.18 * Math.sin(time / 135) + 0.12 * Math.cos(time / 79) : 0;
        if (analyser && audio.state === "running") {
            analyser.getFloatTimeDomainData(samples);
            let energy = 0;
            for (const sample of samples) energy += sample * sample;
            const rms = Math.sqrt(energy / samples.length);
            target = Math.max(0, Math.min(1, (20 * Math.log10(rms) + 55) / 48));
        }
        level += (target - level) * (target > level ? 0.4 : 0.12);
        const phase = reducedMotion.matches ? 0 : time / 220;
        const amplitude = reducedMotion.matches ? level * 0.7 : level;
        drawing.clearRect(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < 32; i++) {
            const envelope = Math.sin(Math.PI * (i + 0.5) / 32);
            const ripple = 0.5 + 0.25 * Math.sin(i * 0.55 - phase) + 0.25 * Math.cos(i * 0.31 + phase * 1.4);
            const height = 5 + envelope * (7 + 44 * amplitude) * (0.25 + 0.75 * ripple);
            drawing.beginPath();
            drawing.roundRect(i * 10 + 2, (canvas.height - height) / 2, 6, height, 3);
            drawing.fill();
        }
        frame = requestAnimationFrame(draw);
    }

    return {
        enable,
        disable() {
            release();
            audio?.close();
            audio = null;
        },
        setListening(listening) {
            canvas.hidden = !listening;
            if (!listening) {
                cancelAnimationFrame(frame);
                release();
                level = 0;
                return;
            }
            if (!drawing) return;
            drawing.fillStyle = getComputedStyle(canvas).color;
            frame = requestAnimationFrame(draw);
            measure();
        },
        setSpeaking(active) {
            speaking = active;
        },
    };
}

export function createVoice({ canListen, getVolume, onPhrase, onSpeechStart, onStatus, onError, onListening, onSpeaking }) {
    let enabled = false;
    let recognition;
    const queue = [];
    let speechTimer;
    let prompt = "";

    function pause() {
        const current = recognition;
        if (!current) return;
        recognition = null;
        onSpeaking(false);
        onListening(false);
        current.abort();
    }

    function stop() {
        enabled = false;
        pause();
        onStatus(false, "");
    }

    function listen() {
        if (!enabled || recognition || (speechTimer && !prompt) || !canListen()) return;
        const current = new Recognition();
        const spokenPrompt = prompt.toLowerCase().replace(/[^а-яё ]/g, "");
        recognition = current;
        current.lang = "ru-RU";
        current.interimResults = true;
        current.maxAlternatives = 5;
        current.onstart = () => {
            if (recognition !== current) return;
            onStatus(true, "Слушаю…");
            onListening(true);
        };
        current.onspeechstart = () => {
            if (recognition === current) onSpeaking(true);
        };
        current.onspeechend = () => {
            if (recognition === current) onSpeaking(false);
        };
        current.onresult = event => {
            const result = event.results[0];
            if (recognition !== current || !result?.length) return;
            const phrase = result[0].transcript.trim().toLowerCase();
            if (!phrase) return;
            const startsMove = voiceCommand(phrase) || /^(?:[KQRNBP]|[a-h][1-8])/.test(normalize(phrase));
            if (spokenPrompt.includes(phrase.replace(/[^а-яё ]/g, "")) && /[а-яё]/.test(phrase)) return;
            if ((prompt || !result.isFinal) && !startsMove) return;
            if (prompt) cancelSpeech();
            onSpeechStart();
            if (!result.isFinal) return;
            const phrases = Array.from(result, item => item.transcript);
            pause();
            onPhrase(phrases);
            listen();
        };
        current.onerror = event => {
            if (recognition !== current) return;
            if (event.error === "no-speech") return;
            stop();
            onError(event.error === "not-allowed" || event.error === "service-not-allowed"
                ? "Разрешите доступ к микрофону в браузере или введите ход с клавиатуры."
                : "Распознавание недоступно. Попробуйте снова или введите ход с клавиатуры.");
        };
        current.onend = () => {
            if (recognition !== current) return;
            recognition = null;
            onSpeaking(false);
            onListening(false);
            listen();
        };
        try {
            current.start();
        } catch {
            stop();
            onError("Не удалось включить микрофон. Попробуйте снова или введите ход с клавиатуры.");
        }
    }

    function playNext() {
        const text = queue.shift();
        if (!text) {
            listen();
            return;
        }

        const finish = failed => {
            if (speechTimer !== timer) return;
            clearTimeout(speechTimer);
            speechTimer = null;
            prompt = "";
            if (failed) onError("Не удалось озвучить ход. Проверьте наличие русского голоса.");
            playNext();
        };
        // Some browsers omit both end and error when the speech service stalls.
        const timer = setTimeout(() => {
            speechSynthesis.cancel();
            finish(true);
        }, 8000);
        speechTimer = timer;
        try {
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = "ru-RU";
            utterance.rate = 1.15;
            utterance.volume = getVolume();
            utterance.voice = speechSynthesis.getVoices().find(voice => voice.lang.startsWith("ru")) ?? null;
            utterance.onend = () => finish(false);
            utterance.onerror = () => finish(true);
            speechSynthesis.speak(utterance);
        } catch {
            finish(true);
        }
    }

    function cancelSpeech() {
        if (!speechTimer) return;
        queue.length = 0;
        clearTimeout(speechTimer);
        speechTimer = null;
        prompt = "";
        speechSynthesis.cancel();
        listen();
    }

    return {
        listen, pause, stop, cancelSpeech,
        speakPrompt(text) {
            if (!getVolume() || speechTimer) return;
            prompt = text;
            queue.push(text);
            playNext();
        },
        speak(text) {
            if (!getVolume()) return;
            pause();
            queue.push(text);
            if (!speechTimer) playNext();
        },
        toggle() {
            if (enabled) return stop();
            enabled = true;
            onStatus(true, "Включаю микрофон…");
            listen();
        },
        reset() {
            stop();
            cancelSpeech();
        },
    };
}
