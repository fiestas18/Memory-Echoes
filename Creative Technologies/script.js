const eingabe = document.querySelector("#eingabe");
const playButton = document.querySelector("#play");
const clearButton = document.querySelector("#clear");
const sampleButton = document.querySelector("#sample");
const stats = document.querySelector("#stats");
const moodLabel = document.querySelector("#mood");
const keyLabel = document.querySelector("#key");
const palette = document.querySelector("#palette");
const score = document.querySelector("#score");
const clock = document.querySelector("#clock");
const questionPrompt = document.querySelector("#questionPrompt");
const deleteDialog = document.querySelector("#deleteDialog");
const cancelDelete = document.querySelector("#cancelDelete");
const confirmDelete = document.querySelector("#confirmDelete");

//Fragen, die im Desktop-Modus gezeigt werden.
const reflectionQuestions = [
    "Was ist heute passiert?", "Was habe ich gefühlt?", "Was brauche ich gerade?", "Was möchte ich loslassen?", "Was war heute wichtig?", "Was hat mich bewegt?", "Was gibt mir Kraft?", "Was nimmt mir Energie?", "Was will ich ändern?", "Was tut mir gut?"
];

//Wortlisten für die einfache Gefühlserkennung.
const dictionaries = {
    warm: ["liebe", "umarmung", "lachen", "glucklich", "sonne", "zuhause", "ruhe", "ruhig", "beruhigt", "danke", "dankbar", "schon", "leicht", "tanzen", "geschafft", "freude", "gutgetan"],
    blue: ["weinte", "weinen", "traurig", "allein", "einsam", "vermisse", "angst", "sorge", "verlor", "mude", "erschopft", "nacht", "stille", "hart", "schwer", "weit"],
    spark: ["rannte", "rennen", "schnell", "schrie", "party", "nervos", "aufgeregt", "uberraschung", "neu", "reise", "getraut", "feuer", "idee", "mut", "wach"],
    stable: ["familie", "arbeit", "weg", "essen", "regen", "baum", "erde", "atmete", "atmen", "langsam", "tisch", "zimmer", "ordnung", "sicher", "klar"]
};

//Mehrwort-Signale geben dem Text mehr Bedeutung als einzelne Schlüsselwörter.
const phraseSignals = [
    { tone: "blue", phrases: ["ich habe angst", "ich hatte angst", "ich bin traurig", "ich fuhle mich allein", "ich fuhlte mich allein", "ich kann nicht mehr", "alles ist schwer"], weight: 2.4 },
    { tone: "warm", phrases: ["ich bin dankbar", "ich war dankbar", "ich wurde ruhig", "ich brauche ruhe", "es tat mir gut", "hat mir gutgetan", "ich fuhle mich ruhig"], weight: 2.2 },
    { tone: "spark", phrases: ["ich habe eine idee", "ich hatte eine idee", "ich will anfangen", "ich habe mich getraut", "ich war nervos", "ich war aufgeregt"], weight: 2 },
    { tone: "stable", phrases: ["ich habe geatmet", "ich atmete langsam", "ich habe aufgeraumt", "ich dachte an meine familie", "ich fuhle mich sicher", "ich brauche halt"], weight: 2 }
];

//Diese Wörter verändern das Gewicht der direkt folgenden Gefühlstreffer.
const intensifiers = ["sehr", "total", "richtig", "wirklich", "extrem", "mega", "voll"];
const reducers = ["bisschen", "etwas", "leicht", "kaum"];
const negations = ["nicht", "kein", "keine", "nie"];


//Jede Stimmung hat Name, Tonart, Tonleiter und Grundfarbe.
const moods = [
    { id: "warm", name: "Ruhig", key: "F-Dur", scale: [0, 2, 4, 7, 9], hue: 42 },
    { id: "blue", name: "Traurig / Angst", key: "D-Moll", scale: [0, 3, 5, 7, 10], hue: 218 },
    { id: "spark", name: "Energie", key: "A-Dur", scale: [0, 2, 4, 7, 11], hue: 12 },
    { id: "stable", name: "Stabil", key: "C-Dur", scale: [0, 2, 5, 7, 9], hue: 148 }
];

let audioContext;
let timerIds = [];
let isPlaying = false;

//Klein schreiben und Umlaute vereinfachen.
function normalize(text) {
    return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

//Erzeugt aus Text eine stabile Zahl, damit gleiche Texte ähnlich reagieren.
function hashText(text) {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
    }
    return Math.abs(hash >>> 0);
}

//Analysiert den Eintrag: Wörter zählen, Gefühle erkennen, Energie und Tempo berechnen.
function analyze() {
    const raw = eingabe.value.trim();
    const text = normalize(raw);
    const words = text.match(/[\p{L}0-9]+/gu) || [];
    const counts = Object.fromEntries(Object.keys(dictionaries).map((key) => [key, 0]));

    //Jedes Wort wird mit allen Gefühlslisten verglichen.
    //Wörter direkt davor können den Treffer stärker, schwächer oder negiert machen.
    for (const [index, word] of words.entries()) {
        const previousWords = words.slice(Math.max(0, index - 2), index);
        const hasIntensifier = previousWords.some((item) => intensifiers.includes(item));
        const hasReducer = previousWords.some((item) => reducers.includes(item));
        const hasNegation = previousWords.some((item) => negations.includes(item));
        const weight = hasNegation ? 0.2 : hasIntensifier ? 1.8 : hasReducer ? 0.55 : 1;

        for (const [tone, list] of Object.entries(dictionaries)) {
            if (list.some((needle) => word.includes(needle))) counts[tone] += weight;
        }
    }

    //Ganze Phrasen wie "ich habe Angst" zählen stärker.
    for (const signal of phraseSignals) {
        for (const phrase of signal.phrases) {
            if (text.includes(phrase)) counts[signal.tone] += signal.weight;
        }
    }

    const punctuation = (raw.match(/[!?]/g) || []).length;
    const energy = Math.min(1, (words.length / 90) + (punctuation * 0.08) + (counts.spark * 0.09));
    const density = Math.min(1, words.length / 130);
    const dominant = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    const mood = moods.find((item) => item.id === dominant) || moods[0];

    //Die Prozente bleiben intern.
    const totalFeelings = Object.values(counts).reduce((sum, value) => sum + value, 0);
    const mix = moods.map((item) => ({
        ...item,
        count: counts[item.id],
        percent: totalFeelings ? Math.round((counts[item.id] / totalFeelings) * 100) : 0
    }));
    const seed = hashText(raw || "sinnestagebuch");
    const bpm = Math.round(68 + energy * 72 + (seed % 9));
    const hueShift = (seed % 34) - 17;

    return { raw, words, mix, energy, density, dominant, mood, seed, bpm, hue: mood.hue + hueShift };
}

function makeColor(hue, saturation, lightness) {
    return `hsl(${Math.round((hue + 360) % 360)} ${Math.round(saturation)}% ${Math.round(lightness)}%)`;
}

//Malt die Oberfläche neu.
function render() {
    const data = analyze();
    const count = data.words.length;
    const sat = 48 + data.energy * 32;
    const light = 50 + (1 - data.density) * 13;

    //Mehrere erkannte Gefühle fließen unsichtbar in die Farbmischung ein.
    const blendedHue = data.mix.reduce((sum, item) => sum + item.hue * (item.percent / 100), 0) || data.hue;
    const colors = [
        makeColor(blendedHue, sat, light),
        makeColor(blendedHue + 88, sat - 4, light - 4),
        makeColor(blendedHue + 174, sat - 12, light + 2),
        makeColor(blendedHue + 252, sat - 8, light - 8)
    ];

    document.documentElement.style.setProperty("--a", colors[0]);
    document.documentElement.style.setProperty("--b", colors[1]);
    document.documentElement.style.setProperty("--c", colors[2]);
    document.documentElement.style.setProperty("--d", colors[3]);

    //Textanzeigen aktualisieren.
    moodLabel.textContent = data.raw ? data.mood.name : "Helles Neutral";
    keyLabel.textContent = `${data.mood.key} · ${data.bpm} bpm`;
    stats.textContent = `${count} ${count === 1 ? "Wort" : "Wörter"}`;
    clock.textContent = data.raw ? "Text übersetzt" : "wartet auf deinen Text";

    //Palette und Rhythmus-Balken aus dem aktuellen Text neu bauen.
    palette.innerHTML = colors.map((color) => `<div class="swatch" style="background:${color}"></div>`).join("");
    score.innerHTML = Array.from({ length: 16 }, (_, index) => {
        const h = 18 + ((data.seed >> (index % 12)) & 31) + data.energy * 36;
        return `<div class="bar" style="height:${h}px"></div>`;
    }).join("");
}

function stopSound() {
    timerIds.forEach((id) => clearTimeout(id));
    timerIds = [];
    isPlaying = false;
    document.body.classList.remove("playing");
    playButton.textContent = "Anhören";
}

//Löscht den Text und setzt Visualisierung und Klang zurück.
function clearEntry() {
    eingabe.value = "";
    stopSound();
    render();
    eingabe.focus();
}

//Öffnet und schließt den eigenen Löschdialog.
function openDeleteDialog() {
    deleteDialog.classList.add("open");
    confirmDelete.focus();
}

function closeDeleteDialog() {
    deleteDialog.classList.remove("open");
    eingabe.focus();
}

//Wandelt Halbtonschritte in echte Frequenzen um.
function noteToFrequency(root, semitone) {
    return root * Math.pow(2, semitone / 12);
}

//Kleine Lautstärke-Hüllkurve, damit Töne weich ein- und ausklingen.
function envelope(gain, time, peak, sustain, release) {
    gain.gain.cancelScheduledValues(time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peak, time + 0.018);
    gain.gain.exponentialRampToValueAtTime(sustain, time + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + release);
}

//Spielt einen einzelnen Ton über die Web-Audio-API.
function playTone(frequency, time, duration, type, volume, destination) {
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, time);
    envelope(gain, time, volume, volume * 0.24, duration);
    osc.connect(gain).connect(destination);
    osc.start(time);
    osc.stop(time + duration + 0.05);
}

function playNoise(time, duration, volume, destination) {
    const bufferSize = audioContext.sampleRate * duration;
    const buffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
        samples[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const source = audioContext.createBufferSource();
    const filter = audioContext.createBiquadFilter();
    const gain = audioContext.createGain();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(900, time);
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    source.buffer = buffer;
    source.connect(filter).connect(gain).connect(destination);
    source.start(time);
}

//Startet oder stoppt das generierte Klangstück.
async function playSound() {
    if (isPlaying) {
        stopSound();
        return;
    }

    audioContext = audioContext || new AudioContext();
    if (audioContext.state === "suspended") await audioContext.resume();

    const data = analyze();
    const master = audioContext.createGain();
    const delay = audioContext.createDelay();
    const feedback = audioContext.createGain();
    const wash = audioContext.createBiquadFilter();
    master.gain.value = 0.62;
    delay.delayTime.value = 0.24 + data.energy * 0.16;
    feedback.gain.value = 0.24;
    wash.type = "lowpass";
    wash.frequency.value = 1800 + data.energy * 1300;
    master.connect(audioContext.destination);
    master.connect(delay);
    delay.connect(feedback).connect(delay);
    delay.connect(wash).connect(audioContext.destination);

    const root = data.dominant === "blue" ? 146.83 : data.dominant === "stable" ? 130.81 : 220;
    const beat = 60 / data.bpm;
    const now = audioContext.currentTime + 0.08;

    const steps = 40;

    isPlaying = true;
    document.body.classList.add("playing");
    playButton.textContent = "Stoppen";

    //Aus Wörtern entstehen Noten: jedes Wort beeinflusst Tonhöhe und Rhythmus.
    for (let i = 0; i < steps; i += 1) {
        const wordValue = data.words[i % Math.max(1, data.words.length)] || "ki";
        const localSeed = hashText(wordValue + i + data.seed);
        const degree = data.mood.scale[localSeed % data.mood.scale.length];
        const octave = (localSeed % 3) * 12;
        const time = now + i * beat * 0.5;
        playTone(noteToFrequency(root, degree + octave), time, 0.7, "sine", 0.08 + data.energy * 0.04, master);
        if (i % 2 === 0) playTone(noteToFrequency(root / 2, degree), time, 1.2, "triangle", 0.06, master);
        if (i % 4 === 0) playNoise(time, 0.28, 0.035 + data.density * 0.025, master);
    }

    const total = (steps * beat * 0.5 + 1.4) * 1000;
    timerIds.push(setTimeout(stopSound, total));
}

//Bedienlogik für Textfeld, Musik, Löschen, Dialog und Beispieltext.
eingabe.addEventListener("input", render);
playButton.addEventListener("click", playSound);
clearButton.addEventListener("click", () => {
    const data = analyze();

    //Ab mehr als 15 Wörtern bekommt man die Meldung.
    if (data.words.length > 15) {
        openDeleteDialog();
        return;
    }

    clearEntry();
});
cancelDelete.addEventListener("click", closeDeleteDialog);
confirmDelete.addEventListener("click", () => {
    deleteDialog.classList.remove("open");
    clearEntry();
});
deleteDialog.addEventListener("click", (event) => {
    if (event.target === deleteDialog) closeDeleteDialog();
});
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && deleteDialog.classList.contains("open")) closeDeleteDialog();
});
sampleButton.addEventListener("click", () => {
    eingabe.value = "Heute bin ich nach einem seltsamen Tag spazieren gegangen. Ich hatte Angst, aber ich sah die Sonne zwischen den Gebäuden und wurde plötzlich ruhig. Ich dachte an meine Familie, atmete langsam und spürte eine neue Idee.";
    render();
    eingabe.focus();
});

//Reflexionsfragen 
let questionIndex = 0;
setInterval(() => {
    questionPrompt.classList.add("fading");
    setTimeout(() => {
        questionIndex = (questionIndex + 1) % reflectionQuestions.length;
        questionPrompt.textContent = reflectionQuestions[questionIndex];
        questionPrompt.classList.remove("fading");
    }, 540);
}, 4200);

render();