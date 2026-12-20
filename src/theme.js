// Управление цветовой темой и сохранение выбора пользователя.
export function setupTheme() {
    const root = document.documentElement;
    const button = document.getElementById("theme");
    const system = matchMedia("(prefers-color-scheme: dark)");
    const storageKey = "blindmated-theme";

    const isDark = () => root.classList.contains("page--dark")
        || (!root.classList.contains("page--light") && system.matches);

    const applyTheme = theme => {
        root.classList.toggle("page--light", theme === "light");
        root.classList.toggle("page--dark", theme === "dark");
    };

    const updateButton = () => {
        const dark = isDark();
        button.setAttribute("aria-pressed", String(dark));
        button.classList.toggle("theme-button--dark", dark);
    };

    // Сначала восстанавливаем ручной выбор; если его нет, используется системная тема.
    try {
        const savedTheme = localStorage.getItem(storageKey);
        if (savedTheme === "dark" || savedTheme === "light") applyTheme(savedTheme);
    } catch {
        // Если хранилище недоступно, остаётся системная цветовая тема.
    }

    button.addEventListener("click", () => {
        const theme = isDark() ? "light" : "dark";
        applyTheme(theme);
        updateButton();

        try {
            localStorage.setItem(storageKey, theme);
        } catch {
            // Выбранная тема продолжает действовать до перезагрузки страницы.
        }
    });

    // При смене системной темы обновляем состояние кнопки, если пользователь не закрепил выбор.
    system.addEventListener("change", updateButton);
    updateButton();
}

