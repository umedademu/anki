import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { createStudyRoutineRun } from "../public/study-routine.js";
import { normalizeSetupPreferences, normalizeStudySession } from "../worker/src/index.js";

const root = path.resolve(import.meta.dirname, "..", "public");
const diagnoseMotion = process.env.ANKI_STREAM_DIAGNOSE === "1";
const diagnosticViewSource = diagnoseMotion ? await readFile(path.join(root, "vocabulary-stream.js"), "utf8") : null;
const off = {
  history: { question: false, answer: false, explanation: false, mnemonic: false },
  vocabulary: { word: false, meaning: false, exampleEnglish: false, exampleJapanese: false },
};
const ratings = ["again", "hard", "good", "easy"];
const words = ["apple", "bright", "create", "demand", "eager", "freedom", "gather", "honest", "improve", "journey", "knowledge", "little"];
const meanings = ["りんご", "明るい", "作る", "要求する", "熱心な", "自由", "集める", "正直な", "改善する", "旅", "知識", "小さい"];
words[1] = "pneumonoultramicroscopicsilicovolcanoconiosis";
words[2] = "antidisestablishmentarianism";
meanings[1] = "非常に細かな粒子を吸い込むことで生じる病気を表す、特に長い英単語の意味。長い説明が複数行に折り返されても、各単語に付いている四つの評価ボタンを画面内に残し、説明の最後の文字までたどり着けることを確認するための試験用の和訳です。最後まで表示。";
meanings[2] = "国教会制度の廃止に反対する立場や考え方を表す言葉。日本語訳がこのように長い文章になり、画面の高さだけでは一度にすべての内容を表示できない場合でも、訳の欄だけを上下に動かして末尾まで読むことができ、他の二つの単語や十二個の評価ボタンが隠れないことを確認します。確認用の末尾。";
const terms = words.map((word, index) => {
  const exampleEnglish = `This is a test example for ${word}.`;
  const exampleJapanese = `表示してはいけない例文${index}`;
  const question = (stage, prompt, answer) => ({
    id: `${stage === "beginner" ? "q" : stage === "reverse" ? "r" : "i"}${index}`,
    stage, type: stage === "beginner" ? "identify" : stage,
    prompt, answer, acceptedAnswers: [], keywords: [answer],
    answerNote: `品詞：試験\n例文：${exampleEnglish}\n和訳：${exampleJapanese}`,
    hideTermUntilAnswer: stage === "reverse",
    speech: {
      question: [{ text: prompt, language: stage === "reverse" ? "ja-JP" : "en-US" }],
      answer: [{ text: answer, language: stage === "reverse" ? "en-US" : "ja-JP" },
        { text: exampleEnglish, language: "en-US" }, { text: exampleJapanese, language: "ja-JP" }],
    },
  });
  return {
    id: `t${index}`, term: word, reading: "品詞：試験", category: "試験", importanceRank: index + 1,
    geography: {}, chronology: { sortYear: index + 1 },
    stages: {
      beginner: [question("beginner", word, meanings[index])],
      reverse: [question("reverse", meanings[index], word)],
      integrated: [question("integrated", exampleEnglish, exampleJapanese)],
    },
  };
});

// /data はこの試験専用の人工問題だけを返す。本番の問題集も保存先も使用しない。
const vocabularyDeck = { id: "deck-1", number: 1, datasetLabel: "試験用英単語", indexPath: "vocabulary/index.json", version: "stream-vocabulary-v1", termCount: terms.length, questionCount: terms.length * 3 };
const historyDeck = { id: "deck-1", number: 1, datasetLabel: "試験用歴史", indexPath: "history/index.json", version: "stream-history-v1", termCount: 1, questionCount: 1 };
const objects = new Map([
  ["index.json", { schemaVersion: 3, version: "stream-test", subjects: [
    { id: "english-vocabulary", title: "英単語", learningType: "vocabulary", defaultDeckId: "deck-1", decks: [vocabularyDeck] },
    { id: "test-history", title: "試験用歴史", learningType: "history", defaultDeckId: "deck-1", decks: [historyDeck] },
  ] }],
  ["vocabulary/index.json", { id: "english-vocabulary", title: "英単語", deckId: "deck-1", version: vocabularyDeck.version,
    learningType: "vocabulary", masteryTarget: 2, availableStages: ["beginner", "reverse", "integrated"], chunks: [{ path: "vocabulary/chunk.json" }] }],
  ["vocabulary/chunk.json", { terms }],
  ["history/index.json", { id: "test-history", title: "試験用歴史", deckId: "deck-1", version: historyDeck.version,
    learningType: "history", masteryTarget: 2, simpleQuestions: true, availableStages: ["beginner"], chunks: [{ path: "history/chunk.json" }] }],
  ["history/chunk.json", { terms: [{ id: "history-term", term: "試験用語", category: "試験", geography: {},
    stages: { beginner: [{ id: "history-question", stage: "beginner", type: "identify", prompt: "試験問題", answer: "試験回答" }], reverse: [], integrated: [] } }] }],
  ["term-images.json", { schemaVersion: 2, assets: [], assignments: [] }],
]);

let settings, records, sessions, activities, answerRequests, failSave;
let holdNextRevision = false, holdNextActivity = false, releaseRevision = null, releaseActivity = null;
let holdNextAnswer = false, releaseAnswer = null;
const routinePlan = [{ id: "vocabulary", subjectId: "english-vocabulary", questionTarget: 8 }, { id: "history", subjectId: "test-history", questionTarget: 1 }];
function reset({ routine = false } = {}) {
  releaseRevision?.(); releaseActivity?.(); releaseAnswer?.(); releaseRevision = null; releaseActivity = null; releaseAnswer = null;
  holdNextRevision = false; holdNextActivity = false; holdNextAnswer = false;
  records = new Map(); sessions = new Map(); activities = new Map(); answerRequests = []; failSave = false;
  settings = {
    autoSpeechEnabled: false, speechParts: off, ratingSoundVolume: 0, shuffleEnabled: false,
    againSeconds: 86400, hardSeconds: 86400, goodSeconds: 86400, easySeconds: 86400,
    studyTimeLimitSeconds: 86400, listeningPauseSeconds: 0, listeningQuestionIntervalSeconds: 0,
    setupPreferences: normalizeSetupPreferences({ routinePlan,
      routineRun: routine ? createStudyRoutineRun(routinePlan, "2026-10-19", "vocabulary-stream-run") : null,
      subjects: {
      "english-vocabulary": { selectedDeckIds: ["deck-1"], vocabularyStreamEnabled: routine, questionLimit: 8, decks: { "deck-1": { questionStyle: "all" } } },
      "test-history": { selectedDeckIds: ["deck-1"] },
    } }),
  };
}
reset();
let speechRequests = 0;
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const reply = (body, status = 200) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
    if (url.pathname.startsWith("/v1/")) {
      const parts = []; for await (const part of req) parts.push(part);
      const body = parts.length ? JSON.parse(Buffer.concat(parts).toString()) : {};
      const dataset = url.searchParams.get("dataset");
      const sessionDataset = body.sessionDatasetVersion ?? dataset;
      if (/speech|rating-sound/.test(url.pathname)) { speechRequests++; reply({ error: "試験中の音声取得は禁止" }, 500); return; }
      if (url.pathname === "/v1/state") {
        reply({ settings, progress: { questions: records.get(dataset) ?? {} }, session: sessions.get(dataset), studyDate: "2026-10-19" }); return;
      }
      if (url.pathname === "/v1/settings") {
        settings = { ...settings, ...body, autoSpeechEnabled: false, speechParts: off, ratingSoundVolume: 0 };
        settings.setupPreferences = normalizeSetupPreferences(settings.setupPreferences);
        reply({ settings }); return;
      }
      if (url.pathname === "/v1/study-routine") {
        settings.setupPreferences = normalizeSetupPreferences({ ...settings.setupPreferences, ...body });
        reply({ setupPreferences: settings.setupPreferences, studyDate: "2026-10-19" }); return;
      }
      if (url.pathname.startsWith("/v1/study-answer/")) {
        answerRequests.push(structuredClone(body));
        if (holdNextRevision && body.reviseActivityId) {
          holdNextRevision = false;
          await new Promise(resolve => { releaseRevision = resolve; });
          releaseRevision = null;
        }
        if (holdNextAnswer && !body.reviseActivityId) {
          holdNextAnswer = false;
          await new Promise(resolve => { releaseAnswer = resolve; });
          releaseAnswer = null;
        }
        if (failSave) { reply({ error: "試験用の保存失敗" }, 503); return; }
        const id = decodeURIComponent(url.pathname.split("/").pop());
        const progress = { ...records.get(dataset) };
        if (body.record == null) delete progress[id]; else progress[id] = structuredClone(body.record);
        records.set(dataset, progress);
        if (body.deleteActivityId) activities.delete(body.deleteActivityId);
        else if (body.reviseActivityId) {
          assert.ok(activities.has(body.reviseActivityId), "修正前の評価記録が存在する");
          activities.set(body.reviseActivityId, { ...activities.get(body.reviseActivityId),
            rating: body.reviseRating !== undefined ? body.reviseRating : body.record.lastRating, questionId: id });
        } else if (body.activity) activities.set(body.activity.eventId, { ...body.activity, questionId: id });
      } else if (url.pathname.startsWith("/v1/study-activity/")) {
        if (holdNextActivity && !url.pathname.endsWith("/undo")) {
          holdNextActivity = false;
          await new Promise(resolve => { releaseActivity = resolve; });
          releaseActivity = null;
        }
        if (failSave) { reply({ error: "試験用の保存失敗" }, 503); return; }
        if (url.pathname.endsWith("/undo")) activities.delete(decodeURIComponent(url.pathname.split("/").at(-2)));
        else if (body.activity) activities.set(body.activity.eventId, { ...body.activity });
      } else if (url.pathname !== "/v1/study-session" && !url.pathname.startsWith("/v1/study-time/")) {
        throw new Error("未対応の試験通信：" + url.pathname);
      }
      if (body.routineRun) settings.setupPreferences = normalizeSetupPreferences({ ...settings.setupPreferences, routineRun: body.routineRun });
      if (url.pathname === "/v1/study-session") {
        if (req.method === "DELETE") sessions.delete(sessionDataset);
        else sessions.set(sessionDataset, normalizeStudySession(body));
      } else if (Object.hasOwn(body, "session")) {
        if (body.session == null) sessions.delete(sessionDataset);
        else sessions.set(sessionDataset, normalizeStudySession(body.session));
      }
      reply({ session: sessions.get(sessionDataset), updatedAt: new Date().toISOString() }); return;
    }
    if (url.pathname === "/config.js") {
      res.setHeader("Content-Type", "text/javascript");
      res.end(`window.ANKI_CONFIG={dataBaseUrl:"/data",progressApiBaseUrl:"http://127.0.0.1:${server.address().port}"};`); return;
    }
    if (url.pathname.startsWith("/data/")) {
      const body = objects.get(url.pathname.slice(6)); reply(body ?? {}, body ? 200 : 404); return;
    }
    const target = path.resolve(root, "." + (url.pathname === "/" ? "/index.html" : url.pathname));
    if (!target.startsWith(root + path.sep)) throw new Error("公開範囲の外");
    res.setHeader("Content-Type", ({ ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" })[path.extname(target)] ?? "text/plain");
    res.end(await readFile(target));
  } catch (error) { res.writeHead(500); res.end(error.message); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const screenshotDirectory = await mkdtemp(path.join(tmpdir(), "anki-vocabulary-stream-"));
  const context = await browser.newContext({ viewport: { width: 812, height: 375 },
    ...(diagnoseMotion ? { recordVideo: { dir: screenshotDirectory, size: { width: 812, height: 375 } } } : {}) });
  context.setDefaultTimeout(15000);
  // 最初のページを開く前から自動読み上げをOFFにし、全ての読み上げ対象・音声再生を止める。
  await context.addInitScript(parts => {
    localStorage.setItem("anki-cloud-access-key:v1", "stream-test-key");
    localStorage.setItem("anki-auto-speech:v1", "false");
    localStorage.setItem("anki-speech-parts:v1", JSON.stringify(parts));
    localStorage.setItem("anki-speech-settings:v1", JSON.stringify({ autoSpeechEnabled: false, speechParts: parts }));
    const forbidden = () => { throw new Error("試験中の音声再生は禁止"); };
    speechSynthesis.cancel(); speechSynthesis.speak = forbidden;
    HTMLMediaElement.prototype.play = forbidden;
    if (window.AudioScheduledSourceNode) AudioScheduledSourceNode.prototype.start = forbidden;
  }, off);
  // 試験サーバー以外へ一切通信しない。特に実際のCloudflareへの書き込みを防ぐ。
  await context.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
  if (diagnoseMotion) await context.route("**/vocabulary-stream.js*", route => route.fulfill({ contentType: "text/javascript", body: diagnosticViewSource }));
  const speech = (await readFile(path.join(root, "speech.js"), "utf8")).replace("export function createSpeechController(", "function unusedSpeechController(");
  await context.route("**/speech.js*", route => route.fulfill({ contentType: "text/javascript", body: speech + `
export function createSpeechController(){
  let paused = false;
  const control = window.__streamSpeechTest = {
    pending: null,
    preparations: [],
    get paused() { return paused; },
    complete() {
      if (paused || !this.pending) return false;
      const done = this.pending; this.pending = null; done(); return true;
    },
  };
  return {
    supported:true, get paused(){return paused;}, currentTarget:null,
    stop(){control.pending = null; paused = false;},
    unlock(options = {}) { control.preparations.push({ reset: options.reset === true, probe: options.probe === true, gesture: navigator.userActivation?.isActive }); },
    release() { control.releases = (control.releases ?? 0) + 1; control.pending = null; paused = false; return false; },
    pause(){paused = true; return true;},
    resume(){if (!paused) return false; paused = false; return true;},
    speak(_segments, callbacks = {}){paused = false; control.pending = callbacks.onComplete ?? callbacks.onEnd ?? null; return true;},
    preload(){return Promise.resolve()}, stage(){return false},
  };
}` }));
  // 評価音は鳴動指示だけを記録し、取得・音声の生成・実際の再生は行わない。
  await context.route("**/rating-sound.js*", route => route.fulfill({ contentType: "text/javascript", body: `
export function createRatingSoundPlayer(){
  const calls = window.__streamRatingSounds = [];
  return {
    play(rating){calls.push(rating); return true;},
    setVolume(value){return value;}, setCustomSound(){return Promise.resolve();},
    clearCustomSound(){return false;}, hasCustomSound(){return false;}, close(){return Promise.resolve();},
    releaseOutput(){ window.__streamRatingReleases = (window.__streamRatingReleases ?? 0) + 1; return Promise.resolve(); },
  };
}` }));
  const page = await context.newPage(), errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const screenshotPath = path.join(screenshotDirectory, "vocabulary-stream-812x375.png");
  const setupScreenshotPath = path.join(screenshotDirectory, "vocabulary-stream-setup-812x375.png");
  const listeningScreenshotPath = path.join(screenshotDirectory, "vocabulary-stream-listening-812x375.png");
  const pastScreenshotPath = path.join(screenshotDirectory, "vocabulary-stream-past-812x375.png");
  const viewports = [{ width: 667, height: 375 }, { width: 812, height: 375 }, { width: 932, height: 430 }, { width: 1366, height: 768 }];
  const rows = () => page.locator("#vocabulary-stream-panel .vocabulary-stream-row");
  const current = () => rows().first();
  const streamToggle = () => page.locator('input#vocabulary-stream-enabled, #vocabulary-stream-enabled input[type="checkbox"][role="switch"]');
  const savedSession = () => sessions.get(vocabularyDeck.version);
  const progress = () => records.get(vocabularyDeck.version) ?? {};
  const ids = () => rows().evaluateAll(nodes => nodes.map(node => node.dataset.questionId));
  async function setup(subject = "english-vocabulary") {
    await page.goto(`${base}/?subject=${subject}&view=setup&deck=deck-1`);
    await page.locator("#setup-panel").waitFor({ state: "visible" });
    await page.waitForFunction(() => !document.querySelector("#start-study").disabled);
  }
  async function ready(id, mode = "memorize") {
    await page.waitForFunction(({ expected, mode }) => {
      const panel = document.querySelector("#vocabulary-stream-panel"), row = panel?.querySelector(".vocabulary-stream-row");
      const action = mode === "listen-answer" ? panel?.querySelector("#vocabulary-stream-toggle") : row?.querySelector("[data-stream-reveal]");
      return panel && !panel.classList.contains("is-hidden") && row?.dataset.questionId === expected && action && !action.disabled;
    }, { expected: id, mode });
  }
  async function start(count = 8, mode = "memorize") {
    await setup(); await page.locator(`input[name="study-mode"][value="${mode}"]`).check(); await streamToggle().check();
    await page.locator("#question-limit").fill(String(count));
    await page.locator("#start-study").click(); await ready("q0", mode);
  }
  async function reveal() {
    await current().locator("[data-stream-reveal]").click();
    await current().locator('[data-stream-rating="good"]').waitFor({ state: "visible" });
    await page.waitForFunction(() => !document.querySelector('.vocabulary-stream-row [data-stream-rating="good"]').disabled);
  }
  async function rate(rating, nextId) {
    await reveal(); await assertSoundClick(current().locator(`[data-stream-rating="${rating}"]`), rating); await ready(nextId);
  }
  async function revise(index, rating) {
    await assertSoundClick(rows().nth(index).locator(`[data-stream-rating="${rating}"]`), rating);
    await page.waitForFunction(({ index, rating }) => {
      const button = document.querySelectorAll(".vocabulary-stream-row")[index]?.querySelector(`[data-stream-rating="${rating}"]`);
      return button && !button.disabled && button.getAttribute("aria-pressed") === "true";
    }, { index, rating });
  }
  async function assertHiddenMeaning(row) {
    const meaning = row.locator(".vocabulary-stream-meaning");
    assert.equal((await meaning.textContent()).trim() === "" || !await meaning.isVisible(), true, "回答前の日本語訳を見せない");
  }
  async function assertFullTextReachable(row, index, viewport) {
    assert.equal(await row.locator(".vocabulary-stream-word").textContent(), words[index]);
    assert.equal(await row.locator(".vocabulary-stream-meaning").textContent(), meanings[index]);
    for (const selector of [".vocabulary-stream-word", ".vocabulary-stream-answer"]) {
      const content = await row.locator(selector).evaluate(container => {
        const text = container.matches(".vocabulary-stream-word") ? container.firstChild : container.querySelector(".vocabulary-stream-meaning").firstChild;
        container.scrollTop = container.scrollHeight;
        const range = document.createRange();
        range.setStart(text, text.textContent.length - 1); range.setEnd(text, text.textContent.length);
        const end = range.getBoundingClientRect(), box = container.getBoundingClientRect();
        const result = { overflow: getComputedStyle(container).overflowY, height: container.clientHeight, scrollHeight: container.scrollHeight,
          endVisible: end.top >= box.top - 2 && end.bottom <= box.bottom + 2 };
        container.scrollTop = 0; return result;
      });
      assert.ok(content.height > 0 && content.endVisible, `${viewport.width}×${viewport.height}で長い単語と訳の末尾まで読める：${selector} ${JSON.stringify(content)}`);
      if (content.scrollHeight > content.height) assert.ok(["auto", "scroll"].includes(content.overflow), "長い本文を上下に動かせる");
    }
  }

  async function saveSetupChange(action, mode, enabled) {
    const saved = page.waitForResponse(response => {
      if (!response.url().includes("/v1/settings") || !response.ok()) return false;
      const subject = response.request().postDataJSON()?.setupPreferences?.subjects?.["english-vocabulary"];
      return subject?.studyMode === mode && subject.vocabularyStreamEnabled === enabled;
    });
    await action(); await saved;
    assert.equal(settings.setupPreferences.subjects["english-vocabulary"].studyMode, mode);
    assert.equal(settings.setupPreferences.subjects["english-vocabulary"].vocabularyStreamEnabled, enabled);
  }
  async function listeningNext(nextId = null) {
    const next = page.locator("#vocabulary-stream-next");
    assert.equal((await next.textContent()).trim(), "次へ", "聞き流しの上部は常に次へと表示する");
    assert.equal(await page.locator("#vocabulary-stream-panel [data-stream-reveal]").count(), 0, "聞き流しに答え表示ボタンを作らない");
    if (!await current().locator(".vocabulary-stream-meaning").isVisible()) {
      assert.equal(await next.isDisabled(), true, "訳の自動表示前は次へを無効にする");
      await finishSpeech();
    }
    await page.waitForFunction(() => !document.querySelector("#vocabulary-stream-next").disabled &&
      !document.querySelector('.vocabulary-stream-row [data-stream-rating="good"]').disabled);
    if (nextId) { await next.click(); await ready(nextId, "listen-answer"); }
  }
  async function finishSpeech() {
    await page.waitForFunction(() => Boolean(window.__streamSpeechTest?.pending));
    assert.equal(await page.evaluate(() => window.__streamSpeechTest.complete()), true, "試験用の完了通知だけで聞き流しを進める");
  }
  async function assertPlayback(paused) {
    await page.waitForFunction(paused => document.querySelector("#vocabulary-stream-toggle")?.textContent.includes(paused ? "再生" : "一時停止"), paused);
  }
  const pausedLabel = () => page.locator("#vocabulary-stream-paused");
  async function assertStreamPaused(paused, message) {
    await page.waitForFunction(paused => document.querySelector("#vocabulary-stream-paused")?.hidden === !paused, paused);
    assert.equal(await pausedLabel().isVisible(), paused, message);
    if (paused) assert.equal((await pausedLabel().textContent()).includes("一時停止中"), true, "一時停止中であることを表示する");
  }
  async function savedWhen(predicate) {
    const deadline = Date.now() + 5000;
    while (!predicate()) {
      assert.ok(Date.now() < deadline, "試験用の保存が完了する");
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }
  async function assertSoundClick(button, rating = null) {
    const sounds = await button.evaluate(node => {
      const before = window.__streamRatingSounds.length;
      node.click();
      return window.__streamRatingSounds.slice(before);
    });
    assert.deepEqual(sounds, rating ? [rating] : [], rating ? "有効な評価は選んだ音の鳴動指示を同期で1回だけ出す" : "無効な評価は音の鳴動指示を出さない");
  }
  async function assertLayout(viewport, listening = false) {
    await page.setViewportSize(viewport);
    await page.waitForFunction(() => !document.querySelector("#vocabulary-stream-panel").getAnimations({ subtree: true })
      .some(animation => animation.playState === "running" || animation.playState === "pending"));
    await page.evaluate(() => window.scrollTo(0, 0));
    const layout = await page.locator("#vocabulary-stream-panel").evaluate(panel => {
      const box = node => {
        const rect = node.getBoundingClientRect(); return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
      };
      return {
        width: innerWidth, height: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth,
        boxes: [...panel.querySelectorAll(".vocabulary-stream-row, [data-stream-rating]")].map(box),
        heading: [...panel.querySelector(".vocabulary-stream-heading").children].map(box),
      };
    });
    assert.equal(layout.boxes.length, 15);
    assert.equal(layout.overflow, false, `${viewport.width}×${viewport.height}で横にはみ出さない`);
    for (const box of layout.boxes) assert.ok(box.width > 0 && box.height > 0 && box.left >= -1 && box.top >= -1 && box.right <= layout.width + 1 && box.bottom <= layout.height + 1,
      `${viewport.width}×${viewport.height}で3行と12ボタンが画面に収まる：${JSON.stringify(box)}`);
    if (listening) {
      assert.equal(layout.heading.length, 5, "聞き流しの見出しと進捗と3つの操作を表示する");
      for (const box of layout.heading) assert.ok(box.width > 0 && box.height > 0 && box.left >= -1 && box.top >= -1 && box.right <= layout.width + 1 && box.bottom <= layout.height + 1,
        `${viewport.width}×${viewport.height}で上部操作を画面内に表示する`);
      for (let i = 0; i < layout.heading.length; i++) for (let j = i + 1; j < layout.heading.length; j++) {
        const a = layout.heading[i], b = layout.heading[j];
        assert.ok(Math.min(a.right, b.right) - Math.max(a.left, b.left) <= 1 || Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) <= 1,
          `${viewport.width}×${viewport.height}で上部の見出し・進捗・操作が重ならない`);
      }
      assert.ok(Math.max(...layout.heading.map(box => box.bottom)) <= layout.boxes[0].top + 1, "上部操作と最新の単語が重ならない");
    }
    await assertFullTextReachable(rows().nth(1), 2, viewport);
    await assertFullTextReachable(rows().nth(2), 1, viewport);
  }
  async function measureMotion(mode, reducedMotion, captureFrames = false) {
    reset(); await page.emulateMedia({ reducedMotion }); await page.setViewportSize({ width: 812, height: 375 }); await start(8, mode);
    if (mode === "memorize") await reveal(); else await listeningNext();
    await page.waitForFunction(() => !document.querySelector("#vocabulary-stream-panel").getAnimations({ subtree: true }).some(animation => animation.playState === "running"));
    if (captureFrames) await page.screenshot({ path: path.join(screenshotDirectory, "motion-before.png") });
    await page.evaluate(mode => {
      const panel = document.querySelector("#vocabulary-stream-panel");
      const originalRow = panel.querySelector('[data-question-id="q0"]');
      let originalAnimation = null;
      const measure = label => {
        const row = panel.querySelector('[data-question-id="q0"]');
        const animations = row.getAnimations();
        if (label === "immediate") originalAnimation = animations[0] ?? null;
        return { label, now: performance.now(), top: row.getBoundingClientRect().top,
          sameNode: row === originalRow, sameAnimation: Boolean(originalAnimation && animations.includes(originalAnimation)),
          transform: getComputedStyle(row).transform, reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
          animations: animations.map(animation => ({ state: animation.playState, currentTime: animation.currentTime, duration: animation.effect.getTiming().duration })) };
      };
      const result = window.__streamMotionDiagnosis = { samples: [measure("before")] };
      const observer = new MutationObserver(() => {
        if (panel.querySelector(".vocabulary-stream-row")?.dataset.questionId !== "q1") return;
        observer.disconnect(); result.samples.push(measure("immediate"));
        for (const delay of [60, 120, 240, 360]) setTimeout(() => {
          result.samples.push(measure(String(delay)));
          // 保存や音声の状態が更新される場合と同じ実操作で再描画を挟む。
          const redraw = delay === 60 ? panel.querySelector(mode === "memorize" ? ".vocabulary-stream-row [data-stream-reveal]" : "#vocabulary-stream-toggle")
            : delay === 120 && mode === "listen-answer" ? panel.querySelector("#vocabulary-stream-toggle") : null;
          if (redraw) {
            const clicked = !redraw.disabled; redraw.click();
            result.samples.push({ ...measure(`after-${delay}-redraw`), redrawTriggered: clicked });
          }
        }, delay);
      });
      observer.observe(panel, { childList: true, subtree: true });
    }, mode);
    if (mode === "memorize") await assertSoundClick(current().locator('[data-stream-rating="good"]'), "good"); else await finishSpeech();
    if (captureFrames) {
      await page.waitForFunction(() => window.__streamMotionDiagnosis.samples.some(sample => sample.label === "60"));
      await page.screenshot({ path: path.join(screenshotDirectory, "motion-middle.png") });
    }
    await page.waitForFunction(() => window.__streamMotionDiagnosis.samples.some(sample => sample.label === "360"));
    if (captureFrames) await page.screenshot({ path: path.join(screenshotDirectory, "motion-after.png") });
    return { mode, preference: reducedMotion, ...(await page.evaluate(() => window.__streamMotionDiagnosis)) };
  }
  function assertMotion(result) {
    const sample = label => result.samples.find(item => item.label === label);
    const before = sample("before"), immediate = sample("immediate"), middle = sample(result.preference === "reduce" ? "60" : "120"), final = sample("360");
    const context = `${result.mode}・${result.preference}`;
    assert.ok(final.top - before.top > 50, `${context}で前の単語が実際に1段下へ移動する`);
    assert.ok(immediate.top < final.top - 10, `${context}で新しい単語の出現直後に終点へ飛ばない`);
    assert.ok(middle.top > before.top + 2 && middle.top < final.top - 2, `${context}で途中の位置が開始位置と終点の両方から変わる`);
    assert.ok(middle.animations.some(animation => animation.state === "running"), `${context}の途中では実際の移動が進行中である`);
    assert.ok(result.samples.every(item => item.sameNode), `${context}で前の単語の行そのものを保持する`);
    const redraw = sample("after-60-redraw");
    assert.ok(redraw?.redrawTriggered && redraw.sameAnimation, `${context}で状態の再描画後も同じ移動を維持する`);
    assert.ok(Math.abs(final.top - sample("240").top) < (result.preference === "reduce" ? 1 : 4), `${context}の移動が終点で止まる`);
  }

  if (diagnoseMotion) {
    const diagnosis = [];
    for (const reducedMotion of ["no-preference", "reduce"]) for (const mode of ["memorize", "listen-answer"]) {
      const result = await measureMotion(mode, reducedMotion, mode === "memorize" && reducedMotion === "no-preference");
      diagnosis.push(result);
      assertMotion(result);
      await page.screenshot({ path: path.join(screenshotDirectory, `motion-${mode}-${reducedMotion}.png`) });
    }
    const jsonPath = path.join(screenshotDirectory, "motion-diagnosis.json");
    await writeFile(jsonPath, JSON.stringify(diagnosis, null, 2));
    console.log(JSON.stringify(diagnosis));
    console.log("動きの計測：" + jsonPath); console.log("動きの動画：" + await page.video().path());
  } else {
  // 暗記・聞き流しの2択を維持し、3語表示は英単語だけに独立した切替として表示する。
  await setup("test-history");
  assert.equal(await streamToggle().isVisible(), false);
  assert.deepEqual(await page.locator('input[name="study-mode"]').evaluateAll(nodes => nodes.map(node => node.value)), ["memorize", "listen-answer"]);
  for (const mode of ["memorize", "listen-answer"]) assert.equal(await page.locator(`input[name="study-mode"][value="${mode}"]`).isVisible(), true);
  await setup(); assert.equal(await streamToggle().isVisible(), true); assert.equal(await streamToggle().getAttribute("role"), "switch");
  await saveSetupChange(() => streamToggle().check(), "memorize", true);
  await saveSetupChange(() => page.locator('input[name="study-mode"][value="listen-answer"]').check(), "listen-answer", true);
  assert.equal(await streamToggle().isChecked(), true, "聞き流しへ切り替えても3語表示の選択を保持する");
  await saveSetupChange(() => streamToggle().uncheck(), "listen-answer", false);
  await saveSetupChange(() => page.locator('input[name="study-mode"][value="memorize"]').check(), "memorize", false);
  assert.equal(await streamToggle().isChecked(), false, "暗記へ切り替えても3語表示OFFを保持する");
  await saveSetupChange(() => streamToggle().check(), "memorize", true);
  await page.screenshot({ path: setupScreenshotPath, fullPage: true });
  await start();
  assert.equal(await rows().count(), 1); assert.deepEqual(await ids(), ["q0"]);
  assert.equal(await current().locator(".vocabulary-stream-word").textContent(), words[0]);
  await assertHiddenMeaning(current());
  for (const rating of ratings) {
    const button = current().locator(`[data-stream-rating="${rating}"]`);
    assert.equal(await button.isDisabled(), true); await assertSoundClick(button);
  }
  assert.equal(savedSession().vocabularyStreamEnabled, true);
  assert.equal(savedSession().tasks.every(task => task.questionId.startsWith("q")), true, "英語から日本語の問題だけを対象にする");
  await reveal();
  assert.equal(await current().locator(".vocabulary-stream-meaning").textContent(), meanings[0]);
  assert.equal((await page.locator("#vocabulary-stream-panel").textContent()).includes("This is a test example"), false);
  assert.equal((await page.locator("#vocabulary-stream-panel").textContent()).includes("表示してはいけない例文"), false);
  await current().locator('[data-stream-rating="good"]').click(); await ready("q1");
  assert.deepEqual(await ids(), ["q1", "q0"]); await assertHiddenMeaning(current());
  await rate("hard", "q2"); assert.deepEqual(await ids(), ["q2", "q1", "q0"]);
  await rate("easy", "q3"); assert.deepEqual(await ids(), ["q3", "q2", "q1"]);
  assert.equal(await page.locator("#vocabulary-stream-panel [data-stream-rating]").count(), 12);
  assert.equal(activities.size, 3);
  assert.equal(answerRequests.every(body => body.studyMode === "memorize"), true, "通常暗記と同じ保存窓口を使う");

  // スマートフォンの横画面とパソコンで3行・12個の評価ボタンを同時に表示する。
  for (const viewport of viewports) {
    await assertLayout(viewport);
    if (viewport.width === 812) await page.screenshot({ path: screenshotPath });
  }

  // 過去の評価を直しても新しい回答として数えず、現在の問題を進めない。
  const beforeCount = savedSession().answeredCount, beforeAttempts = progress().q2.attempts;
  await revise(1, "good");
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]);
  assert.equal(savedSession().answeredCount, beforeCount); assert.equal(progress().q2.attempts, beforeAttempts);
  assert.equal(progress().q2.lastRating, "good"); assert.equal(activities.size, 3);
  assert.equal([...activities.values()].find(activity => activity.questionId === "q2").rating, "good", "保存した過去の評価記録も更新する");
  assert.deepEqual(savedSession().ratingCounts, { again: 0, hard: 1, good: 2, easy: 0 });
  assert.ok(answerRequests.at(-1).reviseActivityId);
  await assertHiddenMeaning(current());

  // 保存失敗時は過去行の選択・件数・進行を変更前へ戻す。
  const beforeSession = structuredClone(savedSession()), beforeRecords = structuredClone(progress()), beforeActivities = structuredClone([...activities]);
  failSave = true;
  await rows().nth(2).locator('[data-stream-rating="again"]').click();
  await page.waitForFunction(() => document.querySelector("#unlock-notice").textContent.includes("保存失敗"));
  await page.waitForFunction(() => !document.querySelectorAll(".vocabulary-stream-row")[2].querySelector('[data-stream-rating="hard"]').disabled);
  assert.equal(await rows().nth(2).locator('[data-stream-rating="hard"]').getAttribute("aria-pressed"), "true");
  assert.deepEqual(savedSession(), beforeSession); assert.deepEqual(progress(), beforeRecords); assert.deepEqual([...activities], beforeActivities);
  failSave = false;

  // 再読み込みで並びと過去の評価を復元し、新しい単語の訳は隠したままにする。
  await page.reload(); await ready("q3");
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]); await assertHiddenMeaning(current());
  assert.equal(await rows().nth(1).locator('[data-stream-rating="good"]').getAttribute("aria-pressed"), "true");
  assert.equal(await rows().nth(2).locator('[data-stream-rating="hard"]').getAttribute("aria-pressed"), "true");

  // 最新の単語の評価が保存できなければ、訳を公開した状態と既存の3行へ戻す。
  const revealed = page.waitForResponse(response => response.url().includes("/v1/study-session") && response.ok());
  await reveal(); await revealed;
  const beforeCurrentSession = structuredClone(savedSession()), beforeCurrentRecords = structuredClone(progress()), beforeCurrentActivities = structuredClone([...activities]);
  assert.equal(beforeCurrentSession.answerVisible, true);
  failSave = true;
  await current().locator('[data-stream-rating="good"]').click();
  await page.waitForFunction(() => document.querySelector("#unlock-notice").textContent.includes("保存失敗") &&
    document.querySelector(".vocabulary-stream-row")?.dataset.questionId === "q3" &&
    !document.querySelector('.vocabulary-stream-row [data-stream-rating="good"]').disabled);
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]);
  assert.equal(await current().locator(".vocabulary-stream-meaning").textContent(), meanings[3]);
  assert.equal(await current().locator(".vocabulary-stream-meaning").isVisible(), true);
  for (const field of ["currentTask", "vocabularyStreamRows", "answeredCount", "ratingCounts", "answerVisible"]) {
    assert.deepEqual(savedSession()[field], beforeCurrentSession[field], `現在語の保存失敗で${field}を維持する`);
  }
  assert.deepEqual(progress(), beforeCurrentRecords); assert.deepEqual([...activities], beforeCurrentActivities);
  failSave = false;

  // 通常暗記・聞き流しへ切り替えられる。
  for (const mode of ["memorize", "listen-answer"]) {
    await setup(); await page.locator(`input[name="study-mode"][value="${mode}"]`).check();
    await streamToggle().uncheck();
    await page.locator("#resume-study").click(); await page.locator("#question-card").waitFor({ state: "visible" });
    assert.equal(await page.locator("#vocabulary-stream-panel").isVisible(), false);
    assert.equal(savedSession().vocabularyStreamEnabled, false);
  }

  // 一手戻りで直前の問題・行と評価前の学習記録を復元する。
  reset(); await start(); await rate("good", "q1"); await rate("good", "q2");
  await page.locator("#vocabulary-stream-back").click();
  await page.waitForFunction(() => document.querySelector(".vocabulary-stream-row")?.dataset.questionId === "q1" &&
    !document.querySelector('.vocabulary-stream-row [data-stream-rating="good"]').disabled);
  assert.deepEqual(await ids(), ["q1", "q0"]);
  assert.equal(progress().q1, undefined); assert.equal(savedSession().answeredCount, 1); assert.equal(activities.size, 1);

  // 評価の保存を待つ間も、押した行以外（次の答えの表示・ほかの行の訂正・一手戻り）はすぐ押せる。
  reset(); await start(); await rate("good", "q1"); await rate("hard", "q2");
  holdNextAnswer = true; await reveal();
  await assertSoundClick(current().locator('[data-stream-rating="easy"]'), "easy");
  await savedWhen(() => Boolean(releaseAnswer)); await ready("q3");
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]);
  for (const rating of ratings) {
    assert.equal(await rows().nth(1).locator(`[data-stream-rating="${rating}"]`).isDisabled(), true, "保存中は押した行の評価だけを止める");
    assert.equal(await rows().nth(2).locator(`[data-stream-rating="${rating}"]`).isDisabled(), false, "保存中もほかの行の評価を押せる");
  }
  assert.equal(await page.locator("#vocabulary-stream-back").isDisabled(), false, "保存中も一手戻りを押せる");
  assert.equal(await page.locator("#study-menu-trigger").isDisabled(), false, "保存中も学習メニューを押せる");
  await assertSoundClick(rows().nth(2).locator('[data-stream-rating="again"]'), "again");
  await current().locator("[data-stream-reveal]").click();
  assert.equal(progress().q2, undefined, "押した評価は保存を待ってから記録する");
  releaseAnswer();
  await page.waitForFunction(() => !document.querySelector(".vocabulary-stream-row .vocabulary-stream-meaning").hidden);
  await savedWhen(() => progress().q2?.lastRating === "easy" && progress().q1?.lastRating === "again");
  await page.waitForFunction(() => document.querySelectorAll(".vocabulary-stream-row")[2]
    ?.querySelector('[data-stream-rating="again"]')?.getAttribute("aria-pressed") === "true");
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]);
  assert.equal(await current().locator(".vocabulary-stream-meaning").textContent(), meanings[3], "保存中に押した答えの表示を保存後に行う");
  assert.equal(progress().q1.attempts, 1); assert.equal(activities.size, 3);
  assert.deepEqual(savedSession().ratingCounts, { again: 1, hard: 0, good: 1, easy: 1 });

  // 聞き流しでも、評価の保存中にほかの行の訂正と再生の操作を押せる。
  reset(); await start(8, "listen-answer");
  await listeningNext(); await listeningNext("q1"); await listeningNext(); await listeningNext("q2"); await listeningNext();
  await savedWhen(() => activities.size === 2);
  holdNextAnswer = true;
  await assertSoundClick(current().locator('[data-stream-rating="good"]'), "good");
  await savedWhen(() => Boolean(releaseAnswer));
  await page.waitForFunction(() => document.querySelector(".vocabulary-stream-row")?.dataset.questionId === "q3");
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]);
  for (const rating of ratings) {
    assert.equal(await rows().nth(1).locator(`[data-stream-rating="${rating}"]`).isDisabled(), true, "聞き流しでも押した行だけを止める");
    assert.equal(await rows().nth(2).locator(`[data-stream-rating="${rating}"]`).isDisabled(), false, "聞き流しでも保存中にほかの行の評価を押せる");
  }
  assert.equal(await page.locator("#vocabulary-stream-toggle").isDisabled(), false, "保存中も一時停止を押せる");
  await assertSoundClick(rows().nth(2).locator('[data-stream-rating="easy"]'), "easy");
  releaseAnswer();
  await savedWhen(() => progress().q2?.lastRating === "good" && progress().q1?.lastRating === "easy");
  await page.waitForFunction(() => document.querySelectorAll(".vocabulary-stream-row")[2]
    ?.querySelector('[data-stream-rating="easy"]')?.getAttribute("aria-pressed") === "true");
  assert.equal(progress().q1.attempts, 1); assert.equal(activities.size, 3);

  // 同じ問題が再出題されたら、前の出現行から古い評価を変更できない。
  reset(); await start(1); await rate("again", "q0");
  assert.deepEqual(await ids(), ["q0", "q0"]); await assertHiddenMeaning(current());
  for (const rating of ratings) {
    const button = rows().nth(1).locator(`[data-stream-rating="${rating}"]`);
    assert.equal(await button.isDisabled(), true); await assertSoundClick(button);
  }
  assert.equal(progress().q0.attempts, 1); assert.equal(activities.size, 1);

  // 聞き流しでも3語を残し、手動操作と無音の完了通知のどちらでも訳を順番に出す。
  reset(); await start(8, "listen-answer");
  assert.equal(await rows().count(), 1); await assertHiddenMeaning(current()); await assertPlayback(false);
  assert.equal(await page.locator("#vocabulary-stream-panel [data-stream-reveal]").count(), 0);
  assert.equal((await page.locator("#vocabulary-stream-next").textContent()).trim(), "次へ");
  assert.equal(await page.locator("#vocabulary-stream-next").isDisabled(), true);
  assert.equal(savedSession().studyMode, "listen-answer"); assert.equal(savedSession().vocabularyStreamEnabled, true);
  // 聞き流しでもボタン以外のタップで、既存の一時停止ボタンと同じ状態に切り替える。
  await assertStreamPaused(false, "再生中は一時停止の表示を出さない");
  await current().locator(".vocabulary-stream-word").click(); await assertPlayback(true);
  await assertStreamPaused(true, "聞き流しで単語の欄をタップすると一時停止する");
  assert.equal(await page.evaluate(() => window.__streamSpeechTest.complete()), false, "一時停止中は読み上げと自動送りを進めない");
  await page.locator(".vocabulary-stream-summary").click(); await assertPlayback(false);
  await assertStreamPaused(false, "上部の空白をタップすると再生に戻る");
  await listeningNext(); assert.equal(await current().locator(".vocabulary-stream-meaning").textContent(), meanings[0]);
  await listeningNext("q1"); assert.deepEqual(await ids(), ["q1", "q0"]); await assertHiddenMeaning(current());
  await listeningNext(); await listeningNext("q2");
  await listeningNext(); await listeningNext("q3");
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]);
  assert.equal(await page.locator("#vocabulary-stream-panel [data-stream-rating]").count(), 12);
  assert.equal((await page.locator("#vocabulary-stream-panel").textContent()).includes("表示してはいけない例文"), false);
  for (const viewport of viewports) {
    await assertLayout(viewport, true);
    if (viewport.width === 812) await page.screenshot({ path: listeningScreenshotPath });
  }
  await assertHiddenMeaning(current()); await finishSpeech();
  await page.waitForFunction(() => !document.querySelector('.vocabulary-stream-row .vocabulary-stream-meaning').hidden);
  assert.equal(await current().locator(".vocabulary-stream-meaning").textContent(), meanings[3]);
  await finishSpeech(); await ready("q4", "listen-answer"); await savedWhen(() => activities.size === 4);
  assert.deepEqual(await ids(), ["q4", "q3", "q2"]); await assertHiddenMeaning(current());
  assert.equal(progress().q2, undefined, "聞き終えただけでは回答評価を記録しない");
  assert.equal([...activities.values()].find(activity => activity.questionId === "q2").rating ?? "", "");

  // 表示中の未評価の過去語へ後付けし、再訂正しても現在語や再生を進めない。
  const listenedCount = savedSession().answeredCount;
  await revise(2, "good");
  assert.deepEqual(await ids(), ["q4", "q3", "q2"]); await assertHiddenMeaning(current()); await assertPlayback(false);
  assert.equal(progress().q2.attempts, 1); assert.equal(savedSession().answeredCount, listenedCount);
  assert.equal(activities.size, 4); assert.equal([...activities.values()].find(activity => activity.questionId === "q2").rating, "good");
  assert.equal(answerRequests.at(-1).studyMode, "listen-answer"); assert.ok(answerRequests.at(-1).reviseActivityId);
  await revise(2, "easy");
  assert.equal(progress().q2.attempts, 1); assert.equal(savedSession().answeredCount, listenedCount); assert.equal(activities.size, 4);
  assert.deepEqual(savedSession().ratingCounts, { again: 0, hard: 0, good: 0, easy: 1 });
  await assertHiddenMeaning(current()); await assertPlayback(false);

  // 再読み込みで聞き流しと3語表示・並び・過去評価・未公開の訳を復元する。
  await page.reload(); await ready("q4", "listen-answer");
  assert.deepEqual(await ids(), ["q4", "q3", "q2"]); await assertHiddenMeaning(current());
  assert.equal(await rows().nth(2).locator('[data-stream-rating="easy"]').getAttribute("aria-pressed"), "true");
  assert.equal(savedSession().studyMode, "listen-answer"); assert.equal(savedSession().vocabularyStreamEnabled, true);
  await assertPlayback(true); await page.locator("#vocabulary-stream-toggle").click(); await assertPlayback(false); await finishSpeech();
  await page.waitForFunction(() => !document.querySelector('.vocabulary-stream-row .vocabulary-stream-meaning').hidden);
  assert.equal(await current().locator(".vocabulary-stream-meaning").textContent(), meanings[4]);
  await page.locator("#vocabulary-stream-toggle").click(); await assertPlayback(true);
  await revise(1, "hard");
  assert.deepEqual(await ids(), ["q4", "q3", "q2"]); await assertPlayback(true);
  assert.equal(await current().locator(".vocabulary-stream-meaning").textContent(), meanings[4]);
  assert.equal(await current().locator(".vocabulary-stream-meaning").isVisible(), true, "一時停止中の後付け評価で現在の訳を隠さない");
  assert.equal(progress().q3.attempts, 1); assert.equal(savedSession().answeredCount, listenedCount); assert.equal(activities.size, 4);

  // 訂正に失敗したら現在の語と公開済みの訳・過去評価を復元して一時停止する。
  await page.locator("#vocabulary-stream-toggle").click(); await assertPlayback(false);
  const listeningRecords = structuredClone(progress()), listeningActivities = structuredClone([...activities]);
  const listeningRatings = structuredClone(savedSession().ratingCounts);
  failSave = true;
  await rows().nth(2).locator('[data-stream-rating="again"]').click();
  await page.waitForFunction(() => document.querySelector("#unlock-notice").textContent.includes("保存失敗") &&
    !document.querySelectorAll(".vocabulary-stream-row")[2].querySelector('[data-stream-rating="easy"]').disabled);
  await assertPlayback(true); assert.deepEqual(await ids(), ["q4", "q3", "q2"]);
  assert.equal(await current().locator(".vocabulary-stream-meaning").textContent(), meanings[4]);
  assert.equal(await current().locator(".vocabulary-stream-meaning").isVisible(), true);
  assert.equal(await rows().nth(2).locator('[data-stream-rating="easy"]').getAttribute("aria-pressed"), "true");
  assert.deepEqual(progress(), listeningRecords); assert.deepEqual([...activities], listeningActivities);
  assert.deepEqual(savedSession().ratingCounts, listeningRatings); assert.equal(savedSession().answeredCount, listenedCount);
  failSave = false;

  // 聞き流しの一手戻りでも行と訳を戻し、現在語の評価で次へ進められる。
  reset(); await start(8, "listen-answer"); await listeningNext(); await listeningNext("q1");
  await savedWhen(() => activities.size === 1);
  await page.locator("#vocabulary-stream-back").click();
  await ready("q0", "listen-answer"); await assertPlayback(true);
  assert.deepEqual(await ids(), ["q0"]); assert.equal(await current().locator(".vocabulary-stream-meaning").textContent(), meanings[0]);
  await savedWhen(() => activities.size === 0);
  await current().locator('[data-stream-rating="good"]').click(); await ready("q1", "listen-answer");
  await savedWhen(() => activities.size === 1 && progress().q0?.lastRating === "good");
  assert.equal(progress().q0.attempts, 1); assert.equal(savedSession().studyMode, "listen-answer");

  // iPhoneの「続きから」では、保存通信を待つ前の利用者操作中に音声を準備し直す。
  await setup();
  await page.locator("#resume-study").click(); await ready("q1", "listen-answer");
  const reconnectPreparation = await page.evaluate(() => window.__streamSpeechTest.preparations.find(entry => entry.reset));
  assert.equal(reconnectPreparation?.gesture, true, "再開ボタンを押した時の操作中に再生許可を準備する");
  assert.equal(reconnectPreparation?.probe, true, "再開ボタンを押した時の操作中に無音の準備音を鳴らす");
  assert.deepEqual(await ids(), ["q1", "q0"], "音声の再準備で途中の表示行や問題を変えない");
  await assertPlayback(false);

  // 訂正の保存応答を保留しても現在語の再生を続け、自動送りの保存で訂正を消さない。
  reset(); await start(8, "listen-answer");
  await listeningNext(); await listeningNext("q1"); await listeningNext(); await listeningNext("q2");
  await savedWhen(() => activities.size === 2);
  holdNextRevision = true;
  await rows().nth(1).locator('[data-stream-rating="easy"]').click(); await savedWhen(() => Boolean(releaseRevision));
  await assertPlayback(false); await assertHiddenMeaning(current());
  await finishSpeech();
  await page.waitForFunction(() => !document.querySelector('.vocabulary-stream-row .vocabulary-stream-meaning').hidden);
  assert.equal(await current().locator(".vocabulary-stream-meaning").textContent(), meanings[2]);
  await finishSpeech();
  assert.equal(activities.size, 2, "訂正の保存前に後続の活動を保存しない");
  releaseRevision();
  await ready("q3", "listen-answer");
  await savedWhen(() => activities.size === 3 && progress().q1?.lastRating === "easy" && savedSession()?.currentTask?.questionId === "q3");
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]); await assertHiddenMeaning(current()); await assertPlayback(false);
  assert.deepEqual(savedSession().ratingCounts, { again: 0, hard: 0, good: 0, easy: 1 });
  assert.equal(savedSession().vocabularyStreamRows.find(row => row.questionId === "q1").rating, "easy");
  assert.equal(progress().q1.attempts, 1);
  await page.reload(); await ready("q3", "listen-answer");
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]);
  assert.equal(await rows().nth(2).locator('[data-stream-rating="easy"]').getAttribute("aria-pressed"), "true");
  assert.deepEqual(savedSession().ratingCounts, { again: 0, hard: 0, good: 0, easy: 1 });

  // 直前の活動保存が遅い場合も、訂正の準備前に次の途中記録を作らない。
  reset(); await start(8, "listen-answer"); holdNextActivity = true;
  await listeningNext(); await listeningNext("q1"); await savedWhen(() => Boolean(releaseActivity));
  await rows().nth(1).locator('[data-stream-rating="good"]').click();
  await finishSpeech();
  await page.waitForFunction(() => !document.querySelector('.vocabulary-stream-row .vocabulary-stream-meaning').hidden);
  await finishSpeech();
  await page.waitForTimeout(80);
  assert.deepEqual(await ids(), ["q1", "q0"], "訂正前の保存を待つ間は自動送りの境界で待機する");
  await assertPlayback(false);
  releaseActivity(); await ready("q2", "listen-answer");
  await savedWhen(() => activities.size === 2 && progress().q0?.lastRating === "good" && savedSession()?.currentTask?.questionId === "q2");
  assert.deepEqual(await ids(), ["q2", "q1", "q0"]); await assertHiddenMeaning(current());
  assert.deepEqual(savedSession().ratingCounts, { again: 0, hard: 0, good: 1, easy: 0 });
  assert.equal(savedSession().vocabularyStreamRows.find(row => row.questionId === "q0").rating, "good");
  assert.equal(progress().q0.attempts, 1); assert.equal(activities.size, 2);
  await page.reload(); await ready("q2", "listen-answer");
  assert.equal(await rows().nth(2).locator('[data-stream-rating="good"]').getAttribute("aria-pressed"), "true");
  assert.deepEqual(savedSession().ratingCounts, { again: 0, hard: 0, good: 1, easy: 0 });

  // 両方の学習方法で、4段階の最新評価・過去評価・同じ評価の押し直しによる取り消しを無音で調べる。
  for (const mode of ["memorize", "listen-answer"]) {
    reset(); await start(8, mode);
    for (const rating of ratings) {
      const button = current().locator(`[data-stream-rating="${rating}"]`);
      assert.equal(await button.isDisabled(), true); await assertSoundClick(button);
    }
    for (const [index, rating] of ratings.entries()) {
      if (mode === "memorize") await reveal(); else await listeningNext();
      await assertSoundClick(current().locator(`[data-stream-rating="${rating}"]`), rating);
      await ready(`q${index + 1}`, mode);
      await savedWhen(() => progress()[`q${index}`]?.lastRating === rating);
      const beforeRepeat = { record: structuredClone(progress()[`q${index}`]), count: savedSession().answeredCount,
        ratings: structuredClone(savedSession().ratingCounts), activities: structuredClone([...activities]), requests: answerRequests.length };
      const activityId = beforeRepeat.activities.at(-1)[0];
      await assertSoundClick(rows().nth(1).locator(`[data-stream-rating="${rating}"]`), rating);
      await page.waitForFunction(() => [...document.querySelectorAll(".vocabulary-stream-row")[1].querySelectorAll("[data-stream-rating]")]
        .every(button => !button.disabled && button.getAttribute("aria-pressed") === "false"));
      await savedWhen(() => progress()[`q${index}`] === undefined);
      assert.equal(progress()[`q${index}`], undefined, "同じ評価の押し直しで回答前の学習記録へ戻す");
      assert.equal(activities.get(activityId).rating, "", "取り消した回答履歴は評価なしで残す");
      assert.equal(activities.size, beforeRepeat.activities.length); assert.equal(savedSession().answeredCount, beforeRepeat.count);
      assert.deepEqual(savedSession().ratingCounts, { ...beforeRepeat.ratings, [rating]: beforeRepeat.ratings[rating] - 1 }, "取り消しで評価の内訳を減らす");
      assert.equal(answerRequests.length, beforeRepeat.requests + 1); assert.equal(answerRequests.at(-1).reviseActivityId, activityId);
      assert.equal(answerRequests.at(-1).reviseRating, ""); assert.equal(answerRequests.at(-1).record, null);
      assert.deepEqual(savedSession().vocabularyStreamRows[1].rating, "", "途中記録の表示行も未評価へ戻す");
      assert.equal((await ids())[0], `q${index + 1}`, "取り消しで現在の問題を進めない");
      const revised = ratings[(index + 1) % ratings.length];
      await revise(1, revised);
      assert.equal(progress()[`q${index}`].lastRating, revised); assert.equal(progress()[`q${index}`].attempts, 1);
      assert.equal(answerRequests.at(-1).reviseRating, revised);
      assert.equal(savedSession().answeredCount, beforeRepeat.count); assert.equal(activities.size, beforeRepeat.activities.length);
      await assertSoundClick(rows().nth(1).locator(`[data-stream-rating="${revised}"]`), revised);
      await savedWhen(() => progress()[`q${index}`] === undefined);
      await revise(1, rating);
      assert.equal(progress()[`q${index}`].lastRating, rating, "取り消した後も評価し直せる");
      assert.equal((await ids())[0], `q${index + 1}`, "音を付けるために現在の問題を進めない");
      await assertHiddenMeaning(current());
      if (mode === "listen-answer") {
        assert.equal(await page.locator("#vocabulary-stream-panel [data-stream-reveal]").count(), 0);
        assert.equal(await page.locator("#vocabulary-stream-next").isDisabled(), true);
      }
    }
  }

  // 暗記モードの3語表示でも、ボタン以外のどこをタップしても自動の読み上げを一時停止・再生する。
  reset(); await page.setViewportSize({ width: 812, height: 375 }); await start(8);
  const feedback = () => page.locator("#listening-playback-feedback").getAttribute("data-feedback");
  await assertStreamPaused(false, "開始直後は再生中");
  await current().locator(".vocabulary-stream-word").click();
  await assertStreamPaused(true, "単語の欄をタップすると一時停止する");
  assert.equal(await page.evaluate(() => window.__streamSpeechTest.paused), true, "暗記モードの読み上げを止める");
  assert.equal(await feedback(), "pause", "一時停止の印を出す");
  await page.locator("#vocabulary-stream-panel .vocabulary-stream-heading strong").click();
  await assertStreamPaused(false, "上部の空白をタップすると再生に戻る");
  assert.equal(await feedback(), "play", "再生の印を出す");
  await current().locator(".vocabulary-stream-word").click(); await assertStreamPaused(true);
  await reveal();
  await assertStreamPaused(true, "答えを表示のボタンでは一時停止・再生を切り替えない");
  await current().locator(".vocabulary-stream-meaning").click();
  await assertStreamPaused(false, "訳の欄をタップすると再生する");
  await current().locator(".vocabulary-stream-meaning").click(); await assertStreamPaused(true);
  await assertSoundClick(current().locator('[data-stream-rating="good"]'), "good"); await ready("q1");
  await assertStreamPaused(true, "評価のボタンでは切り替えず、次の単語へ進んでも一時停止のまま");
  const wordBox = await current().locator(".vocabulary-stream-word").boundingBox();
  await page.mouse.move(wordBox.x + 4, wordBox.y + wordBox.height / 2); await page.mouse.down();
  await page.mouse.move(wordBox.x + 44, wordBox.y + wordBox.height / 2, { steps: 4 }); await page.mouse.up();
  await page.waitForTimeout(50);
  await assertStreamPaused(true, "指が動いた操作はタップとみなさない");
  await current().locator(".vocabulary-stream-word").click(); await assertStreamPaused(false, "タップで再生する");
  assert.deepEqual(await ids(), ["q1", "q0"], "タップで行を動かさない");

  // 上下のスワイプで10個前の単語まで戻り、見えている過去の行の評価を訂正できる。
  reset(); await page.setViewportSize({ width: 812, height: 375 }); await start(12);
  for (let index = 0; index < 11; index += 1) await rate(ratings[index % 4], `q${index + 1}`);
  assert.deepEqual(await ids(), ["q11", "q10", "q9"]);
  assert.equal(savedSession().vocabularyStreamRows.length, 11, "表示する3行に加えて10個前までの行を途中記録へ残す");
  assert.equal(savedSession().vocabularyStreamRows.at(-1).questionId, "q1");
  const latest = () => page.locator("#vocabulary-stream-latest");
  assert.equal(await latest().isVisible(), false, "最新を表示中は位置の表示を出さない");
  async function swipe(dy, steps = 6) {
    // 上へ動かす時は一番下の行、下へ動かす時は一番上の行の評価ボタンの列の中央（ボタンの間の空白）から始める。
    const box = await rows().nth(dy < 0 ? -1 : 0).locator(".vocabulary-stream-ratings").boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y); await page.mouse.down();
    for (let step = 1; step <= steps; step += 1) await page.mouse.move(x, y + dy * step / steps);
    await page.mouse.up();
    await page.waitForFunction(() => !document.querySelector("#vocabulary-stream-panel").getAnimations({ subtree: true })
      .some(animation => animation.playState === "running" || animation.playState === "pending"));
  }
  const requestsBeforeSwipe = answerRequests.length;
  await swipe(-40);
  assert.deepEqual(await ids(), ["q10", "q9", "q8"], "短い上スワイプで1つ前の単語へ移動する");
  await assertStreamPaused(true, "暗記モードでも過去の単語へ遡り始めたら一時停止する");
  assert.equal(await latest().isVisible(), true);
  assert.equal((await latest().textContent()).includes("1〜3つ前"), true, "何個前を表示中かを示す");
  assert.equal(answerRequests.length, requestsBeforeSwipe, "スワイプの終わりで指の下のボタンを押した扱いにしない");
  await swipe(-40); await swipe(-40);
  assert.deepEqual(await ids(), ["q8", "q7", "q6"]);
  assert.equal(await page.locator("#vocabulary-stream-panel [data-stream-rating]").count(), 12, "過去を表示中も3行と12ボタンだけを置く");
  const pastBoxes = await page.locator("#vocabulary-stream-panel").evaluate(panel => [...panel.querySelectorAll(".vocabulary-stream-row, [data-stream-rating]")]
    .map(node => { const rect = node.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom, height: rect.height }; }));
  assert.equal(pastBoxes.length, 15);
  for (const box of pastBoxes) assert.ok(box.height > 0 && box.top >= -1 && box.bottom <= 376, `過去を表示中も3行と12ボタンが画面に収まる：${JSON.stringify(box)}`);
  await revise(2, "easy");
  assert.deepEqual(await ids(), ["q8", "q7", "q6"], "過去の評価を訂正しても表示位置を変えない");
  assert.equal(progress().q6.lastRating, "easy"); assert.equal(progress().q6.attempts, 1);
  assert.equal(savedSession().vocabularyStreamRows.find(row => row.questionId === "q6").rating, "easy");
  assert.equal(savedSession().vocabularyStreamRows.length, 11);
  const rowStep = await rows().first().evaluate(node => node.getBoundingClientRect().height + 8);
  await swipe(-rowStep * 2.6);
  assert.deepEqual(await ids(), ["q5", "q4", "q3"], "行の高さを超える長いスワイプではその分だけまとめて動く");
  await swipe(-rowStep * 2.6); await swipe(-40);
  assert.deepEqual(await ids(), ["q3", "q2", "q1"], "10個前の単語で止まる");
  assert.equal((await latest().textContent()).includes("8〜10つ前"), true);
  await page.screenshot({ path: pastScreenshotPath });
  await assertFullTextReachable(rows().nth(1), 2, { width: 812, height: 375 });
  await assertFullTextReachable(rows().nth(2), 1, { width: 812, height: 375 });
  const scrolled = await rows().nth(1).locator(".vocabulary-stream-answer").evaluate(async container => {
    // 長い本文の欄の中で始めた上スワイプは欄の中身を動かし、表示位置を変えない。
    const rect = container.getBoundingClientRect();
    const at = (y) => ({ clientX: rect.left + rect.width / 2, clientY: y, pointerId: 7, pointerType: "touch", isPrimary: true, bubbles: true });
    container.dispatchEvent(new PointerEvent("pointerdown", at(rect.top + rect.height - 4)));
    for (let step = 1; step <= 5; step += 1) container.dispatchEvent(new PointerEvent("pointermove", at(rect.top + rect.height - 4 - step * 12)));
    container.dispatchEvent(new PointerEvent("pointerup", at(rect.top + rect.height - 64)));
    const scrollTop = container.scrollTop; container.scrollTop = 0; return scrollTop;
  });
  assert.ok(scrolled > 0, "長い訳の欄ではスワイプで欄の中身を動かす");
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]);
  await swipe(rowStep * 2);
  assert.deepEqual(await ids(), ["q5", "q4", "q3"], "下スワイプで新しい側へ戻る");
  await assertStreamPaused(true, "スワイプでは再開しない");
  await rows().first().locator(".vocabulary-stream-word").click();
  await assertStreamPaused(false, "過去を表示中もタップで再生する");
  assert.deepEqual(await ids(), ["q11", "q10", "q9"], "暗記モードでもタップで再生に戻すと一番上（最新の単語）まで戻る");
  assert.equal(await latest().isVisible(), false);
  await page.mouse.wheel(0, 120); await page.waitForTimeout(100);
  assert.deepEqual(await ids(), ["q10", "q9", "q8"], "パソコンのホイールでも1つずつ移動する");
  await assertStreamPaused(true, "ホイールで遡り始めた時も一時停止する");
  await latest().click(); await ready("q11");
  assert.deepEqual(await ids(), ["q11", "q10", "q9"], "位置の表示を押すと最新へ戻る");
  assert.equal(await latest().isVisible(), false);
  await page.reload(); await ready("q11");
  assert.deepEqual(await ids(), ["q11", "q10", "q9"]);
  await swipe(-rowStep * 2.6); await swipe(-rowStep * 2.6); await swipe(-rowStep * 2.6);
  assert.deepEqual(await ids(), ["q3", "q2", "q1"], "再読み込み後も10個前まで戻れる");
  assert.equal(await rows().nth(1).locator('[data-stream-rating="good"]').getAttribute("aria-pressed"), "true", "復元した過去の評価を表示する");

  // 聞き流しで過去を表示中に次の単語へ進んでも、見ている行を保つ。
  // 開始画面へ戻って前の学習の離脱時保存を済ませてから、試験用の記録を空にする。
  await setup(); reset(); await start(12, "listen-answer");
  for (let index = 0; index < 5; index += 1) { await listeningNext(); await listeningNext(`q${index + 1}`); }
  assert.deepEqual(await ids(), ["q5", "q4", "q3"]);
  await swipe(-40);
  assert.deepEqual(await ids(), ["q4", "q3", "q2"]);
  await assertPlayback(true); await assertStreamPaused(true, "聞き流しで遡り始めたら一時停止する");
  assert.equal(await page.evaluate(() => window.__streamSpeechTest.complete()), false, "遡っている間は自動送りを止める");
  await swipe(-40); assert.deepEqual(await ids(), ["q3", "q2", "q1"]);
  await assertPlayback(true); await assertStreamPaused(true, "一時停止中に遡っても一時停止のまま");
  await swipe(40); assert.deepEqual(await ids(), ["q4", "q3", "q2"]);
  await assertPlayback(true); await assertStreamPaused(true, "新しい側へのスワイプでも再開しない");
  await rows().first().locator(".vocabulary-stream-word").click(); await assertPlayback(false);
  await assertStreamPaused(false, "タップで聞き流しを再開する");
  assert.deepEqual(await ids(), ["q5", "q4", "q3"], "タップで再生に戻すと一番上（最新の単語）まで戻る");
  assert.equal(await latest().isVisible(), false);
  // 再生ボタンや空白キーなど、ほかの操作で再生に戻しても同じく一番上まで戻る。
  await swipe(-40); assert.deepEqual(await ids(), ["q4", "q3", "q2"]); await assertPlayback(true);
  await page.locator("#vocabulary-stream-toggle").click(); await assertPlayback(false);
  assert.deepEqual(await ids(), ["q5", "q4", "q3"], "再生ボタンでも一番上まで戻る");
  await swipe(-40); await swipe(-40); assert.deepEqual(await ids(), ["q3", "q2", "q1"]); await assertPlayback(true);
  await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press(" "); await assertPlayback(false);
  assert.deepEqual(await ids(), ["q5", "q4", "q3"], "空白キーでも一番上まで戻る");
  await swipe(-40); await assertPlayback(true);
  await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press("Enter"); await assertPlayback(false);
  assert.deepEqual(await ids(), ["q5", "q4", "q3"], "Enterキーでも一番上まで戻る");
  await finishSpeech(); await finishSpeech(); await ready("q6", "listen-answer");
  assert.deepEqual(await ids(), ["q6", "q5", "q4"]);

  // 毎日のメニューでも学習方法を復元し、過去の評価訂正で達成数と内訳を修正する。
  reset({ routine: true });
  await page.goto(base); await page.locator("#continue-routine").waitFor({ state: "visible" });
  await page.locator("#continue-routine").click();
  await page.locator("#setup-panel").waitFor({ state: "visible" });
  await page.waitForFunction(() => !document.querySelector("#start-study").disabled);
  assert.equal(await streamToggle().isChecked(), true, "保存済みの英単語3語表示をメニュー開始時にも復元する");
  assert.equal(await page.locator("#question-limit").inputValue(), "8");
  await page.locator("#start-study").click(); await ready("q0");
  await rate("good", "q1"); await rate("hard", "q2"); await rate("good", "q3");
  const routine = () => settings.setupPreferences.routineRun;
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]);
  assert.equal(routine().items[0].completedCount, 3); assert.equal(routine().currentIndex, 0);
  assert.deepEqual(routine().items[0].ratingCounts, { again: 0, hard: 1, good: 2, easy: 0 });
  const routineAnswered = savedSession().answeredCount, routineAttempts = progress().q2.attempts;
  await revise(1, "again");
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]); await assertHiddenMeaning(current());
  assert.equal(routine().items[0].completedCount, 2, "過去の正解を不正解へ変更したらメニューの達成数を減らす");
  assert.equal(routine().items[0].completedQuestionKeys.length, 2);
  assert.deepEqual(routine().items[0].ratingCounts, { again: 1, hard: 1, good: 1, easy: 0 });
  assert.equal(savedSession().answeredCount, routineAnswered); assert.equal(progress().q2.attempts, routineAttempts);
  assert.equal([...activities.values()].find(activity => activity.questionId === "q2").rating, "again");
  await revise(1, "easy");
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]); await assertHiddenMeaning(current());
  assert.equal(routine().items[0].completedCount, 3, "不正解を再び正解へ直したら達成数を戻す");
  assert.equal(routine().items[0].completedQuestionKeys.length, 3);
  assert.deepEqual(routine().items[0].ratingCounts, { again: 0, hard: 1, good: 1, easy: 1 });
  assert.equal(routine().currentIndex, 0); assert.equal(routine().items[1].completedCount, 0);
  assert.equal(savedSession().answeredCount, routineAnswered); assert.equal(progress().q2.attempts, routineAttempts);
  assert.equal(activities.size, 3);
  const routineBeforeFailure = structuredClone(routine()), routineSessionBeforeFailure = structuredClone(savedSession());
  const routineRecordsBeforeFailure = structuredClone(progress()), routineActivitiesBeforeFailure = structuredClone([...activities]);
  failSave = true;
  await rows().nth(2).locator('[data-stream-rating="again"]').click();
  await page.waitForFunction(() => document.querySelector("#unlock-notice").textContent.includes("保存失敗") &&
    !document.querySelectorAll(".vocabulary-stream-row")[2].querySelector('[data-stream-rating="hard"]').disabled);
  assert.equal(await rows().nth(2).locator('[data-stream-rating="hard"]').getAttribute("aria-pressed"), "true");
  assert.deepEqual(routine(), routineBeforeFailure, "訂正の保存失敗でメニューの達成数と評価内訳を復元する");
  assert.deepEqual(savedSession(), routineSessionBeforeFailure); assert.deepEqual(progress(), routineRecordsBeforeFailure);
  assert.deepEqual([...activities], routineActivitiesBeforeFailure); assert.deepEqual(await ids(), ["q3", "q2", "q1"]);
  failSave = false;
  await revise(1, "good");
  assert.equal(routine().items[0].completedCount, 3, "失敗後の訂正も復元されたメニューの達成数を維持する");
  assert.deepEqual(routine().items[0].ratingCounts, { again: 0, hard: 1, good: 2, easy: 0 }, "失敗後の訂正で画面側に保存失敗の内訳が残らない");
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]); assert.equal(activities.size, 3);
  // メニューの問題数目標の項目（内部は問題数指定と同じ出題の束）を3語表示で終えた完了画面から、
  // 左半分のタップで最後の単語へ戻り、評価・訂正して完了し直せる。
  await page.setViewportSize({ width: 812, height: 375 });
  for (const mode of ["listen-answer", "memorize"]) {
    reset({ routine: true });
    await page.goto(base); await page.locator("#continue-routine").waitFor({ state: "visible" });
    await page.locator("#continue-routine").click();
    await page.locator("#setup-panel").waitFor({ state: "visible" });
    await page.waitForFunction(() => !document.querySelector("#start-study").disabled);
    await page.locator(`input[name="study-mode"][value="${mode}"]`).check();
    await page.locator("#start-study").click(); await ready("q0", mode);
    await savedWhen(() => savedSession()?.questionBatch?.questionIds.length === 8);
    assert.equal(savedSession().questionBatch.target, 8, "メニューの問題数目標は問題数指定の束で出題する");
    if (mode === "listen-answer") {
      for (let index = 0; index < 60 && !await page.locator("#completion-card").isVisible(); index += 1) {
        await page.evaluate(() => window.__streamSpeechTest.pending && window.__streamSpeechTest.complete());
        await page.waitForTimeout(80);
      }
    } else {
      for (let index = 0; index < 7; index += 1) await rate("good", `q${index + 1}`);
      await reveal(); await current().locator('[data-stream-rating="good"]').click();
    }
    await page.locator("#completion-card").waitFor({ state: "visible" });
    await savedWhen(() => routine().currentIndex === 1 && activities.size === 8);
    assert.equal(routine().items[0].completedCount, 8);
    await page.mouse.click(100, 200);
    // 暗記モードは答えを出した状態へ戻るため、答え表示のボタンではなく評価のボタンが押せるのを待つ。
    await page.waitForFunction(() => {
      const panel = document.querySelector("#vocabulary-stream-panel"), row = panel.querySelector(".vocabulary-stream-row");
      return !panel.classList.contains("is-hidden") && row?.dataset.questionId === "q7" && !row.querySelector('[data-stream-rating="easy"]').disabled;
    });
    assert.equal(await page.locator("#completion-card").isVisible(), false, `${mode}の完了画面から一手戻る`);
    assert.deepEqual(await ids(), ["q7", "q6", "q5"]);
    assert.equal(await current().locator(".vocabulary-stream-meaning").textContent(), meanings[7]);
    await savedWhen(() => routine().currentIndex === 0 && activities.size === 7);
    assert.equal(routine().items[0].completedCount, 7, "完了扱いの項目の達成数を戻す");
    assert.equal(savedSession().currentTask.questionId, "q7", "途中記録も最後の単語へ戻す");
    assert.equal(savedSession().questionBatch.completedQuestionIds.length, 7, "問題数の束も最後の単語を未完了へ戻す");
    assert.equal(savedSession().questionBatch.completedQuestionIds.includes("q7"), false);
    await revise(1, "hard");
    assert.equal([...activities.values()].find(activity => activity.questionId === "q6").rating, "hard");
    assert.equal(routine().currentIndex, 0);
    await current().locator('[data-stream-rating="easy"]').click();
    await page.locator("#completion-card").waitFor({ state: "visible" });
    await savedWhen(() => routine().currentIndex === 1 && activities.size === 8);
    assert.equal(routine().items[0].completedCount, 8); assert.equal(progress().q7.lastRating, "easy");
    assert.equal(routine().items[0].ratingCounts.easy, 1); assert.equal(routine().items[0].ratingCounts.hard, 1);
  }
  // パソコンの聞き流しの3語表示では、数字キーの1〜4で上から2段目の単語のボタンを押し、同じキーで取り消す。
  reset(); await page.setViewportSize({ width: 1280, height: 800 }); await start(8, "listen-answer");
  async function pressRating(key) {
    await page.evaluate(() => document.activeElement?.blur?.());
    const before = await page.evaluate(() => window.__streamRatingSounds.length);
    await page.keyboard.press(key);
    return page.evaluate(before => window.__streamRatingSounds.slice(before), before);
  }
  async function pressedRatings(index) {
    if (index > 0) await page.waitForFunction(index => [...document.querySelectorAll(".vocabulary-stream-row")[index].querySelectorAll("[data-stream-rating]")]
      .every(button => !button.disabled), index);
    return rows().nth(index).locator("[data-stream-rating]").evaluateAll(buttons =>
      buttons.filter(button => button.getAttribute("aria-pressed") === "true").map(button => button.dataset.streamRating));
  }
  await listeningNext();
  assert.deepEqual(await pressRating("3"), [], "2段目に単語がない時は数字キーで何もしない");
  await page.waitForTimeout(80);
  assert.equal(progress().q0, undefined, "最上段の単語を数字キーで評価しない"); assert.deepEqual(await ids(), ["q0"]);
  assert.deepEqual(await pressedRatings(0), []);
  await listeningNext("q1"); await savedWhen(() => activities.size === 1);
  assert.deepEqual(await pressRating("4"), ["easy"], "4キーは2段目の「簡単」をクリックした時と同じ");
  await savedWhen(() => progress().q0?.lastRating === "easy");
  assert.deepEqual(await pressedRatings(1), ["easy"]); assert.deepEqual(await pressedRatings(0), []);
  assert.deepEqual(await ids(), ["q1", "q0"], "数字キーの評価で現在の単語を進めない"); await assertHiddenMeaning(current());
  assert.deepEqual(await pressRating("4"), ["easy"], "同じキーの押し直しはボタンの押し直しと同じ");
  await savedWhen(() => progress().q0 === undefined);
  assert.deepEqual(await pressedRatings(1), [], "同じキーの押し直しで評価を取り消す");
  for (const [key, rating] of [["1", "again"], ["2", "hard"], ["3", "good"]]) {
    assert.deepEqual(await pressRating(key), [rating]);
    await savedWhen(() => progress().q0?.lastRating === rating);
    assert.deepEqual(await pressedRatings(1), [rating], `${key}キーは2段目の評価`);
  }
  assert.equal(progress().q0.attempts, 1);
  // 文字入力欄に入力している間は数字キーで評価しない。
  await page.evaluate(() => { const input = document.createElement("input"); input.id = "stream-key-test-input"; document.body.append(input); input.focus(); });
  await page.keyboard.press("1"); await page.waitForTimeout(80);
  assert.equal(progress().q0.lastRating, "good", "入力欄では数字キーで評価しない");
  assert.equal(await page.locator("#stream-key-test-input").inputValue(), "1");
  await page.evaluate(() => document.querySelector("#stream-key-test-input").remove());
  // 過去へ遡って表示している時も、画面の上から2段目の単語を評価する。
  await listeningNext(); await listeningNext("q2"); await listeningNext(); await listeningNext("q3");
  assert.deepEqual(await ids(), ["q3", "q2", "q1"]);
  const box = await page.locator(".vocabulary-stream-list").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.wheel(0, 60);
  await page.waitForFunction(() => !document.querySelector("#vocabulary-stream-latest").hidden);
  assert.deepEqual(await ids(), ["q2", "q1", "q0"]);
  assert.deepEqual(await pressRating("2"), ["hard"]);
  await savedWhen(() => progress().q1?.lastRating === "hard");
  assert.deepEqual(await pressedRatings(1), ["hard"], "遡り中も上から2段目の単語を評価する");
  assert.equal(progress().q0.lastRating, "good"); assert.equal(progress().q2, undefined);
  // 暗記モードの3語表示では、これまでどおり答えを出した最上段の単語を数字キーで評価する。
  reset(); await start(8); await reveal();
  assert.deepEqual(await pressRating("3"), ["good"]); await ready("q1");
  await savedWhen(() => progress().q0?.lastRating === "good");
  await page.setViewportSize({ width: 812, height: 375 });
  // 中間位置を測り、完了を待つだけでは見逃す「コマ送り」への逆戻りを検知する。
  const motionResults = [];
  for (const reducedMotion of ["no-preference", "reduce"]) for (const mode of ["memorize", "listen-answer"]) {
    const result = await measureMotion(mode, reducedMotion); assertMotion(result); motionResults.push(result);
  }
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await writeFile(path.join(screenshotDirectory, "motion-regression.json"), JSON.stringify(motionResults, null, 2));
  assert.equal(speechRequests, 0); assert.deepEqual(errors, []);
  console.log("英単語3段の画面確認：暗記と聞き流しの2択・独立した3語表示切替・訳の順次表示・最大3行と12評価・過去の評価修正・保存失敗の復元・再読み込み・一手戻り・上下スワイプとホイールによる10個前までの移動と最新へ戻る操作・ボタン以外のタップによる一時停止と再生（暗記・聞き流し）・遡り始めた時の一時停止とスワイプで再開しないこと・同問の再出題・スマートフォン横画面3サイズとパソコン・長い本文の末尾への到達・聞き流しの手動と自動進行と後付け評価と再生状態維持・聞き流しの答え表示ボタン省略と訳前の次へ無効・最新と過去の4評価の鳴動指示・一時停止から再生に戻した時の一番上への復帰（暗記のタップ・聞き流しのタップと再生ボタンと空白・Enterキー）・聞き流しの数字キーによる上から2段目の評価と取り消し（遡り中・入力欄・2段目なしを含む）・同じ評価の押し直しによる取り消し・無効操作の無音・毎日のメニューの達成数と内訳訂正・メニュー完了画面からの一手戻りと最後の単語の評価（暗記・聞き流し）・通常と動作軽減設定の途中座標と再描画中の移動継続・実音声なしを確認しました。");
  console.log("画面画像：" + screenshotPath);
  console.log("開始画面の画像：" + setupScreenshotPath);
  console.log("聞き流しの画像：" + listeningScreenshotPath);
  console.log("過去の単語を表示中の画像：" + pastScreenshotPath);
  console.log("動きの実測：" + path.join(screenshotDirectory, "motion-regression.json"));
  }
} finally {
  releaseRevision?.(); releaseActivity?.(); releaseAnswer?.();
  await browser?.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
}
