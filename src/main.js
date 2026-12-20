import "./styles/main.scss";
import { setupTheme } from "./theme.js";
import { setupTraining } from "./training.js";

setupTheme();
setupTraining();

function setupScrollReveal() {
    if (!("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
            if (!isIntersecting) continue;

            target.classList.add("block-reveal--visible");
            observer.unobserve(target);
        }
    });

    document.querySelectorAll(".block-reveal--on-scroll").forEach(block => {
        observer.observe(block);
    });
}

setupScrollReveal();
