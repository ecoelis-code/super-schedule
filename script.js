
const DAYS = ["ПН", "ВТ", "СР", "ЧТ", "ПТ"];
const STORAGE_KEY = "superScheduleData";

function createDefaultDay() {
    return [
        { name: "Математика", start: "08:15", end: "08:55" },
        { name: "Русский язык", start: "09:00", end: "09:40" },
        { name: "История", start: "09:45", end: "10:25" },
        { name: "Физика", start: "10:30", end: "11:10" },
        { name: "Химия", start: "11:25", end: "12:05" }
    ];
}

function loadData() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));

        if (
            saved &&
            DAYS.every((_, i) => Array.isArray(saved[i]))
        ) {
            return saved;
        }
    } catch (error) {
        console.warn("Ошибка загрузки расписания:", error);
    }

    return DAYS.map(() => createDefaultDay());
}

let schedules = loadData();

const today = new Date().getDay();
let selectedDay = today >= 1 && today <= 5 ? today : 1;

const $ = id => document.getElementById(id);

function toSeconds(time) {
    const [h, m] = time.split(":").map(Number);
    return h * 3600 + m * 60;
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

function getSchedule() {
    return schedules[selectedDay - 1];
}

function renderDays() {
    document.querySelectorAll(".days button").forEach(button => {
        button.classList.toggle(
            "active",
            Number(button.dataset.day) === selectedDay
        );
    });
}

function renderLessons() {
    const list = $("lessonList");
    const lessons = getSchedule();

    list.innerHTML = "";

    if (!lessons.length) {
        list.textContent = "На этот день уроков пока нет.";
        return;
    }

    lessons.forEach((lesson, index) => {
        const row = document.createElement("div");
        row.className = "lesson-row";

        const name = document.createElement("strong");
        name.textContent = `${index + 1}. ${lesson.name}`;

        const time = document.createElement("small");
        time.textContent = `${lesson.start} — ${lesson.end}`;

        row.append(name, time);
        list.appendChild(row);
    });
}

function setProgress(percent) {
    const bar = $("progress");

    if (bar) {
        bar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    }
}

function updateTimer() {
    const lessons = getSchedule();

    const now = new Date();
    const current =
        now.getHours() * 3600 +
        now.getMinutes() * 60 +
        now.getSeconds();

    const currentIndex = lessons.findIndex(lesson =>
        current >= toSeconds(lesson.start) &&
        current < toSeconds(lesson.end)
    );

    const nextIndex = lessons.findIndex(lesson =>
        toSeconds(lesson.start) > current
    );

    if (currentIndex !== -1) {
        const lesson = lessons[currentIndex];

        const start = toSeconds(lesson.start);
        const end = toSeconds(lesson.end);
        const remaining = end - current;
        const duration = end - start;

        $("timerLabel").textContent = "ДО КОНЦА УРОКА";
        $("currentLesson").textContent = lesson.name;
        $("currentTime").textContent =
            `${lesson.start} — ${lesson.end}`;

        $("timer").textContent = formatTime(remaining);
        $("status").textContent = "Сейчас идёт урок";

        setProgress(((end - current) / duration) * 100);

        if (currentIndex + 1 < lessons.length) {
            const next = lessons[currentIndex + 1];

            $("nextLesson").textContent = next.name;
            $("nextTime").textContent =
                `${next.start} — ${next.end}`;
        } else {
            $("nextLesson").textContent = "Уроки закончились";
            $("nextTime").textContent = "До завтра!";
        }

    } else if (nextIndex !== -1) {
        const next = lessons[nextIndex];

        $("timerLabel").textContent = "ДО НАЧАЛА УРОКА";
        $("currentLesson").textContent = "Перемена";
        $("currentTime").textContent = "Время отдохнуть";

        $("nextLesson").textContent = next.name;
        $("nextTime").textContent =
            `${next.start} — ${next.end}`;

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

    getSchedule().forEach((lesson, index) => {
        const row = document.createElement("div");
        row.className = "editor-row";

        row.innerHTML = `
            <label style="grid-column: 1 / -1">
                ${index + 1}-й урок
                <input type="text" data-field="name"
                    value="${escapeHTML(lesson.name)}"
                    placeholder="Название предмета">
            </label>

            <label>
                Начало
                <input type="time" data-field="start"
                    value="${lesson.start}">
            </label>

            <label>
                Конец
                <input type="time" data-field="end"
                    value="${lesson.end}">
            </label>

            <button type="button" class="delete-btn">
                Удалить урок
            </button>
        `;

        row.querySelectorAll("input").forEach(input => {
            input.addEventListener("change", () => {
                lesson[input.dataset.field] = input.value;
            });
        });

        row.querySelector(".delete-btn").addEventListener("click", () => {
            getSchedule().splice(index, 1);
            renderEditor();
        });

        editor.appendChild(row);
    });
}

$("days").addEventListener("click", event => {
    const button = event.target.closest("button[data-day]");

    if (!button) return;

    selectedDay = Number(button.dataset.day);

    renderDays();
    renderLessons();
    updateTimer();
});

$("settingsBtn").addEventListener("click", () => {
    $("mainScreen").hidden = true;
    $("settingsScreen").hidden = false;
    renderEditor();
});

$("backBtn").addEventListener("click", () => {
    $("settingsScreen").hidden = true;
    $("mainScreen").hidden = false;
    renderLessons();
    updateTimer();
});

$("addLessonBtn").addEventListener("click", () => {
    const lessons = getSchedule();

    if (lessons.length >= 7) {
        alert("Максимум 7 уроков!");
        return;
    }

    lessons.push({
        name: "Новый предмет",
        start: "08:15",
        end: "08:55"
    });

    renderEditor();
});

$("saveBtn").addEventListener("click", () => {
    for (const day of schedules) {
        for (const lesson of day) {
            if (
                !lesson.name.trim() ||
                !/^\d{2}:\d{2}$/.test(lesson.start) ||
                !/^\d{2}:\d{2}$/.test(lesson.end) ||
                toSeconds(lesson.end) <= toSeconds(lesson.start)
            ) {
                alert("Проверь названия и время уроков!");
                return;
            }
        }
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(schedules));

    renderLessons();
    updateTimer();

    alert("Расписание сохранено!");
});

renderDays();
renderLessons();
renderEditor();
updateTimer();

setInterval(updateTimer, 1000);
