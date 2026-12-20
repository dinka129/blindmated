import { findDefense, solveMate } from "./solver.js";
import { solvePieceExercise } from "./game.js";

self.addEventListener("message", event => {
    try {
        const { fen, zone, history, exercise } = event.data;
        const result = exercise ? solvePieceExercise(exercise)
            : history === undefined ? solveMate(fen, zone) : findDefense(fen, zone, history);
        self.postMessage(result);
    } catch (error) {
        self.postMessage({ status: "error", message: error.message });
    }
});
