
const DAYS = ["ПН", "ВТ", "СР", "ЧТ", "ПТ"];

const STORAGE_KEY = "superScheduleData_v2";
const OLD_STORAGE_KEY = "superScheduleData";
const BREAKS_KEY = "superScheduleBreaks";
const THEME_KEY = "superScheduleTheme";

const DEFAULT_BREAKS = {
    short: 5,
    long: 15
};

function createDefaultDay() {
    return [
        { name: "Математика", start: "08:15", end: "08:55", breakAfter: 5, type: "lesson" },
        { name: "Русский язык", start: "09:00", end: "09:40", breakAfter: 5, type: "lesson" },
        { name: "История", start: "09:45", end: "10:25", breakAfter: 5, type: "lesson" },
        { name: "Физика", start: "10:30", end: "11:10", breakAfter: 15, type: "lesson" },
        { name: "Химия", start: "11:25", end: "12:05", breakAfter: 0, type: "lesson" }
    ];
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function toSeconds(time) {
    const [h, m] = time.split(":").map(Number);
    return h * 3600 + m * 60;
}

function clockFromSeconds(seconds) {
    const total = ((seconds % 86400) + 86400) % 86400;
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);

    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function formatTime(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;

    if (h > 0) {
        return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }

    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function migrateDay(day) {
    if (!Array.isArray(day)) return createDefaultDay();

    return day.map((item, index) => {
        let breakAfter = item.breakAfter;

        if (breakAfter === undefined) {
            if (day[index + 1]) {
                breakAfter = Math.max(
                    0,
                    (toSeconds(day[index + 1].start) - toSeconds(item.end)) / 60
                );
            } else {
                breakAfter = 0;
            }
        }

        return {
            name: item.name || "Новый предмет",
            start: item.start || "08:15",
            end: item.end || "08:55",
            breakAfter: Number(breakAfter) || 0,
            type: item.type === "class" ? "class" : "lesson"
        };
    });
}

// ЗАГРУЗКА ОТДЕЛЬНЫХ РАСПИСАНИЙ

function loadData() {
    try {
        const current = JSON.parse(localStorage.getItem(STORAGE_KEY));

        // Новая структура: отдельное расписание для каждого дня
        if (
            current &&
            current.version === 2 &&
            current.days &&
            DAYS.every((_, i) => Array.isArray(current.days[i + 1]))
        ) {
            return DAYS.map((_, i) =>
                migrateDay(clone(current.days[i + 1]))
            );
        }

        // Старый формат: пять отдельных массивов
        if (
            Array.isArray(current) &&
            current.length === 5 &&
            current.every(day => Array.isArray(day))
        ) {
            return current.map(day => migrateDay(clone(day)));
        }
    } catch (error) {
        console.warn("Ошибка загрузки нового расписания:", error);
    }

    // Перенос старого расписания
    try {
        const old = JSON.parse(localStorage.getItem(OLD_STORAGE_KEY));

        if (Array.isArray(old) && old.length > 0) {
            if (old.every(day => Array.isArray(day))) {
                if (old.length === 5) {
                    return old.map(day => migrateDay(clone(day)));
                }
            } else if (old.every(item => item && typeof item === "object")) {
                const oldSchedule = migrateDay(old);

                // Копируем старое расписание независимо для каждого дня
                return DAYS.map(() => clone(oldSchedule));
            }
        }
    } catch (error) {
        console.warn("Ошибка переноса старого расписания:", error);
    }

    return DAYS.map(() => createDefaultDay());
}

function saveSchedules() {
    const data = {
        version: 2,
        days: {}
    };

    schedules.forEach((day, index) => {
        data.days[index + 1] = clone(day);
    });

    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function loadBreaks() {
    try {
        const saved = JSON.parse(localStorage.getItem(BREAKS_KEY));

        return {
            short: Number(saved?.short) || DEFAULT_BREAKS.short,
            long: Number(saved?.long) || DEFAULT_BREAKS.long
        };
    } catch {
        return { ...DEFAULT_BREAKS };
    }
}

let schedules = loadData();
let breaks = loadBreaks();

const $ = id => document.getElementById(id);

function getSchedule() {
    return schedules[selectedDay - 1];
}

// ТЕМЫ

function applyTheme(isDark) {
    document.body.classList.toggle("dark-theme", isDark);

    const toggle = $("themeToggle");
    if (toggle) toggle.checked = isDark;

    const metaTheme = document.querySelector('meta[name="theme-color"]');

    if (metaTheme) {
        metaTheme.content = isDark ? "#101923" : "#58B6E8";
    }
}

function loadTheme() {
    const savedTheme = localStorage.getItem(THEME_KEY);
    applyTheme(savedTheme === "dark");
}

function initThemeToggle() {
    const toggle = $("themeToggle");
    if (!toggle) return;

    toggle.addEventListener("change", () => {
        const isDark = toggle.checked;

        localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
        applyTheme(isDark);
    });
}

// АВТОВЫБОР ДНЯ

function getTodayDay() {
    const day = new Date().getDay();
    return day >= 1 && day <= 5 ? day : 1;
}

let selectedDay = getTodayDay();
let lastAutoDate = new Date().toDateString();

function checkNewDay() {
    const today = new Date().toDateString();

    if (today !== lastAutoDate) {
        lastAutoDate = today;
        selectedDay = getTodayDay();

        renderDays();
        renderLessons();
        updateTimer();
    }
}

function renderDays() {
    document.querySelectorAll(".days button").forEach(button => {
        button.classList.toggle(
            "active",
            Number(button.dataset.day) === selectedDay
        );
    });
}

// ПЕРЕСЧЁТ ВРЕМЕНИ

function recalculateDay(day, startIndex) {
    for (let i = Math.max(1, startIndex); i < day.length; i++) {
        const previous = day[i - 1];

        const duration =
            toSeconds(day[i].end) - toSeconds(day[i].start);

        const newStart =
            toSeconds(previous.end) +
            Number(previous.breakAfter || 0) * 60;

        day[i].start = clockFromSeconds(newStart);
        day[i].end = clockFromSeconds(newStart + duration);
    }
}

// ОТОБРАЖЕНИЕ РАСПИСАНИЯ

function renderLessons() {
    const list = $("lessonList");
    const events = getSchedule();

    list.innerHTML = "";

    if (!events.length) {
        list.textContent = "На этот день событий пока нет.";
        return;
    }

    events.forEach((event, index) => {
        const row = document.createElement("div");
        row.className = "lesson-item";

        const name = document.createElement("strong");
        name.className = "lesson-name";
        name.textContent =
            `${event.type === "class" ? "★ " : ""}${index + 1}. ${event.name}`;

        const time = document.createElement("small");
        time.className = "lesson-time";
        time.textContent = `${event.start} — ${event.end}`;

        row.append(name, time);
        list.appendChild(row);

        if (index < events.length - 1 && event.breakAfter > 0) {
            const breakRow = document.createElement("div");
            breakRow.className = "break-item";
            breakRow.textContent = `☕ Перемена · ${event.breakAfter} мин.`;

            list.appendChild(breakRow);
        }
    });
}

function setProgress(percent) {
    const bar = $("progress");

    if (bar) {
        bar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    }
}

// ТАЙМЕР

function updateTimer() {
    const events = getSchedule();

    const now = new Date();
    const current =
        now.getHours() * 3600 +
        now.getMinutes() * 60 +
        now.getSeconds();

    const currentIndex = events.findIndex(event =>
        current >= toSeconds(event.start) &&
        current < toSeconds(event.end)
    );

    const nextIndex = events.findIndex(event =>
        toSeconds(event.start) > current
    );

    if (currentIndex !== -1) {
        const event = events[currentIndex];

        const start = toSeconds(event.start);
        const end = toSeconds(event.end);
        const remaining = end - current;
        const duration = end - start;

        $("timerLabel").textContent =
            event.type === "class"
                ? "ДО КОНЦА КЛАССНОГО ЧАСА"
                : "ДО КОНЦА УРОКА";

        $("currentLesson").textContent = event.name;
        $("currentTime").textContent = `${event.start} — ${event.end}`;
        $("timer").textContent = formatTime(remaining);

        $("status").textContent =
            event.type === "class"
                ? "Сейчас классный час"
                : "Сейчас идёт урок";

        setProgress(((end - current) / duration) * 100);

        if (currentIndex + 1 < events.length) {
            const next = events[currentIndex + 1];

            $("nextLesson").textContent = next.name;
            $("nextTime").textContent = `${next.start} — ${next.end}`;
        } else {
            $("nextLesson").textContent = "Уроки закончились";
            $("nextTime").textContent = "До завтра!";
        }

    } else if (nextIndex !== -1) {
        const next = events[nextIndex];

        $("timerLabel").textContent = "ДО НАЧАЛА СЛЕДУЮЩЕГО СОБЫТИЯ";
        $("currentLesson").textContent = "Перемена";
        $("currentTime").textContent = "Время отдохнуть";

        $("nextLesson").textContent = next.name;
        $("nextTime").textContent = `${next.start} — ${next.end}`;

        $("timer").textContent = formatTime(
            toSeconds(next.start) - current
        );

        $("status").textContent = "Скоро прозвенит звонок";
        setProgress(0);

    } else {
        $("timerLabel").textContent = "ШКОЛЬНЫЙ ДЕНЬ";
        $("timer").textContent = "00:00";
        $("status").textContent = "На сегодня всё!";

        $("currentLesson").textContent = "Уроки закончились";
        $("currentTime").textContent = "Хорошего отдыха!";
        $("nextLesson").textContent = "До завтра";
        $("nextTime").textContent = "";

        setProgress(0);
    }
}

// ЭКРАН ЗАГРУЗКИ

function showSplash() {
    const style = document.createElement("style");

    style.textContent = `
        #appSplash {
            position: fixed;
            inset: 0;
            z-index: 99999;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            background: var(--bg);
            color: var(--text);
            font-family: Arial, sans-serif;
            transition: opacity .45s ease;
        }

        #appSplash .splash-logo {
            font-size: 30px;
            font-weight: 800;
            letter-spacing: 2px;
        }

        #appSplash .splash-subtitle {
            margin-top: 10px;
            font-size: 12px;
            letter-spacing: 3px;
            opacity: .8;
        }

        #appSplash .splash-loader {
            width: 100px;
            height: 5px;
            margin-top: 35px;
            border-radius: 20px;
            background: var(--glass-border);
            overflow: hidden;
        }

        #appSplash .splash-loader div {
            width: 40%;
            height: 100%;
            background: var(--text);
            border-radius: 20px;
            animation: splashMove 1s infinite ease-in-out;
        }

        @keyframes splashMove {
            from { transform: translateX(-110%); }
            to { transform: translateX(250%); }
        }
    `;

    document.head.appendChild(style);

    const splash = document.createElement("div");
    splash.id = "appSplash";

    splash.innerHTML = `
        <div class="splash-logo">SUPER SCHEDULE</div>
        <div class="splash-subtitle">ТВОЁ ШКОЛЬНОЕ РАСПИСАНИЕ</div>
        <div class="splash-loader"><div></div></div>
    `;

    document.body.appendChild(splash);

    setTimeout(() => {
        splash.style.opacity = "0";

        setTimeout(() => {
            splash.remove();
            style.remove();
        }, 500);
    }, 1100);
}

// РЕДАКТОР

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function renderEditor() {
    const editor = $("editor");
    editor.innerHTML = "";

    const events = getSchedule();

    events.forEach((event, index) => {
        const row = document.createElement("div");
        row.className = "editor-item";

        row.innerHTML = `
            <label>
                ${event.type === "class" ? "Классный час" : (index + 1) + "-й урок"}
                <input type="text" data-field="name"
                    value="${escapeHTML(event.name)}"
                    placeholder="Название">
            </label>

            <label>
                Начало
                <input type="time" data-field="start" value="${event.start}">
            </label>

            <label>
                Конец
                <input type="time" data-field="end" value="${event.end}">
            </label>

            <label>
                Перемена после события (минуты)
                <input type="number" min="0" max="120"
                    data-field="breakAfter" value="${event.breakAfter}">
            </label>

            <button type="button" class="secondary-btn delete-btn">
                Удалить ${event.type === "class" ? "классный час" : "урок"}
            </button>
        `;

        row.querySelectorAll("input").forEach(input => {
            input.addEventListener("change", () => {
                const field = input.dataset.field;

                if (field === "breakAfter") {
                    const value = Number(input.value);

                    if (!Number.isInteger(value) || value < 0 || value > 120) {
                        alert("Перемена должна быть от 0 до 120 минут.");
                        input.value = event.breakAfter;
                        return;
                    }

                    event.breakAfter = value;
                    recalculateDay(events, index + 1);

                    saveSchedules();
                    renderEditor();
                    renderLessons();
                    updateTimer();
                    return;
                }

                if (field === "start" || field === "end") {
                    if (!input.value) return;

                    const oldValue = event[field];
                    event[field] = input.value;

                    if (toSeconds(event.end) <= toSeconds(event.start)) {
                        alert("Время окончания должно быть позже начала.");
                        event[field] = oldValue;
                        renderEditor();
                        return;
                    }

                    recalculateDay(events, index + 1);
                    saveSchedules();
                    renderEditor();
                    renderLessons();
                    updateTimer();
                    return;
                }

                event[field] = input.value.trim() || "Новый предмет";

                saveSchedules();
                renderLessons();
                updateTimer();
            });
        });

        row.querySelector(".delete-btn").addEventListener("click", () => {
            events.splice(index, 1);

            if (index < events.length) {
                recalculateDay(events, index);
            }

            saveSchedules();
            renderEditor();
            renderLessons();
            updateTimer();
        });

        editor.appendChild(row);
    });

    const addClassBtn = document.createElement("button");
    addClassBtn.className = "primary-btn";
    addClassBtn.textContent = "+ Добавить классный час";

    addClassBtn.addEventListener("click", addClassHour);
    editor.appendChild(addClassBtn);
}

// ДОБАВЛЕНИЕ УРОКА

$("addLessonBtn").addEventListener("click", () => {
    const events = getSchedule();

    if (events.filter(event => event.type === "lesson").length >= 7) {
        alert("Максимум 7 уроков!");
        return;
    }

    let start;

    if (events.length === 0) {
        start = 8 * 3600 + 15 * 60;
    } else {
        const previous = events[events.length - 1];

        start =
            toSeconds(previous.end) +
            Number(previous.breakAfter || 0) * 60;
    }

    events.push({
        name: "Новый предмет",
        start: clockFromSeconds(start),
        end: clockFromSeconds(start + 40 * 60),
        breakAfter: breaks.short,
        type: "lesson"
    });

    saveSchedules();
    renderEditor();
    renderLessons();
    updateTimer();
});

// ДОБАВЛЕНИЕ КЛАССНОГО ЧАСА

function addClassHour() {
    const events = getSchedule();

    const firstStart = events.length
        ? toSeconds(events[0].start)
        : 8 * 3600 + 15 * 60;

    const duration = 30 * 60;
    const start = Math.max(0, firstStart - duration - 5 * 60);

    events.unshift({
        name: "Классный час",
        start: clockFromSeconds(start),
        end: clockFromSeconds(start + duration),
        breakAfter: 5,
        type: "class"
    });

    recalculateDay(events, 1);

    saveSchedules();
    renderEditor();
    renderLessons();
    updateTimer();
}

// СОХРАНЕНИЕ

$("saveBtn").addEventListener("click", () => {
    for (const day of schedules) {
        for (const event of day) {
            if (
                !event.name.trim() ||
                !/^\d{2}:\d{2}$/.test(event.start) ||
                !/^\d{2}:\d{2}$/.test(event.end) ||
                toSeconds(event.end) <= toSeconds(event.start) ||
                !Number.isInteger(Number(event.breakAfter)) ||
                event.breakAfter < 0 ||
                event.breakAfter > 120
            ) {
                alert("Проверь названия, время и длительность перемен!");
                return;
            }
        }
    }

    saveSchedules();
    localStorage.setItem(BREAKS_KEY, JSON.stringify(breaks));

    renderLessons();
    updateTimer();

    alert("Расписание сохранено!");
});

// ПЕРЕКЛЮЧЕНИЕ ДНЕЙ

$("days").addEventListener("click", event => {
    const button = event.target.closest("button[data-day]");

    if (!button) return;

    selectedDay = Number(button.dataset.day);

    renderDays();
    renderLessons();
    updateTimer();

    // Если настройки открыты, показываем редактор нового дня
    if (!$("settingsScreen").classList.contains("hidden")) {
        renderEditor();
    }
});

// НАСТРОЙКИ

$("settingsBtn").addEventListener("click", () => {
    $("mainScreen").classList.add("hidden");
    $("settingsScreen").classList.remove("hidden");
    renderEditor();
});

$("backBtn").addEventListener("click", () => {
    $("settingsScreen").classList.add("hidden");
    $("mainScreen").classList.remove("hidden");

    renderLessons();
    updateTimer();
});

// ЗАПУСК

loadTheme();
initThemeToggle();

saveSchedules();

showSplash();
renderDays();
renderLessons();
renderEditor();
updateTimer();

setInterval(() => {
    checkNewDay();
    updateTimer();
}, 1000);
