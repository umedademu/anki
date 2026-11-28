import { createStudyFieldEditor } from "./study-field-editor.js?v=0.446";
import { createVocabularyStreamView, reviseRatingCounts, vocabularyStreamRowLimit } from "./vocabulary-stream.js?v=0.446";
import { avoidImmediateRepeat, createSequentialStudyTasks, hasPassingRating, normalizeQuestionLimit, orderedDeckIds, sequentialStudyPlan } from "./sequential-study.js";
import { createQuestionBatch, normalizeQuestionBatch, pendingQuestionBatchIds, questionBatchComplete, rateQuestionBatch } from "./question-batch.js?v=0.446";
import { cloudRequest } from "./cloud-progress.js";
import { saveOriginalQuestionEdit } from "./original-session.js?v=0.446";
import { createSubjectSorter, orderSubjects } from "./subject-order.js?v=0.446";
import { questionTypes, resolveQuestionTypes, filterQuestionTypes } from "./question-types.js?v=0.446";
import { createAnswerVisuals } from "./answer-visuals.js?v=0.446";
import { createAiChat, showsAiQuestion } from "./ai-question.js?v=0.446";
import { groupSODecks, soStudyLabel, usesChapterDecks } from "./so-chapters.js?v=0.446";
import { readAppRoute, appRouteUrl } from "./app-navigation.js?v=0.446";
import { filterTimeQuestions, hasTimeQuestions } from "./time-questions.js?v=0.446";
import { beginOriginalSession, endOriginalSession, isOriginalSession, originalSettings, originalReviewStorageNotice, saveOriginalSessionSnapshot } from "./original-session.js?v=0.446";
import { createOriginalStudy, createOriginalDeck } from "./original-study.js?v=0.446";
import {
  combinedQuestionStyles,
  createEmptyProgress,
  createQuestionQueue,
  createRatingUndoSnapshot,
  createTermQuestionQueue,
  defaultReviewSettings,
  deserializeProgress,
  enqueueRetryTasksImmediately,
  enqueueUniqueTasks,
  filterTermsBySelection,
  getMacroRegionTags,
  getNextDueAt,
  getOverallMastery,
  getQuestionAnswerDisplayText,
  getQuestionAnswerParts,
  getQuestionAnswerSpeechParts,
  getQuestionAnswerSpeechText,
  getQuestionPromptForDisplay,
  getQuestionExplanation,
  getQuestionYearMnemonic,
  getTasksForStage,
  getTermStage,
  isQuestionDue,
  learningStages,
  normalizeReviewSettings,
  resolveSubjectReviewSettings,
  rateQuestion,
  rescheduleReviewProgress,
  restoreRatingUndoSnapshot,
  selectedStageList,
  shuffleTasks,
  shouldHideTerm,
  usesStagedClassicalChineseMeaning,
} from "./learning-engine.js";
import {
  deleteCloudStudySession,
  getStoredAccessKey,
  importCloudProgress,
  loadCloudState,
  mindsetResumeStartIndex,
  normalizeListeningPauseSeconds,
  normalizeListeningQuestionIntervalSeconds,
  normalizeSetupPreferences,
  normalizeSpeechParts,
  normalizeStudySession,
  requestCloudRatingSound,
  switchStudySessionMode,
  resetCloudProgress,
  requestCloudSpeech,
  saveCloudStudyActivity,
  saveCloudStudyAnswer,
  saveCloudStudyRoutine,
  saveCloudSettings,
  saveCloudStudySession,
  saveCloudStudyTime,
  undoCloudStudyActivity,
} from "./original-session.js?v=0.446";
import {
  createHistorySpeechReadings,
  createSpeechController,
  createVocabularyAutomaticAnswerSequence,
  createVocabularySpeechGroups,
  prepareClassicalChineseSpeechText,
  prepareMnemonicDisplayText,
  prepareMnemonicSpeechText,
  vocabularySpeechLayoutByStage,
} from "./speech.js?v=0.446";
import {
  loadSpeechSettings as loadStoredSpeechSettings,
  getSubjectSpeechSettings,
  normalizeSubjectSpeechRate,
  saveSpeechSettings as saveStoredSpeechSettings,
} from "./speech-settings.js";
import {
  addStudySeconds,
  defaultStudyTimeLimitSeconds,
  formatStudyDuration,
  normalizeStudyTimeLimitSeconds,
} from "./study-time.js";
import {
  createSessionDatasetVersion,
  mergeDeckProgress,
  normalizeDeckSelection,
} from "./deck-selection.js?v=0.446";
import {
  applyStudyRoutineMultiplier,
  applyStudyRoutineVideoSkip,
  assignStudyRoutineVideo,
  completeStudyRoutineVideo,
  continueStudyRoutineOnDate,
  countsTowardStudyRoutine,
  createStudyRoutineRun,
  currentStudyRoutineItem,
  defaultStudyRoutineOvertimeSeconds,
  drawStudyRoutineVideo,
  normalizeStudyRoutineOvertimeSeconds,
  normalizeStudyRoutineMultiplier,
  normalizeStudyRoutineRun,
  recordStudyRoutineQuestion,
  reviseStudyRoutineListeningRating,
  scaleStudyRoutinePlan,
  skipStudyRoutineItem,
  setStudyRoutineQuestionTarget,
  studyRoutineDeckTargetReachedWith,
  studyRoutineTotals,
  studyRoutineUsesDeckTarget,
} from "./study-routine.js";
import { createRatingSoundPlayer } from "./rating-sound.js?v=0.446";
import { createAutoSave } from "./settings-autosave.js?v=0.446";
import {
  defaultRatingSoundVolume,
  normalizeRatingSounds,
  normalizeRatingSoundVolume,
  ratingSoundKeys,
} from "./rating-sound-settings.js";
import {
  addRatingCount,
  createEmptyRatingCounts,
  normalizeRatingCounts,
} from "./rating-results.js";
import { createQuestionAnalysisSnapshot } from "./analysis-core.js";

function loadSpeechSettings() {
  const settings = originalSettings();
  return getSubjectSpeechSettings(
    settings ?? loadStoredSpeechSettings(),
    state.activeSubjectId,
    settings?.setupPreferences ?? state.setupPreferences,
  );
}
function saveSpeechSettings(settings) {
  if (!isOriginalSession()) saveStoredSpeechSettings(settings);
}

let originalDeck = null;
let originalPreviousSettings = null;

const elements = {
  homeLink: document.querySelector("#home-link"),
  loadingPanel: document.querySelector("#loading-panel"),
  subjectPanel: document.querySelector("#subject-panel"),
  subjectOptions: document.querySelector("#subject-options"),
  routineDashboard: document.querySelector("#routine-dashboard"),
  routineDashboardTitle: document.querySelector("#routine-dashboard-title"),
  routineDashboardSummary: document.querySelector("#routine-dashboard-summary"),
  routineDashboardProgress: document.querySelector("#routine-dashboard-progress"),
  routineDashboardCount: document.querySelector("#routine-dashboard-count"),
  routineDashboardList: document.querySelector("#routine-dashboard-list"),
  routineMultiplier: document.querySelector("#routine-multiplier"),
  routineMultiplierOutput: document.querySelector("#routine-multiplier-output"),
  routineMultiplierStatus: document.querySelector("#routine-multiplier-status"),
  routineSkipVideos: document.querySelector("#routine-skip-videos"),
  startRoutine: document.querySelector("#start-routine"),
  continueRoutine: document.querySelector("#continue-routine"),
  skipRoutineItem: document.querySelector("#skip-routine-item"),
  setupPanel: document.querySelector("#setup-panel"),
  setupTitle: document.querySelector("#setup-title"),
  routineSetupBanner: document.querySelector("#routine-setup-banner"),
  routineSetupTitle: document.querySelector("#routine-setup-title"),
  routineSetupProgress: document.querySelector("#routine-setup-progress"),
  routineSetupSkip: document.querySelector("#routine-setup-skip"),
  studyShell: document.querySelector("#study-shell"),
  studyMenuTrigger: document.querySelector("#study-menu-trigger"),
  studyMenuLayer: document.querySelector("#study-menu-layer"),
  studyMenuBackdrop: document.querySelector("#study-menu-backdrop"),
  studyMenuClose: document.querySelector("#study-menu-close"),
  studyMenuSetup: document.querySelector("#study-menu-setup"),
  studyMenuHome: document.querySelector("#study-menu-home"),
  studyMenuSettings: document.querySelector("#study-menu-settings"),
  studyMenuStatus: document.querySelector("#study-menu-status"),
  studyMenuSpeechRate: document.querySelector("#study-menu-speech-rate"),
  studyMenuSpeechRateOutput: document.querySelector(
    "#study-menu-speech-rate-output",
  ),
  studyMenuQuestionIntervalSeconds: document.querySelector(
    "#study-menu-question-interval-seconds",
  ),
  studyMenuReviewShared: document.querySelector(
    "#study-menu-review-shared",
  ),
  studyMenuReviewCustom: document.querySelector(
    "#study-menu-review-custom",
  ),
  studyMenuReviewScopeNote: document.querySelector(
    "#study-menu-review-scope-note",
  ),
  studyMenuAgainValue: document.querySelector("#study-menu-again-value"),
  studyMenuAgainUnit: document.querySelector("#study-menu-again-unit"),
  studyMenuHardValue: document.querySelector("#study-menu-hard-value"),
  studyMenuHardUnit: document.querySelector("#study-menu-hard-unit"),
  studyMenuGoodValue: document.querySelector("#study-menu-good-value"),
  studyMenuGoodUnit: document.querySelector("#study-menu-good-unit"),
  studyMenuEasyValue: document.querySelector("#study-menu-easy-value"),
  studyMenuEasyUnit: document.querySelector("#study-menu-easy-unit"),
  errorPanel: document.querySelector("#error-panel"),
  errorMessage: document.querySelector("#error-message"),
  retryButton: document.querySelector("#retry-button"),
  deckFilter: document.querySelector("#deck-filter"),
  chapterField: document.querySelector("#chapter-field"),
  chapterFilter: document.querySelector("#chapter-filter"),
  macroRegionField: document.querySelector("#macro-region-field"),
  macroRegionLabel: document.querySelector("#macro-region-label"),
  macroRegionFilter: document.querySelector("#macro-region-filter"),
  regionDetailField: document.querySelector("#region-detail-field"),
  regionDetailLabel: document.querySelector("#region-detail-label"),
  regionDetailFilter: document.querySelector("#region-detail-filter"),
  categoryField: document.querySelector("#category-field"),
  categoryLabel: document.querySelector("#category-label"),
  categoryFilter: document.querySelector("#category-filter"),
  excludeTimeQuestions: document.querySelector("#exclude-time-questions"),
  questionTypeField: document.querySelector("#question-type-field"),
  questionTypeOptions: document.querySelector("#question-type-options"),
  questionTypeSummary: document.querySelector("#question-type-summary"),
  timeQuestionField: document.querySelector("#time-question-field"),
  questionStyleFilter: document.querySelector("#question-style-filter"),
  questionAmountField: document.querySelector("#question-amount-field"),
  questionAmountFilter: document.querySelector("#question-amount-filter"),
  studyModeOptions: document.querySelectorAll('input[name="study-mode"]'),
  setupShuffle: document.querySelector("#setup-shuffle"),
  setupReviewShared: document.querySelector("#setup-review-shared"),
  setupReviewCustom: document.querySelector("#setup-review-custom"),
  setupAgainValue: document.querySelector("#setup-again-value"),
  setupAgainUnit: document.querySelector("#setup-again-unit"),
  setupHardValue: document.querySelector("#setup-hard-value"),
  setupHardUnit: document.querySelector("#setup-hard-unit"),
  setupGoodValue: document.querySelector("#setup-good-value"),
  setupGoodUnit: document.querySelector("#setup-good-unit"),
  setupEasyValue: document.querySelector("#setup-easy-value"),
  setupEasyUnit: document.querySelector("#setup-easy-unit"),
  selectionSummary: document.querySelector("#selection-summary"),
  setupRoundProgress: document.querySelector("#setup-round-progress"),
  resumeStudy: document.querySelector("#resume-study"),
  questionLimit: document.querySelector("#question-limit"),
  questionLimitLabel: document.querySelector("#question-limit-label"),
  routineQuestionLimitNote: document.querySelector("#routine-question-limit-note"),
  sequentialField: document.querySelector("#sequential-study-field"),
  sequentialStudy: document.querySelector("#sequential-study"),
  sequentialOrder: document.querySelector("#sequential-order"),
  sequentialStatus: document.querySelector("#sequential-status"),
  questionLimitField: document.querySelector("#question-limit-field"),
  startStudy: document.querySelector("#start-study"),
  resetProgress: document.querySelector("#reset-progress"),
  changeSubject: document.querySelector("#change-subject"),
  routineVideoPanel: document.querySelector("#routine-video-panel"),
  routineVideoEyebrow: document.querySelector("#routine-video-eyebrow"),
  routineVideoTitle: document.querySelector("#routine-video-title"),
  routineVideoAuthor: document.querySelector("#routine-video-author"),
  routineVideoPlayerFrame: document.querySelector("#routine-video-player-frame"),
  routineVideoMessage: document.querySelector("#routine-video-message"),
  routineVideoComplete: document.querySelector("#routine-video-complete"),
  routineVideoYoutubeLink: document.querySelector("#routine-video-youtube-link"),
  routineVideoHome: document.querySelector("#routine-video-home"),
  mindsetPlayerPanel: document.querySelector("#mindset-player-panel"),
  mindsetPosition: document.querySelector("#mindset-position"),
  mindsetStudyTime: document.querySelector("#mindset-study-time"),
  mindsetText: document.querySelector("#mindset-text"),
  mindsetErrorMessage: document.querySelector("#mindset-error-message"),
  mindsetSpeechRate: document.querySelector("#mindset-speech-rate"),
  mindsetSpeechRateOutput: document.querySelector("#mindset-speech-rate-output"),
  mindsetIntervalSeconds: document.querySelector("#mindset-interval-seconds"),
  mindsetPrevious: document.querySelector("#mindset-previous"),
  mindsetToggle: document.querySelector("#mindset-toggle"),
  mindsetStartChoice: document.querySelector("#mindset-start-choice"),
  mindsetResume: document.querySelector("#mindset-resume"),
  mindsetStartOver: document.querySelector("#mindset-start-over"),
  mindsetNext: document.querySelector("#mindset-next"),
  mindsetEdit: document.querySelector("#mindset-edit"),
  mindsetHome: document.querySelector("#mindset-home"),
  mindsetSkip: document.querySelector("#mindset-skip"),
  mindsetCompletionPanel: document.querySelector("#mindset-completion-panel"),
  mindsetCompletionMessage: document.querySelector("#mindset-completion-message"),
  mindsetCompletionTime: document.querySelector("#mindset-completion-time"),
  mindsetRestart: document.querySelector("#mindset-restart"),
  mindsetCompletionHome: document.querySelector("#mindset-completion-home"),
  cloudStatus: document.querySelector("#cloud-status"),
  subjectName: document.querySelector("#subject-name"),
  contextCard: document.querySelector("#context-card"),
  stageName: document.querySelector("#stage-name"),
  termTitle: document.querySelector("#term-title"),
  termReading: document.querySelector("#term-reading"),
  overallProgress: document.querySelector("#overall-progress"),
  passProgress: document.querySelector("#pass-progress"),
  termProgress: document.querySelector("#term-progress"),
  routineProgress: document.querySelector("#routine-progress"),
  queueProgress: document.querySelector("#queue-progress"),
  studyTime: document.querySelector("#study-time"),
  launchStudyTime: document.querySelector("#launch-study-time"),
  progressBar: document.querySelector("#progress-bar"),
  questionCard: document.querySelector("#question-card"),
  questionNumber: document.querySelector("#question-number"),
  questionHeading: document.querySelector(".question-heading"),
  questionSpokenBlock: document.querySelector(".question-spoken-block"),
  questionText: document.querySelector("#question-text"),
  questionMap: document.querySelector("#question-map"),
  questionReading: document.querySelector("#question-reading"),
  questionSpeech: document.querySelector("#question-speech"),
  answerPanel: document.querySelector("#answer-panel"),
  answerText: document.querySelector("#answer-text"),
  answerSpeech: document.querySelector("#answer-speech"),
  aiQuestionButton: document.querySelector("#ai-question-button"),
  aiQuestionDialog: document.querySelector("#ai-question-dialog"),
  vocabularySpeechGroups: document.querySelector("#vocabulary-speech-groups"),
  vocabularySpeechButtons: document.querySelectorAll("[data-vocabulary-speech]"),
  answerNote: document.querySelector("#answer-note"),
  termOverview: document.querySelector("#term-overview"),
  termOverviewMain: document.querySelector("#term-overview-main"),
  termOverviewText: document.querySelector("#term-overview-text"),
  yearMnemonic: document.querySelector("#year-mnemonic"),
  yearMnemonicText: document.querySelector("#year-mnemonic-text"),
  yearMnemonicSpeech: document.querySelector("#year-mnemonic-speech"),
  termImage: document.querySelector("#term-image"),
  termImageContent: document.querySelector("#term-image-content"),
  termImageCaption: document.querySelector("#term-image-caption"),
  termImageCreator: document.querySelector("#term-image-creator"),
  termImageLicense: document.querySelector("#term-image-license"),
  termTags: document.querySelector("#term-tags"),
  overviewSpeech: document.querySelector("#overview-speech"),
  actionDock: document.querySelector("#action-dock"),
  actionButtons: document.querySelector("#action-buttons"),
  studyStop: document.querySelector("#study-stop"),
  backAction: document.querySelector("#back-action"),
  nextAction: document.querySelector("#next-action"),
  ratingButtons: document.querySelector("#rating-buttons"),
  ratingActions: document.querySelectorAll("[data-rating]"),
  listeningDock: document.querySelector("#listening-dock"),
  listeningRatingButtons: document.querySelector("#listening-rating-buttons"),
  listeningBackAction: document.querySelector("#listening-back-action"),
  listeningToggleAction: document.querySelector("#listening-toggle-action"),
  listeningNextAction: document.querySelector("#listening-next-action"),
  completionCard: document.querySelector("#completion-card"),
  completionEyebrow: document.querySelector("#completion-eyebrow"),
  completionTitle: document.querySelector("#completion-title"),
  completionMessage: document.querySelector("#completion-message"),
  completionRoundProgress: document.querySelector("#completion-round-progress"),
  completionReturn: document.querySelector("#completion-return"),
  completionHome: document.querySelector("#completion-home"),
  routineResultSummary: document.querySelector("#routine-result-summary"),
  routineResultPrimaryLabel: document.querySelector("#routine-result-primary-label"),
  routineResultQuestions: document.querySelector("#routine-result-questions"),
  routineResultTime: document.querySelector("#routine-result-time"),
  routineResultTotal: document.querySelector("#routine-result-total"),
  ratingResultSummary: document.querySelector("#rating-result-summary"),
  ratingResultAgain: document.querySelector("#rating-result-again"),
  ratingResultHard: document.querySelector("#rating-result-hard"),
  ratingResultGood: document.querySelector("#rating-result-good"),
  ratingResultEasy: document.querySelector("#rating-result-easy"),
  unlockNotice: document.querySelector("#unlock-notice"),
  listeningPlaybackFeedback: document.querySelector(
    "#listening-playback-feedback",
  ),
};

const state = {
  catalog: null,
  subjectEntries: [],
  activeSubjectId: "",
  deckEntries: [],
  activeDeckId: "",
  activeDeckIds: [],
  loadedDecks: new Map(),
  questionDeckById: new Map(),
  termDeckById: new Map(),
  sessionDatasetVersion: "",
  deckLoadToken: 0,
  subject: null,
  allTerms: [],
  historySpeechReadings: {},
  terms: [],
  termById: new Map(),
  questionById: new Map(),
  questionImages: new Map(),
  progress: createEmptyProgress(),
  sharedReviewSettings: { ...defaultReviewSettings },
  reviewSettings: { ...defaultReviewSettings },
  cloudReady: false,
  cloudConnected: false,
  cloudError: "",
  saving: false,
  queue: [],
  currentTask: null,
  sessionTasks: [],
  unseenQuestionIds: new Set(),
  retryQuestionIds: new Set(),
  sessionRoundId: "",
  completedRoundCount: 0,
  sessionStartedAt: null,
  activeSession: false,
  savedSessions: createEmptySavedSessions(),
  answerVisible: false,
  classicalChineseReadingVisible: false,
  shuffleEnabled: false,
  listeningPauseSeconds: 0,
  listeningQuestionIntervalSeconds: 0,
  studyTimeLimitSeconds: defaultStudyTimeLimitSeconds,
  studyRoutineOvertimeSeconds: defaultStudyRoutineOvertimeSeconds,
  routineOvertimeEndsAt: null,
  speechParts: normalizeSpeechParts(),
  setupPreferences: normalizeSetupPreferences(),
  routineRun: null,
  routineStudyDate: "",
  inRoutine: false,
  routineCompletionAction: "",
  routineTransition: null,
  routineVideoStartedAt: 0,
  routineVideoCompleting: false,
  standaloneVideoMode: false,
  studyMode: "memorize",
  vocabularyStreamEnabled: false,
  vocabularyStreamRows: [],
  vocabularyStreamRatingSaving: false,
  listeningPaused: false,
  // 暗記モードの3語表示で、タップやスワイプにより自動の読み上げを止めているか。
  vocabularyStreamSpeechPaused: false,
  inlineEditing: false,
  pendingListeningActivity: null,
  listeningTimer: null,
  listeningRunId: 0,
  excludeTimeQuestions: true,
  selectedQuestionTypes: null,
  selectedStage: "",
  questionAmountMode: "all",
  answeredThisSession: 0,
  questionLimit: null,
  questionBatch: null,
  sequentialEnabled: false,
  sequentialDeckOrder: [],
  questionLimitStart: 0,
  questionLimitRatings: createEmptyRatingCounts(),
  questionLimitSeconds: 0,
  ratingCounts: createEmptyRatingCounts(),
  studySeconds: 0,
  screenStudySeconds: 0,
  studyTimeEventId: "",
  studyTimeSavedSeconds: 0,
  unlockMessage: "",
  history: [],
  answerRevealedAt: 0,
  studyMenuOpen: false,
  resumeListeningAfterMenu: false,
  mindsetOrder: [],
  mindsetIndex: 0,
  mindsetPaused: true,
  mindsetSpeechComplete: false,
  mindsetItemCompleted: false,
  mindsetChoosingStart: false,
  lateListeningRating: null,
  mindsetSaving: false,
  mindsetTimer: null,
  mindsetRunId: 0,
  mindsetErrorMessage: "",
  mindsetStudySeconds: 0,
  mindsetScreenStudySeconds: 0,
};

const historyLimit = 200;
const halfScreenRatingDelay = 400;
let setupPreferenceSave = Promise.resolve();
let setupPreferenceSaveVersion = 0;
let speechPartsSaveVersion = 0;
let speechPartNoticeTimer = null;
let listeningPlaybackFeedbackTimer = null;
let catalogReady = Promise.resolve();
let initialSettingsReady = Promise.resolve();
let initialSettingsLoading = true;
let questionImagesReady = null;
const answerVisuals = createAnswerVisuals({ root: document.querySelector("#answer-map"), dialog: document.querySelector("#answer-map-dialog"), fetchJson, getDataUrl });
let routeQueue = Promise.resolve();
let routeRequest = 0;
let routeChanging = false;
let visiblePanel = null;
let pageHiding = false;
let startingStudy = false;
let deckSelectionUpdating = false;
let pendingDeckSelection = null;
let studySessionSave = Promise.resolve();
let vocabularyStreamRatingPreparation = Promise.resolve();
let studySessionSaveVersion = 0;
// 聞き流しで終えた問題の保存は、次の問題を読み上げながら古い順に送る。
// 失敗したら回数を進め、それより後に並んでいた保存は送らずに捨てる。
const listeningSaves = { tail: Promise.resolve(), pending: [], failures: 0 };
// 評価の保存中も学習画面のボタンは押せるようにし、その間に押された操作は保存が終わってから順に行う。
// 保存に失敗して巻き戻した時や区切りの完了画面へ移った時は generation を進め、それより前に押された操作を捨てる。
// 押した行のボタンだけは、その保存中に止める。
const ratingSaves = { pending: new Set(), generation: 0, queue: Promise.resolve() };
const vocabularyStreamSavingRows = new Set();
let studyClockTimer = null;
let studyClockLastTick = 0;
let mindsetStudyClockTimer = null;
let mindsetStudyClockLastTick = 0;
let studyTimeSave = Promise.resolve();
// アプリを閉じると消える「今回」の基準。一周ごとに時間と問題数の累計を覚える。
const launchRoundStarts = new Map();
let listeningTouchStart = null;
let suppressNextListeningClick = false;
let studyMenuLastFocused = null;
let studyMenuCustomReviewDraft = null;
let setupCustomReviewDraft = null;
let routineVideoPlayer = null;
let routineVideoPlayerLoadId = 0;
let youtubePlayerApiPromise = null;
let routinePreferenceSaving = false;
let routineSkipSaving = false;
const speechController = createSpeechController({
  requestCloudAudio: requestCloudSpeech,
  getSettings: loadSpeechSettings,
  getHistoryReadings: () => state.historySpeechReadings,
  onTargetChange: updateSpeechButtons,
});
const ratingSoundPlayer = createRatingSoundPlayer({
  getPlaybackRate: () => loadSpeechSettings().rate,
});
const loadedRatingSoundVersions = new Map();

async function syncRatingSoundSettings(settings = {}) {
  ratingSoundPlayer.setVolume(
    normalizeRatingSoundVolume(settings.ratingSoundVolume),
  );
  const sounds = normalizeRatingSounds(settings.ratingSounds);
  await Promise.all(
    ratingSoundKeys.map(async (rating) => {
      const metadata = sounds[rating];
      if (!metadata) {
        loadedRatingSoundVersions.delete(rating);
        ratingSoundPlayer.clearCustomSound(rating);
        return;
      }
      if (loadedRatingSoundVersions.get(rating) === metadata.updatedAt) {
        return;
      }
      try {
        const audio = await requestCloudRatingSound(rating);
        await ratingSoundPlayer.setCustomSound(rating, await audio.arrayBuffer());
        loadedRatingSoundVersions.set(rating, metadata.updatedAt);
      } catch {
        loadedRatingSoundVersions.delete(rating);
        ratingSoundPlayer.clearCustomSound(rating);
      }
    }),
  );
}

const listeningModes = new Set(["listen-answer"]);
const classicalChineseSubjectId = "classical-chinese";
const mindsetLearningType = "mindset";
const classicalChineseListeningStepDelayMilliseconds = 1000;
// 通信が詰まった時に、失敗で巻き戻る問題数が増えすぎないよう未保存の数を抑える。
const listeningSaveBacklogLimit = 3;
const oneQuestionPerTermMode = "one-per-term";
const studyMenuReviewFields = {
  againSeconds: [elements.studyMenuAgainValue, elements.studyMenuAgainUnit],
  hardSeconds: [elements.studyMenuHardValue, elements.studyMenuHardUnit],
  goodSeconds: [elements.studyMenuGoodValue, elements.studyMenuGoodUnit],
  easySeconds: [elements.studyMenuEasyValue, elements.studyMenuEasyUnit],
};
const setupReviewFields = {
  againSeconds: [elements.setupAgainValue, elements.setupAgainUnit],
  hardSeconds: [elements.setupHardValue, elements.setupHardUnit],
  goodSeconds: [elements.setupGoodValue, elements.setupGoodUnit],
  easySeconds: [elements.setupEasyValue, elements.setupEasyUnit],
};
const vocabularySpeechLabels = {
  word: "英語",
  meaning: "日本語",
  "example-english": "例文英語",
  "example-japanese": "例文日本語",
};
const speechPartDefinitions = {
  history: [
    { key: "question", label: "問題" },
    { key: "answer", label: "回答" },
    { key: "mnemonic", label: "語呂合わせ" },
    { key: "explanation", label: "解説" },
  ],
  vocabulary: [
    { key: "word", label: "英語" },
    { key: "meaning", label: "日本語" },
    { key: "exampleEnglish", label: "例文英語" },
    { key: "exampleJapanese", label: "例文日本語" },
  ],
};

function selectedStudyMode() {
  return [...elements.studyModeOptions].find(option => option.checked)?.value ?? "memorize";
}

function selectedVocabularyStream() {
  return state.subject?.learningType === "vocabulary" &&
    document.querySelector("#vocabulary-stream-enabled").checked;
}

function isVocabularyStream() {
  return state.subject?.learningType === "vocabulary" && state.vocabularyStreamEnabled;
}

function selectedSetupStage() {
  return selectedVocabularyStream() ? "beginner" : elements.questionStyleFilter.value;
}

function setVocabularyStreamScreen(visible) {
  elements.studyShell.classList.toggle("is-vocabulary-stream", visible);
  document.body.classList.toggle("is-vocabulary-stream", visible && !elements.studyShell.classList.contains("is-hidden"));
  document.querySelector("#vocabulary-stream-panel").classList.toggle("is-hidden", !visible);
  if (!visible) state.vocabularyStreamSpeechPaused = false;
}

function createEmptySavedSessions() {
  return { memorize: null, "listen-answer": null };
}

function savedSessionForMode(studyMode = selectedStudyMode()) {
  return state.savedSessions?.[studyMode] ??
    state.savedSessions?.memorize ??
    state.savedSessions?.["listen-answer"] ??
    null;
}

function isCompletedListeningSession(session) {
  return Boolean(
    session?.studyMode === "listen-answer" &&
    session.tasks.length > 0 &&
    !session.currentTask &&
    session.queue.length === 0 &&
    session.retryQuestionIds.length === 0
  );
}

function setSavedSessionForMode(_studyMode, session) {
  state.savedSessions = {
    memorize: session,
    "listen-answer": session,
  };
  return session;
}

function setRoundProgress(roundProgress) {
  state.completedRoundCount = Math.min(
    1_000_000_000,
    Math.max(0, Number.parseInt(roundProgress?.completedCount, 10) || 0),
  );
  updateRoundProgressDisplay();
}

function hasRoundInProgress() {
  return state.activeSession || Boolean(savedSessionForMode());
}

function roundProgressText({ completed = false } = {}) {
  const completedCount = state.completedRoundCount;
  return completed || !hasRoundInProgress()
    ? `${completedCount}周消化・次は${completedCount + 1}周目`
    : `${completedCount}周消化・現在${completedCount + 1}周目`;
}

function updateRoundProgressDisplay() {
  elements.setupRoundProgress.textContent = roundProgressText();
  elements.completionRoundProgress.textContent = roundProgressText({
    completed: !state.activeSession,
  });
}

function supportsOneQuestionPerTerm() {
  return state.subject?.learningType !== "vocabulary" && !state.subject?.simpleQuestions;
}

function termUnitLabel(subject = state.subject) {
  return String(subject?.termUnitLabel ?? "語");
}

function availableQuestionStages() {
  const configured = Array.isArray(state.subject?.availableStages)
    ? state.subject.availableStages.filter((stage) =>
        learningStages.includes(stage),
      )
    : [];
  return configured.length > 0 ? configured : learningStages;
}

// 日本史K・政治経済Kは問題文に対象の用語を含めるため、上部の用語欄を表示しない。
const hiddenTermCardSubjectIds = new Set(["japanese-history-k", "politics-economics-k"]);

// 日本史Kでは、基礎を除いた逆向きの説明と統合説明だけをまとめて選べる。
const combinedQuestionStyleSubjectIds = new Set(["japanese-history-k"]);

function availableQuestionStyles() {
  const stages = availableQuestionStages();
  const combinedStyles = combinedQuestionStyleSubjectIds.has(state.activeSubjectId)
    ? Object.entries(combinedQuestionStyles)
        .filter(([, styleStages]) => styleStages.every((stage) => stages.includes(stage)))
        .map(([style]) => style)
    : [];
  return [...stages, ...combinedStyles];
}

function selectedQuestionAmountMode() {
  return supportsOneQuestionPerTerm() &&
    elements.questionAmountFilter.value === oneQuestionPerTermMode
    ? oneQuestionPerTermMode
    : "all";
}

function usesOneQuestionPerTerm() {
  return state.questionAmountMode === oneQuestionPerTermMode &&
    supportsOneQuestionPerTerm();
}

function cloneTask(task) {
  return task ? { ...task } : null;
}

function selectedDeckIds() {
  return [...elements.setupPanel.querySelectorAll('input[name="deck-filter"]:checked')]
    .map((input) => input.value)
    .filter((deckId) => state.deckEntries.some((deck) => deck.id === deckId));
}

function deckForQuestion(questionId) {
  return state.questionDeckById.get(questionId) ?? null;
}

function datasetVersionForQuestion(questionId) {
  return deckForQuestion(questionId)?.subject.version ?? state.sessionDatasetVersion;
}

function createEventId() {
  return window.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function routineSubjectTitle(subjectId) {
  return state.subjectEntries.find((subject) => subject.id === subjectId)?.title ??
    subjectId;
}

// セット数でくり返した項目には「（2／3セット目）」を添える。
function routineSetText(item) {
  return item?.sets > 1 && item.setRound
    ? `（${item.setRound}／${item.sets}セット目）`
    : "";
}

function routineItemTitle(item) {
  return (item?.kind === "video"
    ? item.videoTitle || "動画をランダム再生"
    : routineSubjectTitle(item?.subjectId)) + routineSetText(item);
}

// 日本史K・世界史SOのように章の中を分けた科目では、デッキを「パート」と呼ぶ。
// マインドセットはデッキを選ばないため、全部の言葉を1回ずつ進めることを「1周」と呼ぶ。
function routineDeckUnitLabel(subjectId) {
  const subject = state.subjectEntries.find((entry) => entry.id === subjectId) ??
    { id: subjectId };
  if (subject.id === "mindset" || subject.learningType === mindsetLearningType) {
    return "周";
  }
  return usesChapterDecks(subject) ? "パート" : "デッキ";
}

function routineUnitLabel(item) {
  return studyRoutineUsesDeckTarget(item)
    ? routineDeckUnitLabel(item.subjectId)
    : "問";
}

function routineItemTarget(item) {
  return studyRoutineUsesDeckTarget(item) ? item.deckTarget : item.questionTarget;
}

function routineItemCompleted(item) {
  return studyRoutineUsesDeckTarget(item)
    ? item.completedDeckIds?.length ?? 0
    : item.completedCount ?? 0;
}

function routineTargetText(item) {
  return `${routineItemTarget(item)}${routineUnitLabel(item)}`;
}

// 問題数・パート数・デッキ数を単位ごとに合計して「300問・2パート」の形で示す。
function routineAmountText(items, { withProgress = false } = {}) {
  const amounts = new Map();
  for (const item of items) {
    if (item.kind !== "study" || item.skipped) continue;
    const unit = routineUnitLabel(item);
    const amount = amounts.get(unit) ?? { completed: 0, target: 0 };
    amount.target += routineItemTarget(item);
    amount.completed += Math.min(routineItemCompleted(item), routineItemTarget(item));
    amounts.set(unit, amount);
  }
  if (amounts.size === 0) return withProgress ? "0 / 0問" : "0問";
  return [...amounts.entries()]
    .map(([unit, amount]) => withProgress
      ? `${amount.completed} / ${amount.target}${unit}`
      : `${amount.target}${unit}`)
    .join("・");
}

function routineItemSummary(item, skipVideos = false) {
  return item?.kind === "video"
    ? skipVideos ? "動画をスキップ" : "動画を1本見る"
    : item.skipped
      ? `${routineTargetText(item)}（今日はスキップ）`
      : routineTargetText(item);
}

function routineSkippedNote(totals) {
  return totals.skippedItems > 0 ? `（${totals.skippedItems}項目は今日はスキップ）` : "";
}

function formatRoutineMultiplier(value) {
  const multiplier = normalizeStudyRoutineMultiplier(value);
  return `${Number.isInteger(multiplier)
    ? multiplier
    : multiplier.toFixed(2).replace(/0$/, "")}倍`;
}

function renderRoutineMultiplierControl(
  value = state.setupPreferences.routineMultiplier,
) {
  const multiplier = normalizeStudyRoutineMultiplier(value);
  const label = formatRoutineMultiplier(multiplier);
  elements.routineMultiplier.value = String(multiplier);
  elements.routineMultiplierOutput.value = label;
  elements.routineMultiplierOutput.textContent = label;
  elements.routineMultiplier.setAttribute("aria-valuetext", label);
}

function syncRoutinePreferences(preferences, studyDate = "") {
  state.setupPreferences = normalizeSetupPreferences(preferences);
  state.routineRun = normalizeStudyRoutineRun(state.setupPreferences.routineRun);
  if (/^\d{4}-\d{2}-\d{2}$/.test(studyDate)) {
    state.routineStudyDate = studyDate;
  }
}

function activeRoutineItem() {
  if (!state.inRoutine) return null;
  const item = currentStudyRoutineItem(state.routineRun);
  return item?.kind === "study" && item.subjectId === state.activeSubjectId
    ? item
    : null;
}

function routineRemainingCount(item = activeRoutineItem()) {
  return item ? Math.max(0, routineItemTarget(item) - routineItemCompleted(item)) : 0;
}

function routineRemainingText(item = activeRoutineItem()) {
  return `${routineRemainingCount(item)}${routineUnitLabel(item)}`;
}

function routineOvertimeCutoffAt() {
  if (!state.inRoutine || isListeningMode() || !state.routineOvertimeEndsAt) {
    return null;
  }
  const cutoffAt = Date.parse(state.routineOvertimeEndsAt);
  return Number.isFinite(cutoffAt) ? cutoffAt : null;
}

function routineOvertimeReviewTasks(cutoffAt) {
  if (!Number.isFinite(cutoffAt)) return [];
  const tasks = state.sessionTasks
    .filter((task) => {
      if (state.unseenQuestionIds.has(task.questionId)) return false;
      const record = state.progress.questions[task.questionId];
      const nextReviewAt = Date.parse(record?.nextReviewAt ?? "");
      return (
        record?.lastAnsweredAt &&
        Number.isFinite(nextReviewAt) &&
        nextReviewAt <= cutoffAt
      );
    });
  const ordered = state.shuffleEnabled ? shuffleTasks(tasks) : tasks.sort((left, right) => {
      const leftAt = Date.parse(
        state.progress.questions[left.questionId]?.nextReviewAt ?? "",
      );
      const rightAt = Date.parse(
        state.progress.questions[right.questionId]?.nextReviewAt ?? "",
      );
      return leftAt - rightAt;
    });
  return ordered.map(cloneTask);
}

function hasPendingRoutineOvertimeReview() {
  return (
    routineOvertimeCutoffAt() !== null &&
    Boolean(state.currentTask || state.queue.length > 0)
  );
}

function clearRoutineOvertime() {
  state.routineOvertimeEndsAt = null;
}

function startRoutineOvertimeIfNeeded(rating, { completedDeckIds = [] } = {}) {
  if (state.questionBatch) return false;
  if (state.sequentialEnabled) return false;
  const item = activeRoutineItem();
  const overtimeSeconds = normalizeStudyRoutineOvertimeSeconds(
    state.studyRoutineOvertimeSeconds,
  );
  // パート数の項目では、今回の一周で目標のパート数へ届く時だけ追加の復習を始める。
  const reachesTarget = studyRoutineUsesDeckTarget(item)
    ? studyRoutineDeckTargetReachedWith(item, completedDeckIds)
    : routineRemainingCount(item) === 1;
  if (
    !item ||
    item.overtimePending ||
    !reachesTarget ||
    overtimeSeconds === 0 ||
    !countsTowardStudyRoutine(rating)
  ) {
    return false;
  }
  const cutoffAt = Date.now() + overtimeSeconds * 1000;
  const reviewTasks = routineOvertimeReviewTasks(cutoffAt);
  if (reviewTasks.length === 0) return false;
  state.routineOvertimeEndsAt = new Date(cutoffAt).toISOString();
  state.activeSession = true;
  state.currentTask = null;
  state.queue = reviewTasks;
  state.currentTask = state.queue.shift() ?? null;
  return true;
}

function renderRoutineDashboard() {
  elements.routineDashboard.classList.toggle("is-hidden", initialSettingsLoading);
  if (initialSettingsLoading) return;
  const run = normalizeStudyRoutineRun(state.routineRun);
  const activeItem = currentStudyRoutineItem(run);
  const routineMultiplier = normalizeStudyRoutineMultiplier(
    state.setupPreferences.routineMultiplier,
  );
  const routineSkipVideos = state.setupPreferences.routineSkipVideos === true;
  const plan = run?.items ?? scaleStudyRoutinePlan(
    state.setupPreferences.routinePlan,
    routineMultiplier,
  );
  const totals = run
    ? studyRoutineTotals(run)
    : plan.reduce(
        (summary, item) => ({
          ...summary,
          target: summary.target + (item.kind === "study" ? item.questionTarget : 0),
          totalItems: summary.totalItems + 1,
          totalVideos: summary.totalVideos + (item.kind === "video" ? 1 : 0),
        }),
        { completed: 0, target: 0, completedItems: 0, totalItems: 0, totalVideos: 0 },
      );
  const completed = Boolean(run && run.currentIndex >= run.items.length);
  const previousDay = Boolean(
    activeItem &&
    state.routineStudyDate &&
    run.studyDate !== state.routineStudyDate,
  );
  const connected = state.cloudConnected && Boolean(state.routineStudyDate);

  renderRoutineMultiplierControl(routineMultiplier);
  elements.routineSkipVideos.checked = routineSkipVideos;
  elements.routineMultiplier.disabled = !connected || routinePreferenceSaving;
  elements.routineSkipVideos.disabled = !connected || routinePreferenceSaving;
  elements.startRoutine.disabled = !connected || !state.catalog || plan.length === 0;
  elements.continueRoutine.disabled = !connected || !state.catalog || !activeItem;
  elements.continueRoutine.classList.toggle("is-hidden", !activeItem);
  elements.startRoutine.textContent = run
    ? completed
      ? "もう一度1番から始める"
      : "1番からやり直す"
    : "1番から始める";
  elements.continueRoutine.textContent = previousDay
    ? "前回の続きを今日進める"
    : "続きから始める";
  const skippable = activeItem?.kind === "study";
  elements.skipRoutineItem.classList.toggle("is-hidden", !skippable);
  elements.skipRoutineItem.disabled =
    !connected || routineSkipSaving || routinePreferenceSaving;
  if (skippable) {
    elements.skipRoutineItem.textContent =
      `${routineSubjectTitle(activeItem.subjectId)}を今日はスキップ`;
  }

  elements.routineDashboardTitle.classList.toggle("is-hidden", Boolean(activeItem));
  elements.routineDashboardSummary.classList.toggle("is-hidden", Boolean(activeItem));

  if (!connected) {
    elements.routineDashboardTitle.textContent = "今日の順番で学習する";
    elements.routineDashboardSummary.textContent =
      "設定ページでCloudflareへ接続すると、毎日のメニューを開始できます。";
  } else if (completed) {
    elements.routineDashboardTitle.textContent = "メニューをすべて完了しました";
    elements.routineDashboardSummary.textContent = routineSkipVideos
      ? `${run.items.length}項目・${routineAmountText(run.items)}を完了し、動画${totals.totalVideos}本をスキップしました。${routineSkippedNote(totals)}`
      : `${run.items.length}項目・${routineAmountText(run.items)}・動画${totals.totalVideos}本をすべて進めました。${routineSkippedNote(totals)}`;
  } else if (activeItem) {
    elements.routineDashboardTitle.textContent = "";
    elements.routineDashboardSummary.textContent = "";
  } else {
    elements.routineDashboardTitle.textContent = "今日の順番で学習する";
    elements.routineDashboardSummary.textContent = routineSkipVideos
      ? `${plan.length}項目・合計${routineAmountText(plan)}のメニューです。動画${totals.totalVideos}本はスキップします。`
      : `${plan.length}項目・合計${routineAmountText(plan)}・動画${totals.totalVideos}本のメニューです。`;
  }

  const itemUnits = run
    ? run.items.map((item) => item.kind === "video"
        ? item.completed || routineSkipVideos ? 1 : 0
        : item.skipped ? 1 : Math.min(1, routineItemCompleted(item) / routineItemTarget(item)))
    : [];
  const completedUnits = itemUnits.reduce((sum, unit) => sum + unit, 0);
  const percent = plan.length > 0 ? (completedUnits / plan.length) * 100 : 0;
  elements.routineDashboardProgress.style.width = `${Math.min(100, percent)}%`;
  // 途中まで進めた項目は数えず、終えた項目（スキップを含む）だけを数える。
  elements.routineDashboardCount.textContent =
    `${itemUnits.filter((unit) => unit >= 1).length}／${plan.length}`;
  const previewStart = activeItem ? run.currentIndex : 0;
  const previewItems = plan.slice(previewStart, previewStart + 6);
  elements.routineDashboardList.replaceChildren(
    ...previewItems.map((item, index) => {
      const listItem = document.createElement("li");
      listItem.classList.toggle("is-current", index === 0 && Boolean(activeItem));
      listItem.textContent =
        `${previewStart + index + 1}. ${routineItemTitle(item)} ${routineItemSummary(item, routineSkipVideos)}`;
      return listItem;
    }),
  );
}

function renderRoutineSetupContext() {
  const item = activeRoutineItem();
  elements.routineSetupBanner.classList.toggle("is-hidden", !item);
  elements.routineProgress.classList.toggle("is-hidden", !item);
  if (!item) return;
  const run = normalizeStudyRoutineRun(state.routineRun);
  elements.routineSetupTitle.textContent =
    `毎日のメニュー ${run.currentIndex + 1}／${run.items.length}｜${routineSubjectTitle(item.subjectId)}${routineSetText(item)}`;
  const unit = routineUnitLabel(item);
  elements.routineSetupProgress.textContent = studyRoutineUsesDeckTarget(item)
    ? `${routineItemCompleted(item)}／${item.deckTarget}${unit}完了・残り${routineRemainingText(item)}。学習する${unit}を選んで一周し終えると、選んだ${unit}の数だけ進みます。`
    : `${item.completedCount}／${item.questionTarget}問完了・残り${routineRemainingCount(item)}問。今回のデッキと学習方法を選んでください。`;
  elements.routineProgress.textContent = studyRoutineUsesDeckTarget(item)
    ? `メニュー ${routineItemCompleted(item)} / ${item.deckTarget}${unit}`
    : `メニュー ${item.completedCount} / ${item.questionTarget}問`;
  elements.routineSetupSkip.disabled = routineSkipSaving || !state.cloudConnected;
}

async function persistRoutineRun(run) {
  const saved = await saveCloudStudyRoutine({ routineRun: run });
  syncRoutinePreferences(saved.setupPreferences, saved.studyDate);
  return state.routineRun;
}

async function saveRoutineMultiplier() {
  if (!state.cloudConnected || !state.routineStudyDate || routinePreferenceSaving) {
    return;
  }
  const multiplier = normalizeStudyRoutineMultiplier(
    elements.routineMultiplier.value,
  );
  const currentMultiplier = normalizeStudyRoutineMultiplier(
    state.setupPreferences.routineMultiplier,
  );
  if (multiplier === currentMultiplier) {
    renderRoutineMultiplierControl(currentMultiplier);
    return;
  }
  const adjustedRun = state.routineRun
    ? applyStudyRoutineMultiplier(state.routineRun, multiplier)
    : null;
  routinePreferenceSaving = true;
  elements.routineMultiplier.disabled = true;
  elements.routineSkipVideos.disabled = true;
  elements.routineMultiplierStatus.classList.remove("is-error");
  elements.routineMultiplierStatus.textContent =
    "学習量をCloudflareへ保存しています。";
  try {
    const saved = await saveCloudStudyRoutine({
      routineMultiplier: multiplier,
      ...(adjustedRun ? { routineRun: adjustedRun } : {}),
    });
    syncRoutinePreferences(saved.setupPreferences, saved.studyDate);
    elements.routineMultiplierStatus.textContent =
      `${formatRoutineMultiplier(multiplier)}で保存しました。`;
  } catch (error) {
    elements.routineMultiplierStatus.textContent = error.message;
    elements.routineMultiplierStatus.classList.add("is-error");
  } finally {
    routinePreferenceSaving = false;
    renderRoutineDashboard();
  }
}

async function saveRoutineVideoSkip() {
  if (!state.cloudConnected || !state.routineStudyDate || routinePreferenceSaving) {
    return;
  }
  const skipVideos = elements.routineSkipVideos.checked;
  if (skipVideos === (state.setupPreferences.routineSkipVideos === true)) {
    return;
  }
  const adjustedRun = state.routineRun
    ? applyStudyRoutineVideoSkip(state.routineRun, skipVideos)
    : null;
  routinePreferenceSaving = true;
  elements.routineMultiplier.disabled = true;
  elements.routineSkipVideos.disabled = true;
  elements.routineMultiplierStatus.classList.remove("is-error");
  elements.routineMultiplierStatus.textContent =
    "動画のスキップ設定をCloudflareへ保存しています。";
  try {
    const saved = await saveCloudStudyRoutine({
      routineSkipVideos: skipVideos,
      ...(adjustedRun ? { routineRun: adjustedRun } : {}),
    });
    syncRoutinePreferences(saved.setupPreferences, saved.studyDate);
    elements.routineMultiplierStatus.textContent = "";
  } catch (error) {
    elements.routineMultiplierStatus.textContent = error.message;
    elements.routineMultiplierStatus.classList.add("is-error");
  } finally {
    routinePreferenceSaving = false;
    renderRoutineDashboard();
  }
}

function restoreRoutineRun(run) {
  state.routineRun = normalizeStudyRoutineRun(run);
  state.setupPreferences = normalizeSetupPreferences({
    ...state.setupPreferences,
    routineRun: state.routineRun,
  });
}

function recordActiveRoutineQuestion(
  questionId,
  studySeconds = 0,
  rating = "",
  options = {},
) {
  const item = activeRoutineItem();
  if (!item) return null;
  const change = recordStudyRoutineQuestion(
    state.routineRun,
    state.activeSubjectId,
    datasetVersionForQuestion(questionId),
    questionId,
    studySeconds,
    rating,
    { ...options, uniqueQuestions: Boolean(state.questionBatch) },
  );
  if (!change.changed) return change;
  restoreRoutineRun(change.run);
  return change;
}

function renderRatingResult(value = state.ratingCounts) {
  const counts = normalizeRatingCounts(value);
  elements.ratingResultSummary.classList.remove("is-hidden");
  elements.ratingResultAgain.textContent = `${counts.again}回`;
  elements.ratingResultHard.textContent = `${counts.hard}回`;
  elements.ratingResultGood.textContent = `${counts.good}回`;
  elements.ratingResultEasy.textContent = `${counts.easy}回`;
}

function showRoutineStepCompletion(change) {
  ratingSaves.generation += 1;
  setVocabularyStreamScreen(false);
  clearRoutineOvertime();
  stopListeningSequence();
  stopStudyClock();
  state.listeningPaused = true;
  state.routineTransition = change;
  state.routineCompletionAction = change.nextItem ? "next" : "done";
  elements.contextCard.classList.add("is-hidden");
  elements.questionCard.classList.add("is-hidden");
  elements.actionDock.classList.add("is-hidden");
  elements.listeningDock.classList.add("is-hidden");
  elements.completionCard.classList.remove("is-hidden");
  elements.completionReturn.classList.remove("is-hidden");
  elements.routineResultSummary.classList.remove("is-hidden");
  renderRatingResult(change.completedItem.ratingCounts);
  elements.routineResultPrimaryLabel.textContent = "進めた問題";
  elements.completionEyebrow.textContent = "メニューの1項目を完了";
  const completedByDecks = studyRoutineUsesDeckTarget(change.completedItem);
  elements.completionTitle.textContent = completedByDecks
    ? `${routineSubjectTitle(change.completedItem.subjectId)}を${routineItemCompleted(change.completedItem)}${routineUnitLabel(change.completedItem)}進めました`
    : `${routineSubjectTitle(change.completedItem.subjectId)}を${change.completedItem.questionTarget}問進めました`;
  const totals = studyRoutineTotals(change.run);
  elements.routineResultQuestions.textContent =
    `${change.completedItem.completedCount}問`;
  elements.routineResultTime.textContent =
    formatStudyDuration(change.completedItem.studySeconds);
  elements.routineResultTotal.textContent =
    routineAmountText(change.run.items, { withProgress: true });
  if (change.nextItem) {
    elements.completionMessage.textContent = change.nextItem.kind === "video"
      ? "次は登録動画から重複なく選ばれた1本を見ます。"
      : `次は${routineSubjectTitle(change.nextItem.subjectId)}を${routineTargetText(change.nextItem)}進めます。開始前にデッキや学習方法を選べます。`;
    elements.completionReturn.textContent = "次の学習内容を選ぶ";
    elements.completionHome.classList.remove("is-hidden");
  } else {
    elements.completionEyebrow.textContent = "毎日のメニュー完了";
    elements.completionMessage.textContent =
      `${change.run.items.length}項目・${routineAmountText(change.run.items)}・動画${totals.totalVideos}本をすべて進めました。${routineSkippedNote(totals)}`;
    elements.completionReturn.textContent = "科目選択へ戻る";
    elements.completionHome.classList.add("is-hidden");
  }
}

function destroyRoutineVideoPlayer() {
  routineVideoPlayerLoadId += 1;
  if (routineVideoPlayer?.destroy) {
    routineVideoPlayer.destroy();
  }
  routineVideoPlayer = null;
  elements.routineVideoPlayerFrame.replaceChildren();
}

function loadYouTubePlayerApi() {
  if (globalThis.YT?.Player) return Promise.resolve(globalThis.YT);
  if (youtubePlayerApiPromise) return youtubePlayerApiPromise;
  youtubePlayerApiPromise = new Promise((resolve, reject) => {
    const previousReady = globalThis.onYouTubeIframeAPIReady;
    globalThis.onYouTubeIframeAPIReady = () => {
      previousReady?.();
      resolve(globalThis.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => reject(new Error("YouTubeの再生機能を読み込めませんでした。"));
    document.head.append(script);
  });
  return youtubePlayerApiPromise;
}

async function createRoutineVideoPlayer(video) {
  const loadId = ++routineVideoPlayerLoadId;
  const holder = document.createElement("div");
  holder.id = `routine-video-player-${loadId}`;
  elements.routineVideoPlayerFrame.replaceChildren(holder);
  const YT = await loadYouTubePlayerApi();
  if (loadId !== routineVideoPlayerLoadId) return;
  routineVideoPlayer = new YT.Player(holder, {
    host: "https://www.youtube-nocookie.com",
    videoId: video.youtubeId,
    playerVars: {
      playsinline: 1,
      rel: 0,
      enablejsapi: 1,
      origin: window.location.origin,
    },
    events: {
      onStateChange(event) {
        if (event.data === YT.PlayerState.ENDED) {
          if (state.standaloneVideoMode) {
            elements.routineVideoMessage.textContent =
              "視聴が終わりました。別の動画を選ぶか、科目選択へ戻れます。";
          } else {
            elements.routineVideoMessage.textContent =
              "動画の再生が終わりました。「視聴を完了して次へ」を押してください。";
          }
        }
      },
      onError() {
        elements.routineVideoMessage.textContent = state.standaloneVideoMode
          ? "アプリ内で再生できません。YouTubeで開くか、別の動画を選んでください。"
          : "アプリ内で再生できません。YouTubeで開くか、視聴完了ボタンで次へ進めます。";
        elements.routineVideoMessage.classList.add("is-error");
      },
    },
  });
}

function showRoutineVideoCompletion(change) {
  const totals = studyRoutineTotals(change.run);
  state.activeSession = false;
  state.currentTask = null;
  state.routineTransition = change;
  state.routineCompletionAction = change.nextItem ? "next" : "done";
  showOnly(elements.studyShell);
  elements.contextCard.classList.add("is-hidden");
  elements.questionCard.classList.add("is-hidden");
  elements.actionDock.classList.add("is-hidden");
  elements.listeningDock.classList.add("is-hidden");
  elements.completionCard.classList.remove("is-hidden");
  elements.completionReturn.classList.remove("is-hidden");
  elements.routineResultSummary.classList.remove("is-hidden");
  elements.ratingResultSummary.classList.add("is-hidden");
  elements.completionEyebrow.textContent = change.nextItem
    ? "メニューの動画を完了"
    : "毎日のメニュー完了";
  elements.completionTitle.textContent = "動画を1本視聴しました";
  elements.routineResultPrimaryLabel.textContent = "視聴した動画";
  elements.routineResultQuestions.textContent = "1本";
  elements.routineResultTime.textContent =
    formatStudyDuration(change.completedItem.studySeconds);
  elements.routineResultTotal.textContent =
    `${totals.completedItems} / ${totals.totalItems}項目`;
  if (change.nextItem) {
    elements.completionMessage.textContent = change.nextItem.kind === "video"
      ? "次も登録動画から重複なく選ばれた1本を見ます。"
      : `次は${routineSubjectTitle(change.nextItem.subjectId)}を${routineTargetText(change.nextItem)}進めます。`;
    elements.completionReturn.textContent = "次の学習内容へ進む";
    elements.completionHome.classList.remove("is-hidden");
  } else {
    elements.completionMessage.textContent =
      `${change.run.items.length}項目・${routineAmountText(change.run.items)}・動画${totals.totalVideos}本をすべて進めました。${routineSkippedNote(totals)}`;
    elements.completionReturn.textContent = "科目選択へ戻る";
    elements.completionHome.classList.add("is-hidden");
  }
}

async function completeCurrentRoutineVideo() {
  if (state.routineVideoCompleting) return;
  const elapsedSeconds = state.routineVideoStartedAt > 0
    ? Math.max(0, Math.round((Date.now() - state.routineVideoStartedAt) / 1000))
    : 0;
  const change = completeStudyRoutineVideo(state.routineRun, elapsedSeconds);
  if (!change.changed) return;
  state.routineVideoCompleting = true;
  elements.routineVideoComplete.disabled = true;
  elements.routineVideoMessage.classList.remove("is-error");
  elements.routineVideoMessage.textContent = "視聴完了をCloudflareへ保存しています。";
  try {
    await persistRoutineRun(change.run);
    destroyRoutineVideoPlayer();
    showRoutineVideoCompletion({
      ...change,
      run: state.routineRun,
      nextItem: currentStudyRoutineItem(state.routineRun),
    });
  } catch (error) {
    elements.routineVideoMessage.textContent = error.message;
    elements.routineVideoMessage.classList.add("is-error");
  } finally {
    state.routineVideoCompleting = false;
    elements.routineVideoComplete.disabled = false;
  }
}

async function showRoutineVideoStep() {
  stopListeningSequence();
  stopStudyClock();
  const assignment = assignStudyRoutineVideo(
    state.routineRun,
    state.setupPreferences.routineVideos,
    state.setupPreferences.routineVideoShuffle,
  );
  if (!assignment.video) {
    throw new Error("設定ページでランダム再生する動画を1本以上登録してください。");
  }
  if (assignment.changed) {
    const saved = await saveCloudStudyRoutine({
      routineRun: assignment.run,
      routineVideoShuffle: assignment.videoShuffle,
    });
    syncRoutinePreferences(saved.setupPreferences, saved.studyDate);
  }
  const item = currentStudyRoutineItem(state.routineRun);
  const video = assignment.changed
    ? {
        youtubeId: item.youtubeId,
        title: item.videoTitle,
        authorName: item.videoAuthorName,
      }
    : assignment.video;
  state.routineVideoStartedAt = Date.now();
  state.routineVideoCompleting = false;
  state.standaloneVideoMode = false;
  state.activeSession = false;
  state.currentTask = null;
  state.queue = [];
  elements.subjectName.textContent = "動画";
  elements.routineVideoEyebrow.textContent =
    `毎日のメニュー ${state.routineRun.currentIndex + 1}／${state.routineRun.items.length}｜動画`;
  elements.routineVideoTitle.textContent = video.title;
  elements.routineVideoAuthor.textContent = video.authorName;
  elements.routineVideoMessage.textContent =
    "再生ボタンを押して動画を見てください。見終えたら視聴完了ボタンを押してください。";
  elements.routineVideoMessage.classList.remove("is-error");
  elements.routineVideoYoutubeLink.href =
    `https://www.youtube.com/watch?v=${video.youtubeId}`;
  elements.routineVideoComplete.disabled = false;
  elements.routineVideoComplete.textContent = "視聴を完了して次へ";
  elements.routineVideoHome.textContent = "トップへ戻る";
  showOnly(elements.routineVideoPanel);
  window.scrollTo({ top: 0, behavior: "smooth" });
  try {
    await createRoutineVideoPlayer(video);
  } catch (error) {
    elements.routineVideoMessage.textContent =
      `${error.message} YouTubeで開くか、視聴完了ボタンで次へ進めます。`;
    elements.routineVideoMessage.classList.add("is-error");
  }
}

async function showStandaloneRandomVideo() {
  if (!state.cloudConnected) {
    throw new Error(
      "設定ページでCloudflareへ接続すると、動画をランダム再生できます。",
    );
  }
  stopListeningSequence();
  stopStudyClock();
  destroyRoutineVideoPlayer();
  showOnly(elements.loadingPanel);
  const draw = drawStudyRoutineVideo(
    state.setupPreferences.routineVideos,
    state.setupPreferences.routineVideoShuffle,
  );
  if (!draw.video) {
    throw new Error("設定ページでランダム再生する動画を1本以上登録してください。");
  }
  const saved = await saveCloudStudyRoutine({
    routineVideoShuffle: draw.videoShuffle,
  });
  syncRoutinePreferences(saved.setupPreferences, saved.studyDate);
  state.inRoutine = false;
  state.standaloneVideoMode = true;
  state.routineVideoStartedAt = 0;
  state.routineVideoCompleting = false;
  state.activeSession = false;
  state.currentTask = null;
  state.queue = [];
  elements.subjectName.textContent = "動画";
  elements.routineVideoEyebrow.textContent = "科目選択｜動画をランダム再生";
  elements.routineVideoTitle.textContent = draw.video.title;
  elements.routineVideoAuthor.textContent = draw.video.authorName;
  elements.routineVideoMessage.textContent =
    "再生ボタンを押して動画を見てください。一巡するまで同じ動画は選ばれません。";
  elements.routineVideoMessage.classList.remove("is-error");
  elements.routineVideoYoutubeLink.href =
    `https://www.youtube.com/watch?v=${draw.video.youtubeId}`;
  elements.routineVideoComplete.disabled = false;
  elements.routineVideoComplete.textContent = "別の動画をランダム再生";
  elements.routineVideoHome.textContent = "科目選択へ戻る";
  showOnly(elements.routineVideoPanel);
  window.scrollTo({ top: 0, behavior: "smooth" });
  try {
    await createRoutineVideoPlayer(draw.video);
  } catch (error) {
    elements.routineVideoMessage.textContent =
      `${error.message} YouTubeで開くか、別の動画を選んでください。`;
    elements.routineVideoMessage.classList.add("is-error");
  }
}

async function launchRoutineCurrentStep() {
  const item = currentStudyRoutineItem(state.routineRun);
  if (!item) {
    showSubjectSelection();
    return;
  }
  state.inRoutine = true;
  state.routineCompletionAction = "";
  state.routineTransition = null;
  if (item.kind === "video") {
    await showRoutineVideoStep();
    return;
  }
  await navigateToRoute({ subject: item.subjectId, view: "setup", routine: true });
}

async function startRoutineFromBeginning() {
  if (!state.cloudConnected || !state.routineStudyDate) return;
  if (
    state.routineRun &&
    currentStudyRoutineItem(state.routineRun) &&
    !window.confirm("現在の毎日のメニューを終了し、1番からやり直しますか？")
  ) {
    return;
  }
  elements.startRoutine.disabled = true;
  try {
    const run = createStudyRoutineRun(
      state.setupPreferences.routinePlan,
      state.routineStudyDate,
      undefined,
      state.setupPreferences.routineMultiplier,
      state.setupPreferences.routineSkipVideos,
    );
    await persistRoutineRun(run);
    await launchRoutineCurrentStep();
  } catch (error) {
    elements.errorMessage.textContent = error.message;
    showOnly(elements.errorPanel);
  }
}

async function continueRoutine() {
  const current = normalizeStudyRoutineRun(state.routineRun);
  if (!currentStudyRoutineItem(current)) return;
  elements.continueRoutine.disabled = true;
  try {
    if (current.studyDate !== state.routineStudyDate) {
      await persistRoutineRun(
        continueStudyRoutineOnDate(current, state.routineStudyDate),
      );
    }
    await launchRoutineCurrentStep();
  } catch (error) {
    elements.errorMessage.textContent = error.message;
    showOnly(elements.errorPanel);
  }
}

function setRoutineSkipButtonsDisabled(disabled) {
  elements.skipRoutineItem.disabled = disabled;
  elements.routineSetupSkip.disabled = disabled;
  elements.mindsetSkip.disabled = disabled;
}

// 教科書で済ませた日などに、今の科目を達成扱いにせず飛ばして次の項目へ進める。
// トップでは表示を更新するだけにし、科目の開始画面からは次の項目をそのまま開く。
async function skipCurrentRoutineItem({ launchNext = false, showError } = {}) {
  const item = currentStudyRoutineItem(state.routineRun);
  if (
    routineSkipSaving ||
    state.saving ||
    state.mindsetSaving ||
    !state.cloudConnected ||
    item?.kind !== "study"
  ) {
    return;
  }
  const completed = routineItemCompleted(item);
  const keptRecord = completed > 0
    ? `\n${completed}／${routineTargetText(item)}まで進めた記録はそのまま残ります。`
    : "";
  if (
    !window.confirm(
      `${routineSubjectTitle(item.subjectId)}（${routineTargetText(item)}）を今日はスキップして、次の項目へ進みますか？${keptRecord}`,
    )
  ) {
    return;
  }
  routineSkipSaving = true;
  setRoutineSkipButtonsDisabled(true);
  if (isMindsetMode()) stopMindsetPlayback();
  try {
    // 開始設定の保存が古い進み方で上書きしないよう、送信中の保存を待ってから記録する。
    await Promise.all([
      setupPreferenceSave.catch(() => {}),
      studySessionSave.catch(() => {}),
    ]);
    const change = skipStudyRoutineItem(state.routineRun);
    if (!change.changed) return;
    await persistRoutineRun(change.run);
  } catch (error) {
    showError?.(`スキップを保存できませんでした。${error.message}`);
    return;
  } finally {
    routineSkipSaving = false;
    setRoutineSkipButtonsDisabled(false);
  }
  if (launchNext) {
    await launchRoutineCurrentStep();
  } else {
    renderRoutineDashboard();
  }
}

function updateStudyTimeDisplay() {
  elements.studyTime.textContent = formatStudyDuration(state.studySeconds);
  elements.launchStudyTime.textContent = formatStudyDuration(launchStudySeconds());
  const streamSummary = document.querySelector(".vocabulary-stream-summary");
  if (streamSummary) streamSummary.replaceChildren(...vocabularyStreamSummary());
}

// アプリを開いている間だけの「今回」の時間と問題数。一周ごとに、この起動で最初に
// 表示した時点の累計を基準にし、そこから増えた分を示す。
function launchRoundStart() {
  if (!state.activeSession || !state.sessionRoundId) return null;
  const key = `${state.sessionDatasetVersion}|${state.sessionRoundId}`;
  if (!launchRoundStarts.has(key)) {
    launchRoundStarts.set(key, {
      studySeconds: state.studySeconds,
      answeredCount: state.answeredThisSession,
    });
  }
  return launchRoundStarts.get(key);
}

function launchStudySeconds() {
  const start = launchRoundStart();
  return start ? Math.max(0, state.studySeconds - start.studySeconds) : 0;
}

function launchAnsweredCount() {
  const start = launchRoundStart();
  return start ? Math.max(0, state.answeredThisSession - start.answeredCount) : 0;
}

function updateMindsetStudyTimeDisplay() {
  elements.mindsetStudyTime.textContent = formatStudyDuration(
    state.mindsetStudySeconds,
  );
}

function canCountMindsetStudyTime({ includeHidden = false } = {}) {
  return (
    !elements.mindsetPlayerPanel.classList.contains("is-hidden") &&
    !state.mindsetChoosingStart &&
    Boolean(currentMindset()) &&
    (includeHidden || !document.hidden) &&
    state.mindsetScreenStudySeconds < state.studyTimeLimitSeconds
  );
}

function tickMindsetStudyClock(
  now = window.performance.now(),
  { includeHidden = false } = {},
) {
  if (!canCountMindsetStudyTime({ includeHidden })) {
    mindsetStudyClockLastTick = now;
    return;
  }
  const elapsedSeconds = Math.floor((now - mindsetStudyClockLastTick) / 1000);
  if (elapsedSeconds < 1) return;
  mindsetStudyClockLastTick += elapsedSeconds * 1000;
  const next = addStudySeconds(
    state.mindsetStudySeconds,
    state.mindsetScreenStudySeconds,
    elapsedSeconds,
    state.studyTimeLimitSeconds,
  );
  state.mindsetStudySeconds = next.totalSeconds;
  state.mindsetScreenStudySeconds = next.screenSeconds;
  updateMindsetStudyTimeDisplay();
  if (state.mindsetScreenStudySeconds >= state.studyTimeLimitSeconds) {
    stopMindsetStudyClock({ capture: false });
  }
}

function startMindsetStudyClock() {
  if (
    mindsetStudyClockTimer !== null ||
    !currentMindset() ||
    state.mindsetScreenStudySeconds >= state.studyTimeLimitSeconds
  ) {
    updateMindsetStudyTimeDisplay();
    return;
  }
  mindsetStudyClockLastTick = window.performance.now();
  mindsetStudyClockTimer = window.setInterval(
    () => tickMindsetStudyClock(),
    250,
  );
  updateMindsetStudyTimeDisplay();
}

function stopMindsetStudyClock({ capture = true, includeHidden = false } = {}) {
  if (capture && mindsetStudyClockTimer !== null) {
    tickMindsetStudyClock(window.performance.now(), { includeHidden });
  }
  if (mindsetStudyClockTimer !== null) {
    window.clearInterval(mindsetStudyClockTimer);
    mindsetStudyClockTimer = null;
  }
}

function startNewMindsetStudyScreen() {
  stopMindsetStudyClock();
  state.mindsetScreenStudySeconds = 0;
  updateMindsetStudyTimeDisplay();
  startMindsetStudyClock();
}

function canCountStudyTime({ includeHidden = false } = {}) {
  return (
    state.activeSession &&
    Boolean(state.currentTask) &&
    document.body.classList.contains("is-studying") &&
    (includeHidden || !document.hidden) &&
    !state.saving && !state.inlineEditing &&
    state.screenStudySeconds < state.studyTimeLimitSeconds
  );
}

function tickStudyClock(
  now = window.performance.now(),
  { includeHidden = false } = {},
) {
  if (!canCountStudyTime({ includeHidden })) {
    studyClockLastTick = now;
    return;
  }
  const elapsedSeconds = Math.floor((now - studyClockLastTick) / 1000);
  if (elapsedSeconds < 1) return;
  studyClockLastTick += elapsedSeconds * 1000;
  const next = addStudySeconds(
    state.studySeconds,
    state.screenStudySeconds,
    elapsedSeconds,
    state.studyTimeLimitSeconds,
  );
  state.studySeconds = next.totalSeconds;
  state.screenStudySeconds = next.screenSeconds;
  updateStudyTimeDisplay();
  if (state.screenStudySeconds >= state.studyTimeLimitSeconds) {
    stopStudyClock({ capture: false });
    void queueCurrentStudyTimeSave().catch((error) => {
      state.unlockMessage = error.message;
    });
  }
}

function startStudyClock() {
  if (
    hasReachedQuestionLimit() ||
    studyClockTimer !== null ||
    !state.activeSession ||
    !state.currentTask ||
    state.screenStudySeconds >= state.studyTimeLimitSeconds
  ) {
    updateStudyTimeDisplay();
    return;
  }
  studyClockLastTick = window.performance.now();
  studyClockTimer = window.setInterval(() => tickStudyClock(), 250);
  updateStudyTimeDisplay();
}

function stopStudyClock({ capture = true, includeHidden = false } = {}) {
  if (capture && studyClockTimer !== null) {
    tickStudyClock(window.performance.now(), { includeHidden });
  }
  if (studyClockTimer !== null) {
    window.clearInterval(studyClockTimer);
    studyClockTimer = null;
  }
}

function startNewStudyScreen() {
  stopStudyClock({ capture: false });
  state.classicalChineseReadingVisible = false;
  state.screenStudySeconds = 0;
  state.studyTimeSavedSeconds = 0;
  state.studyTimeEventId = state.activeSession && state.currentTask
    ? createEventId()
    : "";
  updateStudyTimeDisplay();
  startStudyClock();
}

function ensureCurrentStudyScreen() {
  if (!state.activeSession || !state.currentTask) {
    startNewStudyScreen();
    return;
  }
  if (!state.studyTimeEventId) {
    startNewStudyScreen();
    return;
  }
  updateStudyTimeDisplay();
  startStudyClock();
}

function setStudyTerms(terms) {
  state.terms = terms;
  state.termById = new Map(state.terms.map((term) => [term.id, term]));
  state.questionById = new Map(
    state.terms.flatMap((term) =>
      learningStages.flatMap((stage) =>
        (term.stages[stage] ?? []).map((question) => [question.id, question]),
      ),
    ),
  );
}

// 一周の用語の一覧。用語集が変わらない間は同じ一覧を使い回し、途中記録を作るたびに数千件を並べ直さない。
let cachedSessionTermIds = { terms: null, ids: [] };

function sessionTermIds() {
  if (cachedSessionTermIds.terms !== state.terms) {
    cachedSessionTermIds = {
      terms: state.terms,
      ids: state.terms.map((term) => term.id),
    };
  }
  return cachedSessionTermIds.ids;
}

function captureActiveSession() {
  if (!state.activeSession || state.sessionTasks.length === 0) return null;
  return normalizeStudySession({
    schemaVersion: 1,
    roundId: state.sessionRoundId,
    studyMode: state.studyMode,
    vocabularyStreamEnabled: isVocabularyStream(),
    vocabularyStreamRows: isVocabularyStream() ? state.vocabularyStreamRows : [],
    deckIds: state.activeDeckIds,
    excludeTimeQuestions: state.excludeTimeQuestions,
    selectedQuestionTypes: state.selectedQuestionTypes,
    selectedStage: state.selectedStage,
    questionAmountMode: state.questionAmountMode,
    shuffleEnabled: state.shuffleEnabled,
    sequentialEnabled: state.sequentialEnabled,
    deckOrder: state.sequentialDeckOrder,
    questionLimit: state.questionLimit,
    questionBatch: state.questionBatch,
    questionLimitStart: state.questionLimitStart,
    questionLimitRatings: state.questionLimitRatings,
    questionLimitSeconds: state.questionLimitSeconds,
    autoSpeechEnabled: true,
    filters: selectedFilters(),
    termIds: sessionTermIds(),
    tasks: state.sessionTasks,
    queue: state.queue,
    currentTask: state.currentTask,
    unseenQuestionIds: [...state.unseenQuestionIds],
    retryQuestionIds: [...state.retryQuestionIds],
    answeredCount: state.answeredThisSession,
    ratingCounts: state.ratingCounts,
    studySeconds: state.studySeconds,
    screenStudySeconds: state.screenStudySeconds,
    savedScreenStudySeconds: state.studyTimeSavedSeconds,
    studyTimeEventId: state.studyTimeEventId,
    answerVisible: state.answerVisible,
    routineOvertimeEndsAt: state.routineOvertimeEndsAt,
    startedAt: state.sessionStartedAt,
  });
}

function createStudyActivity(questionId, eventId = createEventId()) {
  const subjectEntry = state.subjectEntries.find(
    (subject) => subject.id === state.activeSubjectId,
  );
  const deck = deckForQuestion(questionId);
  const deckEntry = deck?.entry ??
    state.deckEntries.find((item) => item.id === state.activeDeckId);
  return {
    eventId,
    subjectId: state.activeSubjectId,
    subjectTitle: subjectEntry?.title ?? state.subject?.title ?? state.activeSubjectId,
    deckId: deckEntry?.id ?? state.activeDeckId,
    deckTitle: deckDisplayLabel(deckEntry),
    studyMode: state.studyMode,
    questionId,
  };
}

function createRatingActivity(term, question, rating) {
  return {
    ...createStudyActivity(question.id, state.studyTimeEventId || undefined),
    rating,
    analysis: createQuestionAnalysisSnapshot(state.subject, term, question),
  };
}

function captureStudyTimeEntry() {
  if (
    !state.currentTask ||
    !state.studyTimeEventId ||
    state.screenStudySeconds < 1
  ) {
    return null;
  }
  return {
    ...createStudyActivity(
      state.currentTask.questionId,
      state.studyTimeEventId,
    ),
    studySeconds: state.screenStudySeconds,
  };
}

function queueCurrentStudyTimeSave({ keepalive = false } = {}) {
  const timeEntry = captureStudyTimeEntry();
  const activeSession = captureActiveSession();
  if (
    !timeEntry ||
    !activeSession ||
    timeEntry.studySeconds <= state.studyTimeSavedSeconds
  ) {
    return studyTimeSave;
  }
  const session = normalizeStudySession({
    ...activeSession,
    savedScreenStudySeconds: timeEntry.studySeconds,
  });
  const eventId = timeEntry.eventId;
  const savedSeconds = timeEntry.studySeconds;
  const studyMode = session.studyMode;
  const datasetVersion = datasetVersionForQuestion(timeEntry.questionId);
  const sessionDatasetVersion = state.sessionDatasetVersion;
  const saveVersion = ++studySessionSaveVersion;
  studySessionSave = studySessionSave
    .catch(() => {})
    .then(() => saveCloudStudyTime(
      datasetVersion,
      timeEntry,
      session,
      { keepalive, sessionDatasetVersion },
    ))
    .then((saved) => {
      if (state.studyTimeEventId === eventId) {
        state.studyTimeSavedSeconds = Math.max(
          state.studyTimeSavedSeconds,
          savedSeconds,
        );
      }
      if (
        saveVersion === studySessionSaveVersion &&
        state.sessionDatasetVersion === sessionDatasetVersion
      ) {
        setSavedSessionForMode(studyMode, saved.session);
      }
      return saved;
    });
  studyTimeSave = studySessionSave;
  return studyTimeSave;
}

function setSetupControlsFromSession(session) {
  elements.sequentialStudy.checked = session.sequentialEnabled;
  setAvailableSelectValue(elements.macroRegionFilter, session.filters.macroRegion);
  updateRegionDetailOptions();
  setAvailableSelectValue(elements.regionDetailFilter, session.filters.regionDetail);
  setAvailableSelectValue(elements.categoryFilter, session.filters.category);
  setAvailableSelectValue(elements.questionStyleFilter, session.selectedStage);
  setAvailableSelectValue(elements.questionAmountFilter, session.questionAmountMode);
  for (const option of elements.studyModeOptions) {
    option.checked = option.value === session.studyMode;
  }
  document.querySelector("#vocabulary-stream-enabled").checked = session.vocabularyStreamEnabled === true && state.subject?.learningType === "vocabulary";
  elements.excludeTimeQuestions.checked = session.excludeTimeQuestions;
  renderQuestionTypes(resolveQuestionTypes(session.selectedQuestionTypes, session.excludeTimeQuestions, activeSubjectUsesChapterDecks() ? ["short_answer"] : []));
  elements.setupShuffle.checked = session.shuffleEnabled;
}

function restoreActiveSession(value, { updateControls = true } = {}) {
  const session = normalizeStudySession(value);
  if (!session) return false;
  const sessionDeckIds = session.deckIds.length
    ? session.deckIds
    : state.activeDeckIds.length === 1
      ? state.activeDeckIds
      : [];
  if (
    sessionDeckIds.length !== state.activeDeckIds.length ||
    !sessionDeckIds.every((deckId) => state.activeDeckIds.includes(deckId))
  ) {
    return false;
  }
  const termIds = new Set(session.termIds);
  const terms = filterConfiguredQuestions(
    state.allTerms.filter((term) => termIds.has(term.id)),
    session.selectedQuestionTypes, session.excludeTimeQuestions,
  );
  if (terms.length === 0) return false;
  setStudyTerms(terms);
  const taskByQuestionId = new Map(
    session.tasks
      .filter(
        (task) =>
          state.termById.has(task.termId) && state.questionById.has(task.questionId),
      )
      .map((task) => [task.questionId, cloneTask(task)]),
  );
  if (taskByQuestionId.size === 0) return false;
  const currentTask = session.currentTask
    ? taskByQuestionId.get(session.currentTask.questionId) ?? null
    : null;
  const queuedIds = new Set();
  state.queue = session.queue.flatMap((task) => {
    const restored = taskByQuestionId.get(task.questionId);
    if (
      !restored ||
      restored.questionId === currentTask?.questionId ||
      queuedIds.has(restored.questionId)
    ) {
      return [];
    }
    queuedIds.add(restored.questionId);
    return [cloneTask(restored)];
  });
  state.sessionTasks = [...taskByQuestionId.values()].map(cloneTask);
  state.currentTask = cloneTask(currentTask);
  state.unseenQuestionIds = new Set(
    session.unseenQuestionIds.filter((questionId) => taskByQuestionId.has(questionId)),
  );
  state.retryQuestionIds = new Set(
    session.retryQuestionIds.filter((questionId) => taskByQuestionId.has(questionId)),
  );
  state.sessionRoundId = session.roundId || createEventId();
  state.studyMode = session.studyMode;
  state.vocabularyStreamEnabled = session.vocabularyStreamEnabled === true && state.subject?.learningType === "vocabulary";
  state.vocabularyStreamRows = state.vocabularyStreamEnabled ? (session.vocabularyStreamRows ?? []).map(row => ({ ...row })) : [];
  state.excludeTimeQuestions = session.excludeTimeQuestions;
  state.selectedQuestionTypes = session.selectedQuestionTypes;
  state.selectedStage = session.selectedStage;
  state.questionAmountMode = session.questionAmountMode;
  state.shuffleEnabled = session.shuffleEnabled;
  state.sequentialEnabled = session.sequentialEnabled;
  state.sequentialDeckOrder = state.sequentialEnabled
    ? orderedDeckIds(state.activeDeckIds, session.deckOrder) : [];
  state.questionBatch = normalizeQuestionBatch(session.questionBatch, new Set(taskByQuestionId.keys()));
  state.questionLimit = session.questionLimit;
  state.questionLimitStart = session.questionLimitStart;
  state.questionLimitRatings = session.questionLimitRatings;
  state.questionLimitSeconds = session.questionLimitSeconds;
  state.answeredThisSession = session.answeredCount;
  state.ratingCounts = normalizeRatingCounts(session.ratingCounts);
  state.studySeconds = session.studySeconds;
  // 現在の問題が除外されたら、その画面の計時を次の問題へ持ち越さない。
  if (session.currentTask && !currentTask) {
    session.screenStudySeconds = 0;
    session.savedScreenStudySeconds = 0;
    session.studyTimeEventId = "";
    session.answerVisible = false;
  }
  state.screenStudySeconds = Math.min(
    session.screenStudySeconds,
    state.studyTimeLimitSeconds,
  );
  state.studyTimeEventId = session.studyTimeEventId;
  state.studyTimeSavedSeconds = Math.min(
    session.savedScreenStudySeconds,
    state.screenStudySeconds,
  );
  state.answerVisible = session.answerVisible && session.studyMode === "memorize";
  state.routineOvertimeEndsAt = session.routineOvertimeEndsAt;
  state.sessionStartedAt = session.startedAt ?? new Date().toISOString();
  state.activeSession = true;
  setSavedSessionForMode(session.studyMode, session);
  state.history = [];
  state.pendingListeningActivity = null;
  state.answerRevealedAt = 0;
  if (updateControls) setSetupControlsFromSession(session);
  refreshPendingReviewTasks();
  return true;
}

function queueActiveSessionSave() {
  const session = captureActiveSession();
  if (!session) return Promise.resolve(null);
  const studyMode = session.studyMode;
  const sessionDatasetVersion = state.sessionDatasetVersion;
  const saveVersion = ++studySessionSaveVersion;
  studySessionSave = studySessionSave
    .catch(() => {})
    .then(async () => {
      const saved = await saveCloudStudySession(sessionDatasetVersion, session);
      if (
        saveVersion === studySessionSaveVersion &&
        state.sessionDatasetVersion === sessionDatasetVersion
      ) {
        setSavedSessionForMode(studyMode, saved);
      }
      return saved;
    });
  return studySessionSave;
}

function queueActiveStudyActivity(
  activity,
  {
    completeSession = false,
    routineRun,
    session = captureActiveSession(),
    timeEntry = null,
  } = {},
) {
  const studyMode = state.studyMode;
  const datasetVersion = datasetVersionForQuestion(activity.questionId);
  const sessionDatasetVersion = state.sessionDatasetVersion;
  const saveVersion = ++studySessionSaveVersion;
  studySessionSave = studySessionSave
    .catch(() => {})
    .then(async () => {
      const saved = await saveCloudStudyActivity(
        datasetVersion,
        activity,
        session,
        { sessionDatasetVersion, completeSession, routineRun, timeEntry },
      );
      if (
        saveVersion === studySessionSaveVersion &&
        state.sessionDatasetVersion === sessionDatasetVersion
      ) {
        setSavedSessionForMode(studyMode, saved.session);
        setRoundProgress(saved.roundProgress);
      }
      return saved.session;
    });
  return studySessionSave;
}

function addTasksToActiveSession(tasks, { unseen = true } = {}) {
  const knownIds = new Set(state.sessionTasks.map((task) => task.questionId));
  const added = [];
  for (const task of tasks) {
    if (!task || knownIds.has(task.questionId)) continue;
    const cloned = cloneTask(task);
    state.sessionTasks.push(cloned);
    knownIds.add(cloned.questionId);
    if (unseen) state.unseenQuestionIds.add(cloned.questionId);
    added.push(cloned);
  }
  state.queue = enqueueUniqueTasks(
    state.queue,
    state.shuffleEnabled ? shuffleTasks(added) : added,
    state.currentTask ? [state.currentTask.questionId] : [],
  );
}

function ensureUnseenTasksQueued() {
  if (state.questionBatch) { refreshQuestionBatchQueue(); return; }
  if (state.sequentialEnabled) { refreshSequentialQueue(); return; }
  if (routineOvertimeCutoffAt() !== null) return;
  const queuedIds = new Set([
    state.currentTask?.questionId,
    ...state.queue.map((task) => task.questionId),
  ]);
  const missing = state.sessionTasks.filter(
    (task) =>
      state.unseenQuestionIds.has(task.questionId) && !queuedIds.has(task.questionId),
  );
  state.queue.push(...(state.shuffleEnabled ? shuffleTasks(missing) : missing).map(cloneTask));
}

function enqueueDueSessionTasks(now = new Date()) {
  if (state.questionBatch) return;
  if (state.sequentialEnabled) { refreshSequentialQueue(now); return; }
  if (!state.activeSession || isListeningMode()) return;
  if (routineOvertimeCutoffAt() !== null) return;
  const queuedIds = new Set([
    state.currentTask?.questionId,
    ...state.queue.map((task) => task.questionId),
  ]);
  const dueTasks = state.sessionTasks
    .filter((task) => {
      const record = state.progress.questions[task.questionId];
      return (
        record?.lastAnsweredAt &&
        !queuedIds.has(task.questionId) &&
        isQuestionDue(state.progress, task.questionId, now)
      );
    });
  const orderedDueTasks = state.shuffleEnabled
    ? shuffleTasks(dueTasks)
    : dueTasks.sort((left, right) => {
      const leftAt = Date.parse(state.progress.questions[left.questionId]?.nextReviewAt ?? "");
      const rightAt = Date.parse(state.progress.questions[right.questionId]?.nextReviewAt ?? "");
      return leftAt - rightAt;
    });
  state.queue = [...orderedDueTasks.map(cloneTask), ...state.queue];
}

function enqueuePendingRetryTasksImmediately() {
  if (state.questionBatch) { refreshQuestionBatchQueue(); return; }
  if (state.sequentialEnabled) return;
  if (
    !state.activeSession ||
    isListeningMode() ||
    state.retryQuestionIds.size === 0
  ) {
    return;
  }
  const retries = state.sessionTasks.filter(task => state.retryQuestionIds.has(task.questionId));
  state.queue = enqueueRetryTasksImmediately(
    state.queue,
    state.shuffleEnabled ? shuffleTasks(retries) : retries,
    state.retryQuestionIds,
    state.currentTask ? [state.currentTask.questionId] : [],
  );
}

function refreshPendingReviewTasks(now = new Date()) {
  if (state.questionBatch) { refreshQuestionBatchQueue(); return; }
  if (state.sequentialEnabled) { refreshSequentialQueue(now); return; }
  if (!state.activeSession) return;
  const cutoffAt = routineOvertimeCutoffAt();
  const reviewAt = cutoffAt === null ? now : new Date(cutoffAt);
  const staysPending = (questionId) =>
    (!isListeningMode() && state.retryQuestionIds.has(questionId)) ||
    isQuestionDue(state.progress, questionId, reviewAt);
  state.queue = state.queue.filter((task) => staysPending(task.questionId));
  for (const questionId of state.unseenQuestionIds) {
    if (questionId !== state.currentTask?.questionId && !staysPending(questionId)) {
      state.unseenQuestionIds.delete(questionId);
    }
  }
  if (cutoffAt !== null) return;

  // 開始時には期限前だった問題も、設定変更で期限を迎えれば今回の対象に加える。
  const knownTerms = new Set(state.sessionTasks.map((task) => task.termId));
  const newReviewTasks = (usesOneQuestionPerTerm()
    ? createTermQuestionQueue
    : createQuestionQueue)(
    state.terms, state.progress, state.subject.masteryTarget, state.selectedStage, now,
  ).filter((task) =>
    state.progress.questions[task.questionId]?.lastAnsweredAt &&
    (!usesOneQuestionPerTerm() || !knownTerms.has(task.termId)),
  );
  addTasksToActiveSession(newReviewTasks);
  enqueueDueSessionTasks(now);
}

function showPendingRetryImmediately() {
  if (state.currentTask || state.retryQuestionIds.size === 0) return false;
  enqueuePendingRetryTasksImmediately();
  state.currentTask = state.queue.shift() ?? null;
  if (!state.currentTask) return false;
  state.answerVisible = false;
  startNewStudyScreen();
  void queueActiveSessionSave().catch((error) => {
    state.unlockMessage = error.message;
  });
  renderQuestion();
  autoSpeakQuestion();
  return true;
}

function speechPartSubjectKey() {
  return state.subject?.learningType === "vocabulary"
    ? "vocabulary"
    : "history";
}

function currentSpeechPartDefinitions() {
  return speechPartDefinitions[speechPartSubjectKey()];
}

function currentSpeechPartSettings() {
  return state.speechParts[speechPartSubjectKey()];
}

function listeningContentLabel() {
  const settings = currentSpeechPartSettings();
  return currentSpeechPartDefinitions()
    .filter(({ key }) => settings[key])
    .map(({ label }) => label)
    .join("＋");
}

function vocabularySpeechPartKey(group) {
  return {
    word: "word",
    meaning: "meaning",
    "example-english": "exampleEnglish",
    "example-japanese": "exampleJapanese",
  }[group];
}

function currentQuestionSpeechEnabled(question = currentQuestion()) {
  if (isClassicalChineseMeaningQuestion(state.currentTask, question)) {
    return false;
  }
  const settings = currentSpeechPartSettings();
  if (state.subject?.learningType !== "vocabulary") {
    return settings.question;
  }
  const group = vocabularySpeechLayout(question)?.question;
  return Boolean(settings[vocabularySpeechPartKey(group)]);
}

function isListeningMode() {
  return listeningModes.has(state.studyMode);
}

function clearListeningTimer() {
  if (state.listeningTimer !== null) {
    window.clearTimeout(state.listeningTimer);
    state.listeningTimer = null;
  }
}

function stopListeningSequence() {
  state.listeningRunId += 1;
  clearListeningTimer();
  speechController.stop();
}

function hideListeningPlaybackFeedback() {
  if (listeningPlaybackFeedbackTimer !== null) {
    window.clearTimeout(listeningPlaybackFeedbackTimer);
    listeningPlaybackFeedbackTimer = null;
  }
  elements.listeningPlaybackFeedback.classList.add("is-hidden");
}

function showListeningPlaybackFeedback(feedback) {
  if (listeningPlaybackFeedbackTimer !== null) {
    window.clearTimeout(listeningPlaybackFeedbackTimer);
  }
  const isPlayFeedback = feedback === "play";
  elements.listeningPlaybackFeedback.dataset.feedback = isPlayFeedback
    ? "play"
    : "pause";
  elements.listeningPlaybackFeedback.textContent = isPlayFeedback ? "再生" : "Ⅱ";
  elements.listeningPlaybackFeedback.setAttribute(
    "aria-label",
    isPlayFeedback ? "再生" : "一時停止",
  );
  elements.listeningPlaybackFeedback.classList.remove("is-hidden");
  listeningPlaybackFeedbackTimer = window.setTimeout(() => {
    listeningPlaybackFeedbackTimer = null;
    elements.listeningPlaybackFeedback.classList.add("is-hidden");
  }, 1000);
}

function chooseStudyMenuIntervalUnit(seconds) {
  if (seconds % 86400 === 0) return 86400;
  if (seconds % 3600 === 0) return 3600;
  if (seconds % 60 === 0) return 60;
  return 1;
}

function applyReviewSettings() {
  state.reviewSettings = resolveSubjectReviewSettings(
    state.sharedReviewSettings,
    currentSubjectReviewSettings(),
  );
  rescheduleReviewProgress(state.progress, state.reviewSettings);
}

function currentSubjectReviewSettings() {
  return state.setupPreferences.subjects[state.activeSubjectId]
    ?.reviewSettings ?? null;
}

function fillReviewFields(fields, settings) {
  const reviewSettings = normalizeReviewSettings(settings);
  for (const [key, [valueInput, unitSelect]] of Object.entries(
    fields,
  )) {
    const unit = chooseStudyMenuIntervalUnit(reviewSettings[key]);
    unitSelect.value = String(unit);
    valueInput.value = String(reviewSettings[key] / unit);
  }
}

function readReviewFields(fields) {
  return normalizeReviewSettings(
    Object.fromEntries(
      Object.entries(fields).map(
        ([key, [valueInput, unitSelect]]) => [
          key,
          Number(valueInput.value) * Number(unitSelect.value),
        ],
      ),
    ),
  );
}

function setReviewFieldsDisabled(fields, disabled) {
  for (const [valueInput, unitSelect] of Object.values(fields)) {
    valueInput.disabled = disabled;
    unitSelect.disabled = disabled;
  }
}

function fillStudyMenuReviewFields(settings) {
  fillReviewFields(studyMenuReviewFields, settings);
}

function readStudyMenuReviewFields() {
  return readReviewFields(studyMenuReviewFields);
}

function updateStudyMenuReviewScope() {
  const usesCustomSettings = elements.studyMenuReviewCustom.checked;
  fillStudyMenuReviewFields(
    usesCustomSettings
      ? studyMenuCustomReviewDraft ?? state.sharedReviewSettings
      : state.sharedReviewSettings,
  );
  setReviewFieldsDisabled(studyMenuReviewFields, !usesCustomSettings);
  const subjectTitle = state.subject?.title ?? "この教科";
  elements.studyMenuReviewScopeNote.textContent = usesCustomSettings
    ? `${subjectTitle}だけに、この4つの時間を適用します。`
    : "設定画面で保存した全教科共通の時間を適用します。";
  elements.studyMenuReviewScopeNote.textContent += "回答済みの問題も、最後の回答時刻を基準に復習予定を更新します。";
}

function updateStudyMenuSpeechRateOutput() {
  elements.studyMenuSpeechRateOutput.value =
    `${Number(elements.studyMenuSpeechRate.value).toFixed(2)}倍`;
}

function fillStudyMenuSettings(settings = {}) {
  const speechSettings = getSubjectSpeechSettings({
    ...loadSpeechSettings(),
    ...settings,
  }, state.activeSubjectId, settings.setupPreferences ?? state.setupPreferences);
  elements.studyMenuSpeechRate.value = String(speechSettings.rate);
  elements.studyMenuQuestionIntervalSeconds.value = String(
    normalizeListeningQuestionIntervalSeconds(
      settings.listeningQuestionIntervalSeconds ??
        state.listeningQuestionIntervalSeconds,
    ),
  );
  const customSettings = currentSubjectReviewSettings();
  studyMenuCustomReviewDraft = normalizeReviewSettings(
    customSettings ?? state.sharedReviewSettings,
  );
  elements.studyMenuReviewCustom.checked = Boolean(customSettings);
  elements.studyMenuReviewShared.checked = !customSettings;
  updateStudyMenuReviewScope();
  updateStudyMenuSpeechRateOutput();
}

function readStudyMenuSettings() {
  const usesCustomSettings = elements.studyMenuReviewCustom.checked;
  const reviewSettings = readStudyMenuReviewFields();
  const preferences = captureSetupPreferences();
  const currentSubject = preferences.subjects[state.activeSubjectId];
  const setupPreferences = normalizeSetupPreferences({
    ...preferences,
    subjects: {
      ...preferences.subjects,
      [state.activeSubjectId]: {
        ...currentSubject,
        reviewSettings: usesCustomSettings ? reviewSettings : null,
        speechRate: normalizeSubjectSpeechRate(elements.studyMenuSpeechRate.value),
      },
    },
  });
  return {
    listeningQuestionIntervalSeconds:
      normalizeListeningQuestionIntervalSeconds(
        elements.studyMenuQuestionIntervalSeconds.value,
      ),
    setupPreferences,
  };
}

function setStudyMenuStatus(message, isError = false) {
  elements.studyMenuStatus.textContent = message;
  elements.studyMenuStatus.classList.toggle("is-error", isError);
}

function openStudyMenu() {
  if (state.studyMenuOpen || !document.body.classList.contains("is-studying")) return;
  if (deferUntilRatingSaved(openStudyMenu)) return;
  if (state.saving) return;
  state.studyMenuOpen = true;
  state.resumeListeningAfterMenu =
    isListeningMode() && Boolean(state.currentTask) && !state.listeningPaused;
  studyMenuLastFocused = document.activeElement;
  if (isListeningMode()) {
    state.listeningPaused = true;
    stopListeningSequence();
  } else {
    speechController.stop();
  }
  stopStudyClock();
  fillStudyMenuSettings();
  setStudyMenuStatus("");
  elements.studyMenuLayer.classList.remove("is-hidden");
  elements.studyMenuTrigger.setAttribute("aria-expanded", "true");
  document.body.classList.add("is-study-menu-open");
  window.requestAnimationFrame(() => elements.studyMenuClose.focus());
}

function closeStudyMenu({ resumeStudy = true } = {}) {
  if (!state.studyMenuOpen) return;
  const resumesListening = state.resumeListeningAfterMenu;
  state.studyMenuOpen = false;
  state.resumeListeningAfterMenu = false;
  elements.studyMenuLayer.classList.add("is-hidden");
  elements.studyMenuTrigger.setAttribute("aria-expanded", "false");
  document.body.classList.remove("is-study-menu-open");
  if (resumeStudy && document.body.classList.contains("is-studying")) {
    startStudyClock();
    if (resumesListening) {
      toggleListening();
    }
  }
  if (resumeStudy && studyMenuLastFocused instanceof HTMLElement) {
    studyMenuLastFocused.focus();
  }
  studyMenuLastFocused = null;
  // 入力の少し後に保存する予定が残っていれば、メニューを閉じる時点で送る。
  if (studyMenuAutoSave.pending) void studyMenuAutoSave.now();
}

// 学習中メニューは「設定を保存」ボタンを使わず、各項目を変えた時点で保存する。
const studyMenuAutoSave = createAutoSave({
  read: readStudyMenuSettings,
  save: saveStudyMenuSettings,
});

async function saveStudyMenuSettings() {
  setStudyMenuStatus(isOriginalSession() ? "今回の設定を反映しています。" : "Cloudflareへ保存しています。");
  try {
    const saved = await saveCloudSettings(readStudyMenuSettings());
    state.sharedReviewSettings = normalizeReviewSettings(saved);
    syncRoutinePreferences(saved.setupPreferences);
    applyReviewSettings();
    fillSetupReviewSettings();
    state.listeningQuestionIntervalSeconds =
      normalizeListeningQuestionIntervalSeconds(
        saved.listeningQuestionIntervalSeconds,
      );
    saveSpeechSettings(saved);
    // 続けて変更している間は欄を書き戻さず、入力を続けられるようにする。
    if (!studyMenuAutoSave.pending) fillStudyMenuSettings(saved);
    updateRatingIntervals();
    refreshPendingReviewTasks();
    if (state.activeSession) await queueActiveSessionSave();
    setStudyMenuStatus(
      currentSubjectReviewSettings()
        ? isOriginalSession() ? "今回の読み上げ速度を反映し、復習間隔をこのブラウザーに保存しました。" : "この科目の読み上げ速度と復習間隔をCloudflareへ保存しました。"
        : isOriginalSession() ? "今回の読み上げ速度と、全教科共通の復習間隔を反映しました。" : "この科目の読み上げ速度と、全教科共通の復習間隔を使う設定をCloudflareへ保存しました。",
    );
  } catch (error) {
    setStudyMenuStatus(`保存できませんでした。${error.message}`, true);
  }
}

function fillSetupReviewFields(settings) {
  fillReviewFields(setupReviewFields, settings);
}

function readSetupReviewFields() {
  return readReviewFields(setupReviewFields);
}

function updateSetupReviewScope() {
  const usesCustomSettings = elements.setupReviewCustom.checked;
  fillSetupReviewFields(
    usesCustomSettings
      ? setupCustomReviewDraft ?? state.sharedReviewSettings
      : state.sharedReviewSettings,
  );
  setReviewFieldsDisabled(setupReviewFields, !usesCustomSettings);
}

function fillSetupReviewSettings() {
  const customSettings = currentSubjectReviewSettings();
  setupCustomReviewDraft = normalizeReviewSettings(
    customSettings ?? state.sharedReviewSettings,
  );
  elements.setupReviewCustom.checked = Boolean(customSettings);
  elements.setupReviewShared.checked = !customSettings;
  updateSetupReviewScope();
}

function captureSetupReviewPreference() {
  const preferences = captureSetupPreferences();
  const currentSubject = preferences.subjects[state.activeSubjectId];
  const usesCustomSettings = elements.setupReviewCustom.checked;
  const reviewSettings = readSetupReviewFields();
  return normalizeSetupPreferences({
    ...preferences,
    subjects: {
      ...preferences.subjects,
      [state.activeSubjectId]: {
        ...currentSubject,
        reviewSettings: usesCustomSettings ? reviewSettings : null,
      },
    },
  });
}

function saveSetupReviewPreference() {
  state.setupPreferences = captureSetupReviewPreference();
  applyReviewSettings();
  updateRatingIntervals();
  updateSetupPreview();
  queueVisibleSetupPreferenceSave();
}

function getConfig() {
  const config = window.ANKI_CONFIG ?? {};
  const dataBaseUrl = String(config.dataBaseUrl ?? "").replace(/\/$/, "");
  const progressApiBaseUrl = String(config.progressApiBaseUrl ?? "").replace(
    /\/$/,
    "",
  );
  if (!dataBaseUrl) {
    throw new Error("Cloudflareの学習データ読込先が設定されていません。");
  }
  if (!progressApiBaseUrl) {
    throw new Error("Cloudflareの学習記録保存先が設定されていません。");
  }
  return {
    dataBaseUrl,
    progressApiBaseUrl,
  };
}

async function fetchJson(relativePath) {
  const { dataBaseUrl } = getConfig();
  const response = await fetch(`${dataBaseUrl}/${relativePath}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`データ取得に失敗しました（${response.status}）。`);
  }
  return response.json();
}

function getDataUrl(relativePath) {
  const { dataBaseUrl } = getConfig();
  return `${dataBaseUrl}/${String(relativePath).replace(/^\/+/, "")}`;
}

async function loadQuestionImages() {
  try {
    const manifest = await fetchJson("term-images.json");
    if (
      manifest.schemaVersion !== 2 ||
      !Array.isArray(manifest.assets) ||
      !Array.isArray(manifest.assignments)
    ) {
      throw new Error("関連画像データの形式が正しくありません。");
    }
    const assets = new Map(
      manifest.assets
        .filter((image) => image?.id && image?.path)
        .map((image) => [image.id, image]),
    );
    return new Map(
      manifest.assignments
        .filter(
          (assignment) =>
            assignment?.questionId && assets.has(assignment?.assetId),
        )
        .map((assignment) => [assignment.questionId, assets.get(assignment.assetId)]),
    );
  } catch (error) {
    console.warn("関連画像を読み込めませんでした。画像なしで学習を続けます。", error);
    return new Map();
  }
}

function isMindsetMode() {
  return state.subject?.learningType === mindsetLearningType;
}

function clearMindsetTimer() {
  if (state.mindsetTimer !== null) {
    window.clearTimeout(state.mindsetTimer);
    state.mindsetTimer = null;
  }
}

function stopMindsetPlayback({ reset = false } = {}) {
  state.mindsetRunId += 1;
  clearMindsetTimer();
  speechController.stop();
  state.mindsetPaused = true;
  state.mindsetSpeechComplete = false;
  state.mindsetErrorMessage = "";
  if (reset) {
    state.mindsetOrder = [];
    state.mindsetIndex = 0;
  }
}

function currentMindset() {
  return state.mindsetOrder[state.mindsetIndex] ?? null;
}

function mindsetContent(item = currentMindset()) {
  return String(item?.content ?? item?.term ?? "").trim();
}

function mindsetSpeechText(item = currentMindset()) {
  return mindsetContent(item).replace(/=/g, "イコール");
}

function mindsetResumePosition(order = state.mindsetOrder) {
  const lastCompletedItemId =
    state.setupPreferences.mindsetResume?.lastCompletedItemId ?? "";
  const completedIndex = order.findIndex(
    (item) => item.id === lastCompletedItemId,
  );
  return {
    index: mindsetResumeStartIndex(order, lastCompletedItemId),
    resumed: completedIndex >= 0 && completedIndex < order.length - 1,
  };
}

function queueMindsetResumeSave(completedItemId, { routineRun } = {}) {
  const itemId = String(completedItemId ?? "");
  if (
    !getStoredAccessKey() ||
    !state.allTerms.some((item) => item.id === itemId)
  ) {
    return routineRun
      ? Promise.reject(new Error("学習の進み方を保存するにはCloudflareへの接続が必要です。"))
      : Promise.resolve(null);
  }
  const saveVersion = ++setupPreferenceSaveVersion;
  const setupPreferences = normalizeSetupPreferences({
    ...state.setupPreferences,
    mindsetResume: { lastCompletedItemId: itemId },
    ...(routineRun ? { routineRun } : {}),
  });
  if (!routineRun) state.setupPreferences = setupPreferences;
  setupPreferenceSave = setupPreferenceSave
    .catch(() => {})
    .then(async () => {
      const saved = await saveCloudSettings({ setupPreferences });
      if (saveVersion === setupPreferenceSaveVersion) {
        syncRoutinePreferences(saved.setupPreferences);
      }
      return saved;
    });
  return setupPreferenceSave;
}

// 「◯周」で指定したマインドセットは、全部の言葉の数だけ進めるごとに1周として数える。
function mindsetCompletedCycleIds(routineItem, completedWords) {
  const cycleLength = state.mindsetOrder.length;
  if (!studyRoutineUsesDeckTarget(routineItem) || cycleLength === 0) return [];
  return Array.from(
    { length: Math.floor(completedWords / cycleLength) },
    (_, index) => `cycle-${index + 1}`,
  );
}

async function completeRoutineMindset(runId) {
  const item = currentMindset();
  const routineItem = activeRoutineItem();
  if (!routineItem || state.mindsetItemCompleted) return true;
  if (!item || state.mindsetSaving) return false;
  stopMindsetStudyClock();
  const change = recordStudyRoutineQuestion(
    state.routineRun,
    state.activeSubjectId,
    datasetVersionForQuestion(item.id),
    item.id,
    state.mindsetScreenStudySeconds,
    "",
    {
      completedDeckIds: mindsetCompletedCycleIds(
        routineItem,
        routineItem.completedCount + 1,
      ),
    },
  );
  if (!change.changed) return false;
  state.mindsetSaving = true;
  state.mindsetErrorMessage = "";
  renderMindsetPlayer();
  try {
    // 再生位置とメニューの消化数を同じ通信で保存してから次へ進む。
    await queueMindsetResumeSave(item.id, { routineRun: change.run });
    if (runId !== state.mindsetRunId || !isMindsetMode()) return false;
    state.mindsetItemCompleted = true;
    if (change.completedItem) {
      stopMindsetPlayback();
      showOnly(elements.studyShell);
      showRoutineStepCompletion({
        ...change,
        run: state.routineRun,
        nextItem: currentStudyRoutineItem(state.routineRun),
      });
      elements.subjectName.textContent = "マインドセット｜メニュー完了";
      elements.completionTitle.textContent =
        `マインドセットを${routineTargetText(change.completedItem).replace(/問$/, "件")}進めました`;
      elements.routineResultPrimaryLabel.textContent = "進めた言葉";
      elements.routineResultQuestions.textContent =
        `${change.completedItem.completedCount}件`;
      elements.ratingResultSummary.classList.add("is-hidden");
      return false;
    }
    return true;
  } catch (error) {
    if (runId === state.mindsetRunId) {
      state.mindsetPaused = true;
      state.mindsetErrorMessage =
        `学習の進み方を保存できませんでした。${error.message} 「次へ」で保存をやり直してください。`;
    }
    return false;
  } finally {
    state.mindsetSaving = false;
    if (runId === state.mindsetRunId && isMindsetMode()) {
      renderMindsetPlayer();
      startMindsetStudyClock();
    }
  }
}

function renderMindsetPlayer() {
  const item = currentMindset();
  const total = state.mindsetOrder.length;
  elements.mindsetPosition.textContent = total
    ? `${state.mindsetIndex + 1} / ${total}`
    : "0 / 0";
  const routineItem = activeRoutineItem();
  if (routineItem) {
    // 「◯周」の項目は、周の数に全部の言葉の数を掛けた件数を目標として示す。
    const targetWords = studyRoutineUsesDeckTarget(routineItem)
      ? routineItem.deckTarget * total
      : routineItem.questionTarget;
    elements.mindsetPosition.textContent +=
      `｜メニュー ${routineItem.completedCount} / ${targetWords}件`;
  }
  elements.mindsetText.textContent = mindsetContent(item);
  elements.mindsetErrorMessage.textContent = state.mindsetErrorMessage;
  elements.mindsetErrorMessage.hidden = !state.mindsetErrorMessage;
  elements.mindsetToggle.textContent = state.mindsetPaused
    ? state.mindsetSpeechComplete
      ? "次を再生"
      : "再生"
    : "一時停止";
  const disabled = !item || !speechController.supported || state.mindsetSaving;
  elements.mindsetToggle.disabled = disabled;
  elements.mindsetPrevious.disabled = !item || state.mindsetSaving;
  elements.mindsetNext.disabled = !item || state.mindsetSaving;
  elements.mindsetEdit.disabled = state.mindsetSaving || deckSelectionUpdating;
  elements.mindsetSkip.classList.toggle("is-hidden", !routineItem);
  elements.mindsetSkip.disabled = state.mindsetSaving || routineSkipSaving;
  elements.mindsetPlayerPanel.classList.toggle(
    "is-speaking",
    !state.mindsetPaused && !state.mindsetSpeechComplete,
  );
  elements.mindsetPlayerPanel.classList.toggle(
    "is-choosing-start",
    state.mindsetChoosingStart,
  );
  elements.mindsetResume.disabled = !item;
  elements.mindsetStartOver.disabled = !item;
}

function scheduleNextMindset(runId) {
  const seconds = normalizeListeningQuestionIntervalSeconds(
    state.listeningQuestionIntervalSeconds,
  );
  renderMindsetPlayer();
  state.mindsetTimer = window.setTimeout(() => {
    state.mindsetTimer = null;
    if (
      runId === state.mindsetRunId &&
      !state.mindsetPaused &&
      isMindsetMode()
    ) {
      moveMindset(1, { autoplay: true });
    }
  }, seconds * 1000);
}

function speakCurrentMindset() {
  if (state.mindsetSaving) return;
  const item = currentMindset();
  const content = mindsetContent(item);
  if (!item || !content || !speechController.supported) {
    state.mindsetPaused = true;
    state.mindsetErrorMessage = "この端末では音声を再生できません。";
    renderMindsetPlayer();
    return;
  }
  clearMindsetTimer();
  speechController.stop();
  speechController.unlock();
  const runId = ++state.mindsetRunId;
  state.mindsetPaused = false;
  state.mindsetSpeechComplete = false;
  state.mindsetErrorMessage = "";
  renderMindsetPlayer();
  const nextItem = state.mindsetOrder[state.mindsetIndex + 1];
  const started = speechController.speak(
    [{ target: "mindset", language: "ja-JP", text: mindsetSpeechText(item) }],
    {
      onComplete: async () => {
        if (runId !== state.mindsetRunId || state.mindsetPaused) return;
        state.mindsetSpeechComplete = true;
        if (activeRoutineItem()) {
          if (!(await completeRoutineMindset(runId))) return;
        } else {
          void queueMindsetResumeSave(item.id).catch((error) => {
            console.warn("マインドセットの再生位置を保存できませんでした。", error);
          });
        }
        if (runId !== state.mindsetRunId || state.mindsetPaused) return;
        if (!activeRoutineItem() && state.mindsetIndex === state.mindsetOrder.length - 1) {
          showMindsetCompletion(state.mindsetOrder.length);
          return;
        }
        scheduleNextMindset(runId);
      },
      onError: (error) => {
        if (runId !== state.mindsetRunId) return;
        state.mindsetPaused = true;
        state.mindsetSpeechComplete = false;
        state.mindsetErrorMessage = `${error.message}${error.detail ? `（${error.detail}）` : ""} 再生ボタンを押してやり直してください。`;
        renderMindsetPlayer();
      },
    },
  );
  if (nextItem) {
    // 次の言葉は空いている再生器へ読み込んでおき、間隔が0秒ならその場で続けて鳴らす。
    speechController.stage([
      { target: "mindset", language: "ja-JP", text: mindsetSpeechText(nextItem) },
    ]);
  }
  if (!started) {
    state.mindsetPaused = true;
    state.mindsetErrorMessage = "音声を開始できませんでした。再生ボタンを押してやり直してください。";
    renderMindsetPlayer();
  }
}

async function moveMindset(direction, { autoplay = false } = {}) {
  const total = state.mindsetOrder.length;
  if (!total || state.mindsetSaving || state.mindsetChoosingStart) return;
  const runId = ++state.mindsetRunId;
  clearMindsetTimer();
  speechController.stop();
  state.mindsetPaused = true;
  if (direction > 0 && activeRoutineItem()) {
    if (!(await completeRoutineMindset(runId))) return;
    if (runId !== state.mindsetRunId) return;
  }
  if (direction > 0 && !activeRoutineItem() && state.mindsetIndex === total - 1) {
    void queueMindsetResumeSave(currentMindset()?.id).catch((error) => {
      console.warn("マインドセットの再生位置を保存できませんでした。", error);
    });
    showMindsetCompletion(total);
    return;
  }
  state.mindsetIndex = (state.mindsetIndex + direction + total) % total;
  startNewMindsetStudyScreen();
  state.mindsetPaused = true;
  state.mindsetSpeechComplete = false;
  state.mindsetItemCompleted = false;
  state.mindsetErrorMessage = "";
  renderMindsetPlayer();
  if (autoplay) {
    speakCurrentMindset();
  }
}

function toggleMindsetPlayback() {
  if (
    !currentMindset() ||
    !speechController.supported ||
    state.mindsetSaving ||
    state.mindsetChoosingStart
  ) {
    return;
  }
  // 中断後に読み直す時だけ、進行中の列を捨てて準備音を鳴らす。通常の一時停止からの再開は位置を保つ。
  const restartsMindset = state.mindsetPaused && !speechController.paused;
  if (restartsMindset) void ratingSoundPlayer.releaseOutput?.();
  speechController.unlock({ reset: restartsMindset, probe: restartsMindset });
  if (!state.mindsetPaused) {
    state.mindsetPaused = true;
    clearMindsetTimer();
    if (!speechController.pause() && speechController.currentTarget) {
      speechController.stop();
      state.mindsetSpeechComplete = false;
    }
    state.mindsetErrorMessage = "";
    renderMindsetPlayer();
    return;
  }
  if (state.mindsetSpeechComplete) {
    moveMindset(1, { autoplay: true });
    return;
  }
  if (speechController.paused) {
    state.mindsetPaused = false;
    state.mindsetErrorMessage = "";
    if (speechController.resume()) {
      renderMindsetPlayer();
      return;
    }
  }
  speakCurrentMindset();
}

function updateMindsetSpeechRateOutput() {
  elements.mindsetSpeechRateOutput.value =
    `${Number(elements.mindsetSpeechRate.value).toFixed(2)}倍`;
}

async function saveMindsetPlaybackSettings({ restartSpeech = false } = {}) {
  const wasPlaying = !state.mindsetPaused;
  state.setupPreferences = normalizeSetupPreferences({
    ...state.setupPreferences,
    subjects: {
      ...state.setupPreferences.subjects,
      [state.activeSubjectId]: {
        ...state.setupPreferences.subjects[state.activeSubjectId],
        speechRate: normalizeSubjectSpeechRate(elements.mindsetSpeechRate.value),
      },
    },
  });
  state.listeningQuestionIntervalSeconds =
    normalizeListeningQuestionIntervalSeconds(
      elements.mindsetIntervalSeconds.value,
    );
  elements.mindsetIntervalSeconds.value = String(
    state.listeningQuestionIntervalSeconds,
  );
  updateMindsetSpeechRateOutput();
  if (restartSpeech && wasPlaying) {
    speakCurrentMindset();
  }
  if (!getStoredAccessKey()) return;
  const saveVersion = ++setupPreferenceSaveVersion;
  try {
    setupPreferenceSave = setupPreferenceSave.catch(() => {}).then(async () => {
      const saved = await saveCloudSettings({
        setupPreferences: state.setupPreferences,
        listeningQuestionIntervalSeconds: state.listeningQuestionIntervalSeconds,
      });
      if (saveVersion === setupPreferenceSaveVersion) syncRoutinePreferences(saved.setupPreferences);
      saveSpeechSettings(saved);
      return saved;
    });
    await setupPreferenceSave;
  } catch (error) {
    state.mindsetErrorMessage = `設定をCloudflareへ保存できませんでした。${error.message}`;
    renderMindsetPlayer();
  }
}

function showMindsetPlayer({ fromBeginning = false } = {}) {
  stopListeningSequence();
  speechController.stop();
  clearMindsetTimer();
  stopMindsetStudyClock();
  state.mindsetStudySeconds = 0;
  state.mindsetScreenStudySeconds = 0;
  state.mindsetOrder = [...state.allTerms];
  const resume = fromBeginning
    ? { index: 0, resumed: false }
    : mindsetResumePosition(state.mindsetOrder);
  state.mindsetIndex = resume.index;
  // 前回の続きがある時は、他の科目と同じく続きからか、はじめからかを先に選んでもらう。
  state.mindsetChoosingStart = resume.resumed;
  state.mindsetPaused = true;
  state.mindsetSpeechComplete = false;
  state.mindsetItemCompleted = false;
  state.mindsetErrorMessage = speechController.supported
    ? ""
    : "この端末では音声を再生できません。";
  elements.mindsetResume.textContent =
    `前回の続きから（${resume.index + 1}件目）`;
  const settings = loadSpeechSettings();
  elements.mindsetSpeechRate.value = String(settings.rate);
  elements.mindsetIntervalSeconds.value = String(
    state.listeningQuestionIntervalSeconds,
  );
  updateMindsetSpeechRateOutput();
  elements.subjectName.textContent = "マインドセット｜Deck 1";
  showOnly(elements.mindsetPlayerPanel);
  renderMindsetPlayer();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// 選んだ位置からすぐ読み上げ、他の科目の「前回の続きから」「はじめから」と同じ流れにする。
function chooseMindsetStart({ fromBeginning = false } = {}) {
  if (!state.mindsetChoosingStart) return;
  void ratingSoundPlayer.releaseOutput?.();
  speechController.unlock({ reset: true, probe: true });
  if (fromBeginning) {
    showMindsetPlayer({ fromBeginning: true });
  }
  state.mindsetChoosingStart = false;
  startNewMindsetStudyScreen();
  speakCurrentMindset();
  renderMindsetPlayer();
}

function showMindsetCompletion(total) {
  stopMindsetStudyClock();
  elements.mindsetCompletionMessage.textContent =
    `${total}件の言葉を最後まで聞き終えました。音声は停止しています。`;
  elements.mindsetCompletionTime.textContent = formatStudyDuration(
    state.mindsetStudySeconds,
  );
  elements.subjectName.textContent = "マインドセット｜一周完了";
  showOnly(elements.mindsetCompletionPanel);
  window.scrollTo({ top: 0, behavior: "smooth" });
  window.requestAnimationFrame(() => elements.mindsetRestart.focus());
}

const originalPanel = document.querySelector("#original-panel");
const originalStudy = createOriginalStudy(originalPanel, returnToSubjectSelection, async (questions) => {
  await initialSettingsReady;
  await Promise.allSettled([setupPreferenceSave, studySessionSave, studyTimeSave]);
  const settings = getStoredAccessKey()
    ? await loadCloudState().then((saved) => saved.settings).catch(() => null) : null;
  originalPreviousSettings = {
    setupPreferences: state.setupPreferences, sharedReviewSettings: state.sharedReviewSettings,
    reviewSettings: state.reviewSettings,
    speechParts: state.speechParts, shuffleEnabled: state.shuffleEnabled,
    listeningPauseSeconds: state.listeningPauseSeconds,
    listeningQuestionIntervalSeconds: state.listeningQuestionIntervalSeconds,
    studyTimeLimitSeconds: state.studyTimeLimitSeconds,
    studyRoutineOvertimeSeconds: state.studyRoutineOvertimeSeconds,
    cloudReady: state.cloudReady, cloudConnected: state.cloudConnected,
  };
  const version = await beginOriginalSession(settings ?? {
    ...loadSpeechSettings(), ...state.sharedReviewSettings,
    ...originalPreviousSettings,
  }, questions);
  originalDeck = createOriginalDeck(questions, version);
  state.activeSubjectId = "original";
  state.deckEntries = [{ id: "deck-1", datasetLabel: "オリジナル｜今回の問題", title: "今回の問題" }];
  setDeckOptions(state.deckEntries, ["deck-1"]);
  try {
    await activateDecks(["deck-1"]);
    showOnly(elements.setupPanel);
  } catch (error) {
    discardOriginalSession();
    throw error;
  }
});
function discardOriginalSession() {
  if (!isOriginalSession()) return;
  speechController.stop();
  endOriginalSession();
  originalDeck = null;
  for (const element of [elements.questionText, elements.answerText, elements.termOverviewText, elements.termTitle, elements.termReading]) {
    element.textContent = "";
  }
  Object.assign(state, originalPreviousSettings);
  originalPreviousSettings = null;
  state.progress = createEmptyProgress();
  state.savedSessions = createEmptySavedSessions();
  state.loadedDecks.clear();
  state.questionDeckById.clear();
  state.termDeckById.clear();
  state.termById.clear();
  state.questionById.clear();
  state.allTerms = [];
  state.terms = [];
  state.history = [];
  state.sessionTasks = [];
  state.historySpeechReadings = {};
  state.subject = null;
  state.activeSubjectId = "";
  state.activeDeckIds = [];
  state.sessionDatasetVersion = "";
  state.activeSession = false;
  state.currentTask = null;
  state.queue = [];
  setRoundProgress();
}

function saveOriginalBeforeHide() {
  if (!isOriginalSession() || !state.activeSession || state.saving) return;
  try {
    saveOriginalSessionSnapshot(state.sessionDatasetVersion, captureActiveSession());
  } catch (error) {
    state.unlockMessage = error.message;
    elements.cloudStatus.textContent = error.message;
  }
}

window.addEventListener("pagehide", () => {
  pageHiding = true;
  originalStudy.clear();
  if (isOriginalSession()) {
    stopStudyClock({ includeHidden: true });
    saveOriginalBeforeHide();
    const entry = captureStudyTimeEntry();
    if (entry && entry.studySeconds > state.studyTimeSavedSeconds) {
      void saveCloudStudyTime(state.sessionDatasetVersion, entry, captureActiveSession(), {
        keepalive: true,
      }).catch(() => {});
    }
    showSubjectSelection();
  }
});

window.addEventListener("pageshow", (event) => {
  pageHiding = false;
  if (event.persisted) {
    void navigateToRoute(readAppRoute(window.location.search), { fromHistory: true });
  }
});

function showOnly(panel) {
  if (panel !== elements.studyShell) answerVisuals.reset();
  visiblePanel = panel;
  if (!routeChanging && !pageHiding) syncScreenUrl(panel);
  if (panel !== originalPanel) originalStudy.clear();
  if (panel !== elements.studyShell && state.studyMenuOpen) {
    closeStudyMenu({ resumeStudy: false });
  }
  if (panel !== elements.mindsetPlayerPanel && state.mindsetOrder.length > 0) {
    stopMindsetPlayback({ reset: true });
  }
  if (panel !== elements.studyShell && panel !== elements.mindsetPlayerPanel) {
    speechController.stop();
    // 学習画面を離れる時は端末の音声出力権を手放し、待機中に無音を流し続けない。
    // 出力権の解放に対応していない再生器（試験用の簡易な物など）でも画面の切り替えを止めない。
    speechController.release?.();
    void ratingSoundPlayer.releaseOutput?.();
    stopStudyClock();
    stopMindsetStudyClock();
    hideListeningPlaybackFeedback();
  }
  if (panel !== elements.routineVideoPanel && routineVideoPlayer) {
    destroyRoutineVideoPlayer();
  }
  document.body.classList.toggle("is-studying", panel === elements.studyShell);
  document.body.classList.toggle("is-vocabulary-stream", panel === elements.studyShell && elements.studyShell.classList.contains("is-vocabulary-stream"));
  document.body.classList.toggle(
    "is-mindset-playing",
    panel === elements.mindsetPlayerPanel ||
      panel === elements.mindsetCompletionPanel,
  );
  document.body.classList.toggle(
    "is-listening",
    panel === elements.studyShell && isListeningMode(),
  );
  [
    originalPanel,
    elements.loadingPanel,
    elements.subjectPanel,
    elements.setupPanel,
    elements.routineVideoPanel,
    elements.mindsetPlayerPanel,
    elements.mindsetCompletionPanel,
    elements.studyShell,
    elements.errorPanel,
  ].forEach((candidate) =>
    candidate.classList.toggle("is-hidden", candidate !== panel),
  );
  if (panel === elements.studyShell) {
    startStudyClock();
  } else if (panel === elements.mindsetPlayerPanel) {
    startMindsetStudyClock();
  }
}

function renderEmphasizedText(element, text) {
  const parts = String(text ?? "").split("**");
  element.replaceChildren(
    ...parts.map((part, index) => {
      if (index % 2 === 0) {
        return document.createTextNode(part);
      }
      const strong = document.createElement("strong");
      strong.textContent = part;
      return strong;
    }),
  );
}

function setContentDensity(element, ...texts) {
  const length = texts
    .map((text) => String(text ?? "").replaceAll("**", "").length)
    .reduce((total, value) => total + value, 0);
  element.dataset.contentDensity =
    length >= 150 ? "compact" : length >= 100 ? "dense" : "normal";
}

function fitTextInsideCard(card, textElements, shouldFit = true) {
  const targets = Array.isArray(textElements) ? textElements : [textElements];
  targets.forEach((element) => {
    element.style.removeProperty("font-size");
    element.style.removeProperty("line-height");
  });
  if (
    !shouldFit ||
    !window.matchMedia("(orientation: landscape) and (max-height: 600px)").matches
  ) {
    return;
  }

  window.requestAnimationFrame(() => {
    const fontSizes = targets.map((element) =>
      Number.parseFloat(window.getComputedStyle(element).fontSize),
    );
    const minimumFontSize = 15;
    while (
      card.scrollHeight > card.clientHeight &&
      fontSizes.some((fontSize) => fontSize > minimumFontSize)
    ) {
      targets.forEach((element, index) => {
        fontSizes[index] = Math.max(minimumFontSize, fontSizes[index] - 0.5);
        element.style.fontSize = `${fontSizes[index]}px`;
        element.style.lineHeight = "1.18";
      });
    }
  });
}

function legacyProgressKey(deck) {
  return `anki-progress:${deck.subject.id}:${deck.subject.version}:v1`;
}

function readLegacyProgress(deck) {
  try {
    const saved = window.localStorage.getItem(legacyProgressKey(deck));
    return deserializeProgress(saved, state.subject.masteryTarget);
  } catch {
    return createEmptyProgress();
  }
}

function clearLegacyProgress(deck) {
  try {
    window.localStorage.removeItem(legacyProgressKey(deck));
  } catch {
    // 旧記録を消せない環境でもCloudflare上の記録を優先する。
  }
}

async function loadProgressFromCloud() {
  state.cloudReady = false;
  state.cloudError = "";
  if (!getStoredAccessKey() && !isOriginalSession()) {
    state.progress = createEmptyProgress();
    state.savedSessions = createEmptySavedSessions();
    setRoundProgress();
    state.sharedReviewSettings = { ...defaultReviewSettings };
    syncRoutinePreferences(normalizeSetupPreferences());
    applyReviewSettings();
    state.shuffleEnabled = false;
    state.listeningPauseSeconds = 0;
    state.listeningQuestionIntervalSeconds = 0;
    state.studyRoutineOvertimeSeconds = defaultStudyRoutineOvertimeSeconds;
    state.studyTimeLimitSeconds = defaultStudyTimeLimitSeconds;
    state.speechParts = normalizeSpeechParts();
    await syncRatingSoundSettings({
      ratingSoundVolume: defaultRatingSoundVolume,
      ratingSounds: normalizeRatingSounds(),
    });
    state.cloudConnected = false;
    return;
  }

  const loadedDecks = state.activeDeckIds.map((deckId) => state.loadedDecks.get(deckId));
  const deckCloudStates = await Promise.all(
    loadedDecks.map((deck) =>
      loadCloudState(state.subject.masteryTarget, deck.subject.version),
    ),
  );
  const sessionCloudState =
    loadedDecks.length === 1 &&
    loadedDecks[0].subject.version === state.sessionDatasetVersion
      ? deckCloudStates[0]
      : await loadCloudState(
          state.subject.masteryTarget,
          state.sessionDatasetVersion,
        );
  state.progress = mergeDeckProgress(deckCloudStates);
  state.savedSessions = sessionCloudState.sessions;
  setRoundProgress(sessionCloudState.roundProgress);
  if (isCompletedListeningSession(state.savedSessions["listen-answer"])) {
    await deleteCloudStudySession(
      state.sessionDatasetVersion,
    );
    setSavedSessionForMode("listen-answer", null);
  }
  state.sharedReviewSettings = normalizeReviewSettings(
    sessionCloudState.settings,
  );
  syncRoutinePreferences(
    sessionCloudState.settings.setupPreferences,
    sessionCloudState.studyDate,
  );
  applyReviewSettings();
  state.shuffleEnabled = sessionCloudState.settings.shuffleEnabled;
  state.listeningPauseSeconds = normalizeListeningPauseSeconds(
    sessionCloudState.settings.listeningPauseSeconds,
  );
  state.listeningQuestionIntervalSeconds =
    normalizeListeningQuestionIntervalSeconds(
      sessionCloudState.settings.listeningQuestionIntervalSeconds,
    );
  state.studyRoutineOvertimeSeconds = normalizeStudyRoutineOvertimeSeconds(
    sessionCloudState.settings.studyRoutineOvertimeSeconds,
  );
  state.studyTimeLimitSeconds = normalizeStudyTimeLimitSeconds(
    sessionCloudState.settings.studyTimeLimitSeconds,
  );
  state.speechParts = normalizeSpeechParts(sessionCloudState.settings.speechParts);
  saveSpeechSettings(sessionCloudState.settings);
  await syncRatingSoundSettings(sessionCloudState.settings);

  for (const deck of isOriginalSession() ? [] : loadedDecks) {
    const legacyProgress = readLegacyProgress(deck);
    const missingLegacyQuestions = Object.fromEntries(
      Object.entries(legacyProgress.questions).filter(
        ([questionId]) => !(questionId in state.progress.questions),
      ),
    );
    if (Object.keys(missingLegacyQuestions).length > 0) {
      await importCloudProgress(deck.subject.version, {
        questions: missingLegacyQuestions,
        updatedAt: legacyProgress.updatedAt,
      });
      state.progress.questions = {
        ...missingLegacyQuestions,
        ...state.progress.questions,
      };
    }
    clearLegacyProgress(deck);
  }
  rescheduleReviewProgress(state.progress, state.reviewSettings);
  state.cloudReady = true;
  state.cloudConnected = true;
  return {
    progress: state.progress,
    sessions: state.savedSessions,
    settings: sessionCloudState.settings,
  };
}

function pushHistory(entry) {
  state.history.push(entry);
  if (state.history.length > historyLimit) {
    state.history.shift();
  }
}

// 評価の保存を始める。終わったら finish() を呼ぶ。区切りの完了画面へ移る時などは locksControls で従来どおり止める。
function startRatingSave() {
  let resolve;
  const entry = { locksControls: false, done: new Promise((done) => { resolve = done; }) };
  entry.finish = () => {
    if (ratingSaves.pending.delete(entry)) resolve();
  };
  ratingSaves.pending.add(entry);
  return entry;
}

function studyControlsLocked() {
  if (!state.saving) return false;
  return ratingSaves.pending.size === 0 ||
    [...ratingSaves.pending].some((entry) => entry.locksControls);
}

// 評価の保存中に押された操作を、保存が終わってから行う予約にする。予約した時は true を返す。
function deferUntilRatingSaved(action, busy = state.saving) {
  if (!busy || ratingSaves.pending.size === 0 || studyControlsLocked()) return false;
  const generation = ratingSaves.generation;
  ratingSaves.queue = ratingSaves.queue
    .then(async () => {
      while (ratingSaves.pending.size > 0) {
        await Promise.all([...ratingSaves.pending].map((entry) => entry.done));
      }
      if (generation === ratingSaves.generation) await action();
    })
    .catch(() => {});
  return true;
}

// 評価は押した時に音を鳴らし、保存の終わりを待ってから記録する。
function deferRatingUntilSaved(rating, action, busy) {
  if (!deferUntilRatingSaved(action, busy)) return false;
  ratingSoundPlayer.play(rating);
  return true;
}

function renderActionControls() {
  if (isVocabularyStream() && state.currentTask && !hasReachedQuestionLimit()) {
    renderVocabularyStream();
    elements.actionDock.classList.add("is-hidden");
    elements.listeningDock.classList.add("is-hidden");
    elements.studyMenuTrigger.disabled = studyControlsLocked();
    return;
  }
  if (hasReachedQuestionLimit()) {
    elements.actionDock.classList.add("is-hidden");
    elements.listeningDock.classList.add("is-hidden");
    return;
  }
  const hasQuestion = Boolean(state.currentTask);
  const listening = isListeningMode();
  const canGoBack = state.history.length > 0;
  const showsRatingActions = !listening && hasQuestion && state.answerVisible;
  const ratesPreviousListeningQuestion = Boolean(lateListeningRatingTarget());
  const showsListeningRatingActions = listening && hasQuestion &&
    (state.answerVisible || ratesPreviousListeningQuestion);
  const showsListeningControls = listening && hasQuestion;
  elements.actionDock.classList.toggle("is-answer-visible", showsRatingActions);
  elements.actionDock.classList.toggle("is-back-only", !hasQuestion);
  elements.actionDock.classList.toggle(
    "is-hidden",
    listening || (!hasQuestion && !canGoBack),
  );
  elements.listeningDock.classList.toggle(
    "is-hidden",
    !showsListeningControls,
  );
  elements.listeningRatingButtons.classList.toggle(
    "is-hidden",
    !showsListeningRatingActions,
  );
  elements.listeningRatingButtons.classList.toggle(
    "is-previous",
    ratesPreviousListeningQuestion,
  );
  document.body.classList.toggle(
    "is-listening-answer-visible",
    showsListeningRatingActions,
  );
  const locked = studyControlsLocked();
  elements.backAction.disabled = !canGoBack || locked;
  elements.nextAction.classList.toggle(
    "is-hidden",
    !hasQuestion || state.answerVisible,
  );
  elements.nextAction.disabled = locked;
  elements.ratingButtons.classList.toggle("is-hidden", !showsRatingActions);
  elements.ratingActions.forEach((button) => {
    button.disabled = locked;
  });
  elements.listeningBackAction.disabled = !canGoBack || locked;
  elements.listeningToggleAction.disabled = locked;
  elements.listeningNextAction.disabled = locked;
  elements.studyMenuTrigger.disabled = locked;
}

function revealCurrentAnswer() {
  if (hasReachedQuestionLimit()) return;
  if (isListeningMode() || !state.currentTask || state.answerVisible) return;
  if (deferUntilRatingSaved(revealCurrentAnswer)) return;
  if (state.saving) return;
  speechController.stop();
  pushHistory({
    type: "reveal",
    currentTask: { ...state.currentTask },
  });
  state.answerVisible = true;
  state.answerRevealedAt = window.performance.now();
  renderQuestion();
  autoSpeakAnswerAndOverview();
  void queueActiveSessionSave().catch((error) => {
    state.unlockMessage = error.message;
    renderQuestion();
  });
}

async function goBackOneStep() {
  if (isListeningMode()) return;
  if (deferUntilRatingSaved(goBackOneStep)) return;
  if (state.saving) return;
  speechController.stop();
  const snapshot = state.history.at(-1);
  if (!snapshot) {
    renderActionControls();
    return;
  }

  if (snapshot.type === "reveal") {
    state.history.pop();
    state.currentTask = snapshot.currentTask
      ? { ...snapshot.currentTask }
      : state.currentTask;
    state.answerVisible = false;
    void queueActiveSessionSave().catch((error) => {
      state.unlockMessage = error.message;
    });
  } else if (snapshot.type === "rating") {
    stopStudyClock();
    state.saving = true;
    renderActionControls();
    await studySessionSave.catch(() => {});
    try {
      await queueCurrentStudyTimeSave();
    } catch (error) {
      state.unlockMessage = error.message;
      state.saving = false;
      startStudyClock();
      renderQuestion();
      return;
    }
    const forwardStudySeconds = state.studySeconds;
    state.history.pop();
    const remainingHistory = [...state.history];
    const restored = restoreRatingUndoSnapshot(state.progress, snapshot, state.reviewSettings);
    if (!restored) {
      state.saving = false;
      startStudyClock();
      renderActionControls();
      return;
    }
    if (!restoreActiveSession(snapshot.studySession, { updateControls: false })) {
      state.queue = restored.queue;
      state.currentTask = restored.currentTask;
      state.answerVisible = restored.answerVisible;
      state.answeredThisSession = restored.answeredThisSession;
      state.ratingCounts = normalizeRatingCounts(restored.ratingCounts);
      state.unlockMessage = restored.unlockMessage;
    }
    if (Object.hasOwn(snapshot, "routineRun")) {
      restoreRoutineRun(snapshot.routineRun);
    }
    state.history = remainingHistory;
    state.studySeconds = Math.max(state.studySeconds, forwardStudySeconds);
    startNewStudyScreen();
    try {
      const saved = await saveCloudStudyAnswer(
        datasetVersionForQuestion(snapshot.questionId),
        snapshot.questionId,
        state.progress.questions[snapshot.questionId] ?? null,
        captureActiveSession(),
        {
          studyMode: "memorize",
          deleteActivityId: snapshot.studyActivityEventId,
          deleteRoundId: snapshot.completedRoundId,
          sessionDatasetVersion: state.sessionDatasetVersion,
          routineRun: state.inRoutine ? state.routineRun : undefined,
        },
      );
      setSavedSessionForMode("memorize", saved.session);
      setRoundProgress(saved.roundProgress);
    } catch (error) {
      const cloudState = await loadProgressFromCloud().catch(() => null);
      if (cloudState) {
        if (!restoreActiveSession(cloudState.sessions.memorize, { updateControls: false })) {
          state.activeSession = false;
          setSavedSessionForMode("memorize", null);
          state.queue = [];
          state.currentTask = null;
          state.answerVisible = false;
        }
        state.history = [];
      } else {
        state.history.push(snapshot);
      }
      state.unlockMessage = error.message;
    } finally {
      state.saving = false;
      ensureCurrentStudyScreen();
    }
  }

  state.answerRevealedAt = 0;
  renderQuestion();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function performRightSideAction(fromHalfScreen = false) {
  if (isListeningMode() || !state.currentTask) {
    return;
  }
  if (!state.answerVisible) {
    revealCurrentAnswer();
    return;
  }
  if (
    fromHalfScreen &&
    window.performance.now() - state.answerRevealedAt < halfScreenRatingDelay
  ) {
    return;
  }
  rateCurrentQuestion("again");
}

function queueSetupPreferenceSave() {
  const saveVersion = ++setupPreferenceSaveVersion;
  state.shuffleEnabled = elements.setupShuffle.checked;
  state.setupPreferences = captureSetupPreferences();
  const patch = {
    shuffleEnabled: state.shuffleEnabled,
    autoSpeechEnabled: true,
    setupPreferences: state.setupPreferences,
  };
  setupPreferenceSave = setupPreferenceSave
    .catch(() => {})
    .then(async () => {
      const saved = await saveCloudSettings(patch);
      if (saveVersion === setupPreferenceSaveVersion) {
        state.shuffleEnabled = saved.shuffleEnabled;
        state.sharedReviewSettings = normalizeReviewSettings(saved);
        syncRoutinePreferences(saved.setupPreferences);
        applyReviewSettings();
        updateRatingIntervals();
        updateSetupPreview();
        elements.cloudStatus.textContent = isOriginalSession() ? "今回の開始設定を反映しました。" : "開始設定をCloudflareへ共有しました。";
      }
      return saved;
    });
  return setupPreferenceSave;
}

function captureSetupPreferences() {
  const current = normalizeSetupPreferences(state.setupPreferences);
  if (!state.activeSubjectId || state.activeDeckIds.length === 0) return current;
  const currentSubject = current.subjects[state.activeSubjectId] ?? {
    lastDeckId: "",
    selectedDeckIds: [],
    studyMode: "memorize",
    decks: {},
  };
  const studyMode =
    !speechController.supported &&
    listeningModes.has(currentSubject.studyMode)
      ? currentSubject.studyMode
      : selectedStudyMode();
  return normalizeSetupPreferences({
    ...current,
    lastSubjectId: state.activeSubjectId,
    subjects: {
      ...current.subjects,
      [state.activeSubjectId]: {
        ...currentSubject,
        lastDeckId: state.activeDeckIds[0],
        selectedDeckIds: state.activeDeckIds,
        sequentialEnabled: elements.sequentialStudy.checked,
        deckOrder: setupDeckOrder(),
        questionLimit: state.inRoutine ? currentSubject.questionLimit : normalizeQuestionLimit(elements.questionLimit.value),
        studyMode,
        vocabularyStreamEnabled: selectedVocabularyStream(),
        selectedQuestionTypes: supportsQuestionTypes() ? selectedQuestionTypes() : currentSubject.selectedQuestionTypes,
        decks: Object.fromEntries([
          ...Object.entries(currentSubject.decks),
          ...state.activeDeckIds.map((deckId) => [
            deckId,
            {
              ...selectedFilters(),
              excludeTimeQuestions: elements.excludeTimeQuestions.checked,
              questionStyle: elements.questionStyleFilter.value,
              questionAmountMode: selectedQuestionAmountMode(),
            },
          ]),
        ]),
      },
    },
  });
}

function queueVisibleSetupPreferenceSave() {
  void queueSetupPreferenceSave().catch((error) => {
    elements.cloudStatus.textContent = `開始設定を共有できませんでした。${error.message}`;
  });
}

function queueSpeechPartsSave() {
  const saveVersion = ++speechPartsSaveVersion;
  const speechParts = normalizeSpeechParts(state.speechParts);
  setupPreferenceSave = setupPreferenceSave
    .catch(() => {})
    .then(async () => {
      const saved = await saveCloudSettings({ speechParts });
      if (saveVersion === speechPartsSaveVersion) {
        state.speechParts = normalizeSpeechParts(saved.speechParts);
        updateSpeechButtons();
      }
      return saved;
    });
  return setupPreferenceSave;
}

function speechPartKeyForTarget(target) {
  if (state.subject?.learningType === "vocabulary") {
    const group = target.startsWith("vocabulary-")
      ? target.slice("vocabulary-".length)
      : vocabularySpeechLayout()?.[target];
    return vocabularySpeechPartKey(group);
  }
  return {
    question: "question",
    answer: "answer",
    mnemonic: "mnemonic",
    overview: "explanation",
  }[target];
}

function updateSpeechButtons(activeTarget = speechController.currentTarget) {
  const settings = currentSpeechPartSettings();
  const controls = [
    [elements.questionSpeech, "question", "問題"],
    [elements.answerSpeech, "answer", "回答"],
    [elements.yearMnemonicSpeech, "mnemonic", "年号の語呂合わせ"],
    [elements.overviewSpeech, "overview", "解説"],
    ...Array.from(elements.vocabularySpeechButtons, (button) => {
      const group = button.dataset.vocabularySpeech;
      return [button, `vocabulary-${group}`, vocabularySpeechLabels[group]];
    }),
  ];
  for (const [button, target, label] of controls) {
    const partKey = speechPartKeyForTarget(target);
    const enabled = Boolean(partKey && settings[partKey]);
    const speaking = enabled && activeTarget === target;
    button.classList.toggle("is-enabled", enabled);
    button.classList.toggle("is-speaking", speaking);
    button.setAttribute("aria-pressed", String(enabled));
    button.setAttribute(
      "aria-label",
      enabled
        ? `${label}の自動読み上げをOFFにする`
        : `${label}の自動読み上げをONにして再生する`,
    );
    button.title = enabled
      ? `${label}の自動読み上げ：ON`
      : `${label}の自動読み上げ：OFF（押すとONにして再生）`;
    const icon = button.querySelector("span");
    if (icon) {
      icon.textContent = enabled ? "🔊" : "🔇";
    }
  }
}

function vocabularySpeechGroups(term = currentTerm(), question = currentQuestion()) {
  return createVocabularySpeechGroups(term, question);
}

function vocabularySpeechLayout(question = currentQuestion()) {
  return vocabularySpeechLayoutByStage[question?.stage] ?? null;
}

function renderVocabularySpeechGroups() {
  const vocabularyMode = state.subject?.learningType === "vocabulary";
  const showGroups =
    vocabularyMode &&
    state.answerVisible &&
    speechController.supported;
  elements.vocabularySpeechGroups.classList.toggle("is-hidden", !showGroups);
  if (vocabularyMode) {
    elements.questionSpeech.classList.toggle("is-hidden", showGroups);
    elements.answerSpeech.classList.toggle("is-hidden", showGroups);
  }
  const groups = vocabularySpeechGroups();
  for (const button of elements.vocabularySpeechButtons) {
    const group = button.dataset.vocabularySpeech;
    button.disabled = !groups[group]?.text;
  }
  if (showGroups) {
    updateSpeechButtons(speechController.currentTarget);
  }
}

function shouldPreferHistoryFullName(term, question) {
  return (
    state.subject?.learningType === "history" &&
    (question?.type === "person" ||
      (term?.category === "人物" && question?.type === "identify"))
  );
}

function speechSegmentsFor(target, task = state.currentTask) {
  const question = questionForTask(task);
  const term = termForTask(task);
  if (!question || !term) {
    return [];
  }
  const yearMnemonic = getQuestionYearMnemonic(term, question);
  if (state.subject?.learningType === "vocabulary") {
    const groups = vocabularySpeechGroups(term, question);
    const layout = vocabularySpeechLayout(question);
    const group = target.startsWith("vocabulary-")
      ? target.slice("vocabulary-".length)
      : layout?.[target];
    const segment = groups[group];
    if (segment?.text) {
      return [{ ...segment, target }];
    }
  }
  const includeAcceptedAnswers =
    state.subject?.learningType !== "vocabulary";
  const preferFullName =
    target === "answer" && shouldPreferHistoryFullName(term, question);
  const answerSpeechParts =
    target === "answer"
      ? getQuestionAnswerSpeechParts(question, {
          includeAcceptedAnswers,
          preferFullName,
          term,
        })
      : [];
  const configuredSegments = question.speech?.[target];
  if (Array.isArray(configuredSegments) && configuredSegments.length > 0) {
    const primaryAnswer = getQuestionAnswerParts(question)[0] ?? "";
    const replacePrimaryAnswer =
      target === "answer" &&
      answerSpeechParts.length === 1 &&
      answerSpeechParts[0] !== primaryAnswer;
    return configuredSegments.map((segment, index) => ({
      target,
      text:
        index === 0
          ? [
              replacePrimaryAnswer ? answerSpeechParts[0] : segment.text,
              ...(replacePrimaryAnswer ? [] : answerSpeechParts.slice(1)),
            ]
              .filter(Boolean)
              .join("。")
          : segment.text,
      language: segment.language ?? "ja-JP",
    }));
  }
  if (target === "question") {
    return [{ target, text: question.prompt, language: "ja-JP" }];
  }
  if (target === "answer") {
    return [
      {
        target,
        text: getQuestionAnswerSpeechText(question, {
          includeAcceptedAnswers,
          preferFullName,
          term,
        }),
        language: "ja-JP",
      },
    ];
  }
  if (target === "mnemonic") {
    return [
      ...(yearMnemonic
        ? [
            {
              target,
              text: prepareMnemonicSpeechText(yearMnemonic),
              language: "ja-JP",
            },
          ]
        : []),
    ];
  }
  if (target === "overview") {
    const explanation = getQuestionExplanation(term, question);
    return explanation
      ? [{ target, text: explanation, language: "ja-JP" }]
      : [];
  }
  return [];
}

function answerSpeechSequence(task = state.currentTask) {
  const question = questionForTask(task);
  const term = termForTask(task);
  const settings = currentSpeechPartSettings();
  if (state.subject?.learningType === "vocabulary") {
    if (isVocabularyStream()) return settings.meaning ? speechSegmentsFor("vocabulary-meaning", task) : [];
    const layout = vocabularySpeechLayout(question);
    return createVocabularyAutomaticAnswerSequence(
      term,
      question?.stage,
      {
        answer: Boolean(
          settings[vocabularySpeechPartKey(layout?.answer)],
        ),
        exampleEnglish: settings.exampleEnglish,
        exampleJapanese: settings.exampleJapanese,
        question,
      },
    );
  }
  const primaryAnswerSegments = settings.answer
    ? speechSegmentsFor("answer", task)
    : [];
  const labeledAnswerSegments = isClassicalChineseMeaningQuestion(task)
    ? primaryAnswerSegments.map((segment, index) =>
        index === 0
          ? { ...segment, text: `意味、${segment.text}` }
          : segment,
      )
    : primaryAnswerSegments;
  const answerSegments = [
    ...labeledAnswerSegments,
    ...(settings.mnemonic ? speechSegmentsFor("mnemonic", task) : []),
    ...(settings.explanation ? speechSegmentsFor("overview", task) : []),
  ];
  const sequence =
    settings.answer &&
    isClassicalChineseMeaningQuestion(task) &&
    !isListeningMode()
      ? [...classicalChineseReadingSpeechSequence(task), ...answerSegments]
      : answerSegments;
  return applyClassicalChineseSpeechRules(sequence, task);
}

function listeningQuestionSpeechSequence(task = state.currentTask) {
  const question = questionForTask(task);
  return applyClassicalChineseSpeechRules(
    currentQuestionSpeechEnabled(question)
      ? speechSegmentsFor("question", task)
      : [],
    task,
  );
}

function isClassicalChineseMeaningQuestion(
  task = state.currentTask,
  question = questionForTask(task),
) {
  return usesStagedClassicalChineseMeaning(state.subject?.id, question);
}

function classicalChineseReadingSpeechSequence(task = state.currentTask) {
  const term = termForTask(task);
  const reading = String(term?.reading ?? "").trim();
  return reading
    ? [
        {
          target: "answer",
          text: prepareClassicalChineseSpeechText(`読み、${reading}。`),
          language: "ja-JP",
        },
      ]
    : [];
}

function applyClassicalChineseSpeechRules(
  segments,
  task = state.currentTask,
) {
  if (state.subject?.id !== classicalChineseSubjectId || !questionForTask(task)) {
    return segments;
  }
  return segments.map((segment) => ({
    ...segment,
    text: prepareClassicalChineseSpeechText(segment.text),
  }));
}

function preloadListeningTask(task) {
  if (!task) {
    return;
  }
  void speechController.preload([
    ...(isClassicalChineseMeaningQuestion(task)
      ? classicalChineseReadingSpeechSequence(task)
      : []),
    ...listeningQuestionSpeechSequence(task),
    ...answerSpeechSequence(task),
  ]);
}

// 聞き流しで、その問題に入って最初に読み上げる内容。読み上げる問題文がなければ回答側になる。
function firstListeningSpeechSequence(task) {
  if (!task) return [];
  if (isClassicalChineseMeaningQuestion(task)) {
    return classicalChineseReadingSpeechSequence(task);
  }
  const questionSegments = listeningQuestionSpeechSequence(task);
  return questionSegments.length > 0 ? questionSegments : answerSpeechSequence(task);
}

function autoSpeakQuestion() {
  if (
    !hasReachedQuestionLimit() &&
    speechController.supported &&
    !isListeningMode() &&
    !memorizeStreamSpeechPaused() &&
    currentQuestionSpeechEnabled()
  ) {
    speechController.speak(listeningQuestionSpeechSequence());
  }
}

function autoSpeakAnswerAndOverview() {
  if (!speechController.supported || isListeningMode() || memorizeStreamSpeechPaused()) {
    return;
  }
  speechController.speak(answerSpeechSequence());
}

async function goBackListeningOneStep() {
  if (hasReachedQuestionLimit()) return;
  if (!isListeningMode()) return;
  if (deferUntilRatingSaved(goBackListeningOneStep)) return;
  if (state.saving) return;
  state.lateListeningRating = null;
  if (listeningSaves.pending.length > 0) {
    // 進めた問題の保存が終わってから戻す。保存に失敗して巻き戻った時は、その位置で止める。
    const failuresBefore = listeningSaves.failures;
    stopListeningSequence();
    state.listeningPaused = true;
    state.saving = true;
    renderActionControls();
    await listeningSaves.tail;
    state.saving = false;
    if (failuresBefore !== listeningSaves.failures) return;
  }
  const snapshot = state.history.at(-1);
  if (
    !snapshot ||
    !["reveal", "listening-advance", "rating"].includes(snapshot.type)
  ) {
    renderActionControls();
    return;
  }

  let forwardSession = captureActiveSession();
  const forwardAnswerVisible = state.answerVisible;
  const previousHistory = [...state.history];
  stopListeningSequence();
  stopStudyClock();
  state.listeningPaused = true;
  state.pendingListeningActivity = null;
  state.saving = true;
  renderActionControls();
  await studySessionSave.catch(() => {});

  try {
    await queueCurrentStudyTimeSave();
    forwardSession = captureActiveSession();
    const forwardStudySeconds = state.studySeconds;
    state.history.pop();
    if (snapshot.type === "reveal") {
      state.currentTask = snapshot.currentTask
        ? { ...snapshot.currentTask }
        : state.currentTask;
      state.answerVisible = false;
      const saved = await saveCloudStudySession(
        state.sessionDatasetVersion,
        captureActiveSession(),
      );
      setSavedSessionForMode("listen-answer", saved);
    } else if (snapshot.type === "listening-advance") {
      const remainingHistory = [...state.history];
      if (!restoreActiveSession(snapshot.studySession, { updateControls: false })) {
        throw new Error("前の問題を復元できませんでした。");
      }
      if (Object.hasOwn(snapshot, "routineRun")) {
        restoreRoutineRun(snapshot.routineRun);
      }
      state.history = remainingHistory;
      state.studySeconds = Math.max(state.studySeconds, forwardStudySeconds);
      state.answerVisible = true;
      state.listeningPaused = true;
      startNewStudyScreen();
      const saved = await undoCloudStudyActivity(
        snapshot.studyActivityDatasetVersion ??
          datasetVersionForQuestion(snapshot.studySession?.currentTask?.questionId),
        snapshot.studyActivityEventId,
        captureActiveSession(),
        {
          sessionDatasetVersion: state.sessionDatasetVersion,
          deleteRoundId: snapshot.completedRoundId,
          routineRun: state.inRoutine ? state.routineRun : undefined,
        },
      );
      setSavedSessionForMode("listen-answer", saved.session);
      setRoundProgress(saved.roundProgress);
    } else {
      const remainingHistory = [...state.history];
      const restored = restoreRatingUndoSnapshot(state.progress, snapshot, state.reviewSettings);
      if (
        !restored ||
        !restoreActiveSession(snapshot.studySession, { updateControls: false })
      ) {
        throw new Error("評価前の問題を復元できませんでした。");
      }
      if (Object.hasOwn(snapshot, "routineRun")) {
        restoreRoutineRun(snapshot.routineRun);
      }
      state.history = remainingHistory;
      state.studySeconds = Math.max(state.studySeconds, forwardStudySeconds);
      state.answerVisible = true;
      state.listeningPaused = true;
      startNewStudyScreen();
      const saved = await saveCloudStudyAnswer(
        snapshot.studyActivityDatasetVersion ??
          datasetVersionForQuestion(snapshot.questionId),
        snapshot.questionId,
        state.progress.questions[snapshot.questionId] ?? null,
        captureActiveSession(),
        {
          studyMode: "listen-answer",
          deleteActivityId: snapshot.studyActivityEventId,
          deleteRoundId: snapshot.completedRoundId,
          sessionDatasetVersion: state.sessionDatasetVersion,
          routineRun: state.inRoutine ? state.routineRun : undefined,
        },
      );
      setSavedSessionForMode("listen-answer", saved.session);
      setRoundProgress(saved.roundProgress);
    }
  } catch (error) {
    const cloudState = await loadProgressFromCloud().catch(() => null);
    const cloudSession = cloudState?.sessions?.["listen-answer"] ?? null;
    if (cloudSession && restoreActiveSession(cloudSession, { updateControls: false })) {
      state.answerVisible = cloudSession.answerVisible;
      state.history = [];
    } else if (
      forwardSession &&
      restoreActiveSession(forwardSession, { updateControls: false })
    ) {
      state.answerVisible = forwardAnswerVisible;
      state.history = previousHistory;
    } else if (cloudState) {
      state.activeSession = false;
      state.currentTask = null;
      state.queue = [];
      state.answerVisible = false;
      state.history = [];
    }
    state.unlockMessage = error.message;
  } finally {
    state.pendingListeningActivity = null;
    state.listeningPaused = true;
    state.saving = false;
  }

  startStudyClock();
  renderQuestion();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function advanceListening(runId) {
  if (hasReachedQuestionLimit()) return;
  // 未保存の問題が溜まっている時だけ、古い保存が終わるのを待ってから進む。
  const failuresBeforeWait = listeningSaves.failures;
  // 訂正を保存列で待っている間は、訂正前の途中状態を次の保存へ持ち込まない。
  if (isVocabularyStream()) await vocabularyStreamRatingPreparation;
  while (listeningSaves.pending.length >= listeningSaveBacklogLimit) {
    await listeningSaves.pending[0];
  }
  if (isVocabularyStream()) {
    let preparation;
    do {
      preparation = vocabularyStreamRatingPreparation;
      await preparation;
    } while (preparation !== vocabularyStreamRatingPreparation);
  }
  if (
    failuresBeforeWait !== listeningSaves.failures ||
    runId !== state.listeningRunId ||
    state.listeningPaused ||
    !isListeningMode() ||
    !state.currentTask
  ) {
    return;
  }
  const completedTask = state.currentTask;
  const activity =
    state.pendingListeningActivity?.questionId === completedTask.questionId
      ? state.pendingListeningActivity
      : createStudyActivity(completedTask.questionId);
  stopStudyClock();
  const studyTimeEntry = captureStudyTimeEntry();
  const timeEntry =
    studyTimeEntry && studyTimeEntry.studySeconds > state.studyTimeSavedSeconds
      ? studyTimeEntry
      : null;
  const undoSnapshot = {
    type: "listening-advance",
    studyActivityEventId: activity.eventId,
    studyActivityDatasetVersion: datasetVersionForQuestion(activity.questionId),
    studySession: captureActiveSession(),
    ...(state.inRoutine
      ? { routineRun: normalizeStudyRoutineRun(state.routineRun) }
      : {}),
  };
  const historyBefore = [...state.history];
  const streamRow = isVocabularyStream() ? state.vocabularyStreamRows[0] : null;
  if (streamRow) {
    streamRow.activityId = activity.eventId;
    streamRow.answerVisible = true;
    streamRow.rating = "";
    streamRow.previousRecord = state.progress.questions[completedTask.questionId]
      ? { ...state.progress.questions[completedTask.questionId] } : null;
    streamRow.answeredAt = new Date().toISOString();
  }
  // 巻き戻し用の控え。問題は書き換えずに扱うため、一覧だけを写せばよい（数千件の複製を1語ごとに作らない）。
  const previousQueue = state.queue.slice();
  const previousUnseenQuestionIds = new Set(state.unseenQuestionIds);
  const previousAnsweredCount = state.answeredThisSession;
  state.pendingListeningActivity = activity;
  state.unseenQuestionIds.delete(completedTask.questionId);
  state.retryQuestionIds.delete(completedTask.questionId);
  updateQuestionBatch(completedTask.questionId);
  state.answeredThisSession += 1;
  if (state.questionBatch) refreshQuestionBatchQueue();
  state.currentTask = state.queue.shift() ?? null;
  const listeningPassComplete = !state.currentTask;
  const sessionComplete =
    listeningPassComplete && state.retryQuestionIds.size === 0 && state.unseenQuestionIds.size === 0;
  const routineChange = recordActiveRoutineQuestion(
    completedTask.questionId,
    state.screenStudySeconds,
    "",
    { completedDeckIds: state.inRoutine && sessionComplete ? [...state.activeDeckIds] : [] },
  );
  if (streamRow) streamRow.routineCounted = routineChange?.counted === true;
  undoSnapshot.completedRoundId = sessionComplete
    ? undoSnapshot.studySession?.roundId
    : null;
  state.answerVisible = false;
  startNewStudyScreen();
  if (streamRow) syncVocabularyStreamRows();
  // 保存後に積むと次の問題の回答表示より後ろになり、戻る順番が崩れるため先に積む。
  pushHistory(undoSnapshot);
  const continuesToNextQuestion =
    !listeningPassComplete &&
    !routineChange?.completedItem &&
    !hasReachedQuestionLimit();
  // 次の問題の回答が出るまでは、終えた問題に4段階評価を付けられるようにする。
  state.lateListeningRating = continuesToNextQuestion
    ? {
        task: cloneTask(completedTask),
        activity,
        undoSnapshot,
        routineCounted: Boolean(routineChange?.counted),
        nextQuestionId: state.currentTask.questionId,
      }
    : null;
  if (continuesToNextQuestion) {
    // 保存の完了を待たずに次の問題を読み上げ、保存に失敗した時だけ元の問題へ戻す。
    beginListeningQuestion();
  } else {
    state.saving = true;
    renderActionControls();
  }
  // 次の問題の読み上げを始めてから、進んだ後の途中記録を作る（読み上げ前の待ちを減らす）。
  const advancedSession = captureActiveSession();
  const failuresBefore = listeningSaves.failures;
  // 学習時間も同じ通信で送り、1問あたりの通信を1回にする。
  const save = listeningSaves.tail.then(async () => {
    if (failuresBefore !== listeningSaves.failures) return false;
    try {
      await queueActiveStudyActivity(activity, {
        session: advancedSession,
        timeEntry,
        completeSession: sessionComplete,
        routineRun: routineChange?.changed ? state.routineRun : undefined,
      });
    } catch (error) {
      // 次の保存が始まる前に数え、後ろに並んでいる保存を確実に止める。
      listeningSaves.failures += 1;
      throw error;
    }
    return true;
  });
  const settled = save.then(() => {}, () => {});
  listeningSaves.tail = settled;
  listeningSaves.pending.push(settled);
  let saved = false;
  try {
    saved = await save;
  } catch (error) {
    // 保存できなかった問題へ戻す。後ろに並んでいた保存は送られずに終わる。
    if (!restoreActiveSession(undoSnapshot.studySession, { updateControls: false })) {
      state.currentTask = completedTask;
      state.queue = previousQueue;
      state.unseenQuestionIds = previousUnseenQuestionIds;
      state.answeredThisSession = previousAnsweredCount;
    }
    state.history = historyBefore;
    if (Object.hasOwn(undoSnapshot, "routineRun")) {
      restoreRoutineRun(undoSnapshot.routineRun);
    }
    state.answerVisible = true;
    state.listeningPaused = true;
    stopListeningSequence();
    state.saving = false;
    state.unlockMessage = error.message;
    startStudyClock();
    renderQuestion();
    return;
  } finally {
    listeningSaves.pending.splice(listeningSaves.pending.indexOf(settled), 1);
  }
  // 前の保存が失敗して巻き戻した後は、この問題の進行も取り消し済み。
  if (!saved) return;
  if (state.pendingListeningActivity === activity) {
    state.pendingListeningActivity = null;
  }
  if (continuesToNextQuestion) return;
  state.saving = false;
  if (sessionComplete) state.activeSession = false;
  if (showQuestionLimitCompletion()) return;
  if (routineChange?.completedItem) {
    if (sessionComplete) {
      state.activeSession = false;
      setSavedSessionForMode("listen-answer", null);
    }
    showRoutineStepCompletion(routineChange);
    return;
  }
  if (listeningPassComplete) {
    stopListeningSequence();
    state.listeningPaused = true;
    if (sessionComplete) {
      state.activeSession = false;
      setSavedSessionForMode("listen-answer", null);
    }
    startNewStudyScreen();
    renderQuestion();
    return;
  }
}

function speakListeningAnswer(runId) {
  if (
    runId !== state.listeningRunId ||
    state.listeningPaused ||
    !isListeningMode()
  ) {
    return;
  }
  const includesDeferredClassicalChineseReading =
    isClassicalChineseMeaningQuestion() &&
    !state.classicalChineseReadingVisible;
  if (!state.answerVisible) {
    pushHistory({
      type: "reveal",
      currentTask: { ...state.currentTask },
    });
  }
  state.classicalChineseReadingVisible = true;
  state.answerVisible = true;
  // 次の問題の回答を出したら、前の問題への評価は受け付けない。
  state.lateListeningRating = null;
  // 3語表示でも訳を出すたびには途中記録を送らない。再読み込みでは今の訳を隠して読み直すため不要で、
  // 送ると1問あたりの通信が2倍になり、保存待ちで次の単語の読み上げが遅れる。
  const segments = [
    ...(includesDeferredClassicalChineseReading
      ? classicalChineseReadingSpeechSequence()
      : []),
    ...answerSpeechSequence(),
  ];
  // 画面の描き替えより先に読み上げを始め、取り寄せ済みの音声はその場で鳴らす。
  const started = speechController.speak(segments, {
    onComplete: () => {
      if (runId !== state.listeningRunId) {
        return;
      }
      state.listeningTimer = window.setTimeout(() => {
        state.listeningTimer = null;
        void advanceListening(runId);
      }, state.listeningQuestionIntervalSeconds * 1000);
    },
    onError: (error) => pauseListeningAfterSpeechFailure(runId, error),
  });
  renderQuestion();
  // 初めて作る音声でも間に合うよう、2問先まで取り寄せておく。
  state.queue.slice(0, 2).forEach(preloadListeningTask);
  // 次の問題の最初の音声は空いている再生器へ読み込んでおき、切り替えをその場で始める。
  speechController.stage(firstListeningSpeechSequence(state.queue[0]));
  if (!started) {
    state.listeningTimer = window.setTimeout(() => {
      state.listeningTimer = null;
      void advanceListening(runId);
    }, state.listeningQuestionIntervalSeconds * 1000);
  }
}

function scheduleClassicalChineseListeningAnswer(runId) {
  state.listeningTimer = window.setTimeout(() => {
    state.listeningTimer = null;
    speakListeningAnswer(runId);
  }, classicalChineseListeningStepDelayMilliseconds);
}

function speakClassicalChineseListeningReading(runId) {
  if (
    runId !== state.listeningRunId ||
    state.listeningPaused ||
    !isListeningMode() ||
    !state.currentTask
  ) {
    return;
  }
  state.classicalChineseReadingVisible = true;
  renderQuestion();
  const started = speechController.speak(
    classicalChineseReadingSpeechSequence(),
    {
      onComplete: () => {
        if (runId === state.listeningRunId) {
          scheduleClassicalChineseListeningAnswer(runId);
        }
      },
      onError: (error) => pauseListeningAfterSpeechFailure(runId, error),
    },
  );
  speechController.stage(answerSpeechSequence());
  if (!started) {
    scheduleClassicalChineseListeningAnswer(runId);
  }
}

function pauseListeningAfterSpeechFailure(runId, error = null) {
  if (
    runId !== state.listeningRunId ||
    state.listeningPaused ||
    !isListeningMode()
  ) {
    return;
  }
  state.listeningPaused = true;
  stopListeningSequence();
  // 失敗の理由（開始通知の有無、再生位置、音声セッションの状態、準備音の結果）を短く添え、
  // 実機で無音になった時に原因を特定できるようにする。
  const detail = error?.detail ? `（${error.detail}）` : "";
  state.unlockMessage =
    (error?.name === "NotAllowedError"
      ? "音声の再生許可が必要です。画面中央を押すと、同じ問題から読み上げを再開します。"
      : "音声を再生できなかったため、この問題で一時停止しました。画面中央を押すと、同じ問題からもう一度読み上げます。") +
    detail;
  renderQuestion();
}

function beginListeningQuestion() {
  if (showQuestionLimitCompletion()) return;
  if (state.listeningPaused || !isListeningMode() || !state.currentTask) {
    return;
  }
  clearListeningTimer();
  const runId = ++state.listeningRunId;
  state.answerVisible = false;
  state.classicalChineseReadingVisible = false;
  if (isClassicalChineseMeaningQuestion()) {
    renderQuestion();
    preloadListeningTask(state.currentTask);
    speechController.stage(classicalChineseReadingSpeechSequence());
    state.listeningTimer = window.setTimeout(() => {
      state.listeningTimer = null;
      speakClassicalChineseListeningReading(runId);
    }, classicalChineseListeningStepDelayMilliseconds);
    return;
  }
  const questionSegments = listeningQuestionSpeechSequence();
  // 画面の描き替えより先に読み上げを始め、取り寄せ済みの音声はその場で鳴らす。
  const started = speechController.speak(questionSegments, {
    onComplete: () => {
      if (
        runId !== state.listeningRunId ||
        state.listeningPaused ||
        !isListeningMode()
      ) {
        return;
      }
      const pauseSeconds = state.listeningPauseSeconds;
      state.listeningTimer = window.setTimeout(() => {
        state.listeningTimer = null;
        speakListeningAnswer(runId);
      }, pauseSeconds * 1000);
    },
    onError: (error) => pauseListeningAfterSpeechFailure(runId, error),
  });
  if (!started) {
    speakListeningAnswer(runId);
    return;
  }
  renderQuestion();
  // 回答側の音声は空いている再生器へ読み込んでおき、問題を読み終えたらその場で鳴らす。
  speechController.stage(answerSpeechSequence());
}

function showSpeechPartNotice(message) {
  if (speechPartNoticeTimer !== null) {
    window.clearTimeout(speechPartNoticeTimer);
  }
  elements.unlockNotice.textContent = message;
  elements.unlockNotice.classList.remove("is-hidden");
  speechPartNoticeTimer = window.setTimeout(() => {
    speechPartNoticeTimer = null;
    elements.unlockNotice.classList.add("is-hidden");
  }, 2200);
}

function speechSequenceForPart(target, task = state.currentTask) {
  const primarySegments = speechSegmentsFor(target, task);
  if (target !== "answer" || !isClassicalChineseMeaningQuestion(task)) {
    return applyClassicalChineseSpeechRules(primarySegments, task);
  }
  const meaningSegments = primarySegments.map((segment, index) =>
    index === 0 ? { ...segment, text: `意味、${segment.text}` } : segment,
  );
  return applyClassicalChineseSpeechRules(
    [...classicalChineseReadingSpeechSequence(task), ...meaningSegments],
    task,
  );
}

function replaySpeechPart(target) {
  const segments = speechSequenceForPart(target);
  if (segments.length === 0) {
    return false;
  }
  const continuesListening = isListeningMode() && !state.listeningPaused;
  const answerWasVisible = state.answerVisible;
  if (isListeningMode()) {
    stopListeningSequence();
  } else {
    speechController.stop();
  }
  const runId = state.listeningRunId;
  speechController.unlock();
  const started = speechController.speak(segments, {
    onComplete: () => {
      if (
        !continuesListening ||
        runId !== state.listeningRunId ||
        state.listeningPaused ||
        !isListeningMode()
      ) {
        return;
      }
      const waitSeconds = answerWasVisible
        ? state.listeningQuestionIntervalSeconds
        : state.listeningPauseSeconds;
      state.listeningTimer = window.setTimeout(() => {
        state.listeningTimer = null;
        if (answerWasVisible) {
          void advanceListening(runId);
        } else {
          speakListeningAnswer(runId);
        }
      }, waitSeconds * 1000);
    },
    onError: (error) => {
      if (continuesListening) {
        pauseListeningAfterSpeechFailure(runId, error);
        return;
      }
      showSpeechPartNotice(`音声を再生できませんでした。${error.message}`);
    },
  });
  if (!started) {
    const error = new Error("この項目には再生できる音声がありません。");
    if (continuesListening) {
      pauseListeningAfterSpeechFailure(runId, error);
    } else {
      showSpeechPartNotice(error.message);
    }
  }
  return started;
}

function toggleSpeechPart(target) {
  if (!speechController.supported) {
    return;
  }
  const subjectKey = speechPartSubjectKey();
  const partKey = speechPartKeyForTarget(target);
  if (!partKey) {
    return;
  }
  const enablesPart = !state.speechParts[subjectKey][partKey];
  const nextGroup = {
    ...state.speechParts[subjectKey],
    [partKey]: enablesPart,
  };
  if (!Object.values(nextGroup).some(Boolean)) {
    showSpeechPartNotice("読み上げ対象を1つ以上ONにしてください");
    return;
  }

  state.speechParts = {
    ...state.speechParts,
    [subjectKey]: nextGroup,
  };
  updateSpeechButtons();

  if (enablesPart) {
    replaySpeechPart(target);
  } else if (speechController.currentTarget || isListeningMode()) {
    const wasListening = isListeningMode() && !state.listeningPaused;
    const answerWasVisible = state.answerVisible;
    stopListeningSequence();
    if (wasListening) {
      const runId = state.listeningRunId;
      state.listeningTimer = window.setTimeout(() => {
        state.listeningTimer = null;
        if (answerWasVisible) {
          void advanceListening(runId);
        } else {
          speakListeningAnswer(runId);
        }
      }, 0);
    }
  }

  void queueSpeechPartsSave().catch((error) => {
    showSpeechPartNotice(`保存できませんでした。${error.message}`);
  });
}

function toggleListening() {
  if (hasReachedQuestionLimit()) return;
  if (!isListeningMode() || !state.currentTask) return;
  if (deferUntilRatingSaved(toggleListening)) return;
  if (state.saving) return;
  // 中断後に読み直す時だけ、進行中の列を捨てて準備音を鳴らす。通常の一時停止からの再開は位置を保つ。
  const restartsListening = state.listeningPaused && !speechController.paused;
  if (restartsListening) void ratingSoundPlayer.releaseOutput?.();
  speechController.unlock({ reset: restartsListening, probe: restartsListening });
  if (state.listeningPaused) {
    state.listeningPaused = false;
    if (isVocabularyStream()) renderActionControls();
    showListeningPlaybackFeedback("play");
    startStudyClock();
    if (speechController.paused) {
      if (speechController.resume()) {
        return;
      }
      stopListeningSequence();
    }
    if (state.answerVisible) {
      const runId = ++state.listeningRunId;
      speakListeningAnswer(runId);
    } else {
      beginListeningQuestion();
    }
    return;
  }
  state.listeningPaused = true;
  if (isVocabularyStream()) renderActionControls();
  clearListeningTimer();
  if (!speechController.pause()) {
    stopListeningSequence();
  }
  showListeningPlaybackFeedback("pause");
  void queueCurrentStudyTimeSave().catch((error) => {
    state.unlockMessage = error.message;
  });
}

function advanceListeningManually() {
  if (hasReachedQuestionLimit()) return;
  if (!isListeningMode() || !state.currentTask) return;
  if (deferUntilRatingSaved(advanceListeningManually)) return;
  if (state.saving) return;
  stopListeningSequence();
  state.listeningPaused = false;
  if (!state.answerVisible) {
    speakListeningAnswer(state.listeningRunId);
    return;
  }
  void advanceListening(state.listeningRunId);
}

async function returnToSetup() {
  if (state.saving) return;
  elements.questionLimit.value = "";
  return navigateToRoute({
    subject: state.activeSubjectId, view: "setup",
    decks: state.activeDeckIds, routine: state.inRoutine,
  });
}

async function returnToSubjectSelection() {
  if (state.saving) return;
  return navigateToRoute({ view: "home" });
}

// 答えの表示中だけ、AIへ質問するボタンを出す。
function renderAiQuestionButton() {
  const visible = state.answerVisible && showsAiQuestion(state.subject);
  elements.aiQuestionButton.classList.toggle("is-hidden", !visible);
  // 答えが隠れたり問題が変わったりしたら、書く欄も閉じる。
  if (!visible && elements.aiQuestionDialog.open) elements.aiQuestionDialog.close();
}

// 質問を書き始めたら読み上げを止め、聞き流しでも勝手に次へ進まないようにする。評価や学習記録は変えない。
function pauseForAiQuestion() {
  if (isListeningMode()) {
    if (!state.listeningPaused) toggleListening();
    return;
  }
  if (!speechController.pause()) speechController.stop();
}

function renderTermTags(term, question, visible) {
  const showsPeriodTag = state.activeSubjectId !== "japanese-history-k" ||
    question.stage !== "beginner";
  const tags = [
    showsPeriodTag ? term.chronology?.displayPeriod : "",
    ...getMacroRegionTags(term),
    term.geography?.regionDetail,
    term.era,
    term.category,
    term.subunit,
    questionStyleLabel(question.stage),
    question.focus,
  ]
    .map((value) => String(value ?? "").trim())
    .filter(Boolean)
    .filter((value, index, values) => values.indexOf(value) === index);

  elements.termTags.replaceChildren(
    ...tags.map((tag) => {
      const item = document.createElement("span");
      item.textContent = `#${tag.replaceAll(" ", "")}`;
      return item;
    }),
  );
  elements.termTags.classList.toggle("is-hidden", !visible || tags.length === 0);
}

function renderQuestionMap(question, answerVisible = false) {
  const map = question.questionMap;
  elements.questionMap.classList.toggle("is-hidden", !map);
  if (map) {
    const showsAnswer = answerVisible && Boolean(map.answerPath);
    elements.questionMap.src = getDataUrl(showsAnswer ? map.answerPath : map.path);
    elements.questionMap.alt = showsAnswer ? map.answerAlt : map.alt;
  } else {
    elements.questionMap.removeAttribute("src");
    elements.questionMap.alt = "";
  }
}

function renderQuestionImage(question, visible) {
  const image = answerVisuals.relatedImage(question.id, state.activeSubjectId) ?? state.questionImages.get(question.id);
  const showsImage = visible && Boolean(image);
  elements.termImage.classList.toggle("is-hidden", !showsImage);
  elements.termOverview.classList.toggle("has-image", showsImage);
  elements.termOverviewMain.classList.toggle("has-image", showsImage);
  elements.termOverviewMain.classList.toggle(
    "image-only",
    showsImage && elements.termOverviewText.classList.contains("is-hidden"),
  );
  if (!showsImage) {
    elements.termImageContent.removeAttribute("src");
    elements.termImageContent.alt = "";
    elements.termImageLicense.removeAttribute("href");
    return false;
  }

  elements.termImageContent.src = getDataUrl(image.path);
  elements.termImageContent.alt = image.alt;
  elements.termImageCaption.textContent = image.caption;
  elements.termImageCreator.textContent = image.creator;
  elements.termImageLicense.textContent = image.license;
  elements.termImageLicense.href = image.licenseUrl;
  return true;
}

function questionForTask(task) {
  if (!task) {
    return null;
  }
  return state.questionById.get(task.questionId) ?? null;
}

function termForTask(task) {
  if (!task) {
    return null;
  }
  return state.termById.get(task.termId) ?? null;
}

function currentQuestion() {
  return questionForTask(state.currentTask);
}

function currentTerm() {
  return termForTask(state.currentTask);
}

function sortedUnique(values) {
  return [...new Set(values.filter(Boolean))].sort((left, right) =>
    left.localeCompare(right, "ja"),
  );
}

function setSelectOptions(select, values, firstLabel) {
  const previousValue = select.value;
  const firstOption = document.createElement("option");
  firstOption.value = "";
  firstOption.textContent = firstLabel;
  select.replaceChildren(
    firstOption,
    ...values.map((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      return option;
    }),
  );
  if (values.includes(previousValue)) {
    select.value = previousValue;
  }
}

function deckDisplayLabel(deck) {
  const labelParts = String(deck?.datasetLabel ?? "").split("｜");
  return labelParts.length > 1
    ? labelParts.slice(1).join("｜")
    : String(deck?.difficultyLabel ?? deck?.id ?? "デッキ");
}

function activeSubjectUsesChapterDecks() {
  return usesChapterDecks(state.subjectEntries.find(subject => subject.id === state.activeSubjectId));
}

function setDeckOptions(decks, selectedIds) {
  const selected = new Set(selectedIds);
  const groupedChapters = activeSubjectUsesChapterDecks();
  elements.chapterFilter.replaceChildren();
  elements.chapterField.classList.toggle("is-hidden", !groupedChapters);
  elements.deckFilter.replaceChildren(
    ...decks.map((deck) => {
      const label = document.createElement("label");
      label.className = "deck-filter-choice";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = "deck-filter";
      input.value = deck.id;
      input.checked = selected.has(deck.id);
      const text = document.createElement("span");
      text.className = "deck-filter-name";
      text.textContent = deckDisplayLabel(deck).replaceAll("｜", " ");
      label.append(input, text);
      if (Number.isInteger(deck.questionCount)) {
        const count = document.createElement("small");
        count.className = "deck-filter-count";
        count.textContent = `${deck.questionCount.toLocaleString("ja-JP")}問`;
        label.append(count);
      }
      return label;
    }),
  );
  if (groupedChapters) {
    const groups = groupSODecks(decks, state.subjectEntries.find(subject => subject.id === state.activeSubjectId)?.chapterGroups);
    const partChoices = [...elements.deckFilter.children];
    elements.deckFilter.replaceChildren();
    for (const group of groups) {
      const deckChoice = document.createElement("label");
      deckChoice.className = "deck-filter-choice";
      const deckInput = document.createElement("input");
      deckInput.type = "checkbox";
      deckInput.name = "chapter-deck-filter";
      deckInput.value = group.id;
      const title = document.createElement("span");
      title.className = "deck-filter-name";
      title.textContent = group.title;
      const count = document.createElement("small");
      count.className = "deck-filter-count";
      count.textContent = `${group.decks.reduce((total, deck) => total + (deck.questionCount ?? 0), 0).toLocaleString("ja-JP")}問`;
      deckChoice.append(deckInput, title, count);
      const details = document.createElement("details");
      details.className = "question-type-field chapter-picker";
      details.dataset.chapterId = group.id;
      details.dataset.chapterTitle = group.title;
      details.dataset.chapterNumber = group.number;
      // 政治経済Kのように章ではなく項目でまとめる科目は、まとまりの呼び名を指定できる。
      details.dataset.chapterLabel = group.label ?? `第${group.number}章`;
      const summary = document.createElement("summary");
      summary.id = groups.length === 1 ? "chapter-selection-summary" : `chapter-selection-summary-${group.id}`;
      const menu = document.createElement("div");
      menu.className = "question-type-menu";
      const choices = document.createElement("div");
      choices.setAttribute("role", "group");
      choices.setAttribute("aria-label", `${group.title}のパート（複数選択可）`);
      choices.append(...partChoices.filter(choice => group.deckIds.includes(choice.querySelector("input").value)));
      const actions = document.createElement("div");
      actions.className = "question-type-actions";
      const selectAll = document.createElement("button");
      selectAll.type = "button";
      selectAll.textContent = "全パートを選択";
      selectAll.addEventListener("click", () => {
        choices.querySelectorAll("input").forEach((input) => { input.checked = true; });
        updateChapterSelectionSummary();
        void updateDeckSelection(selectedDeckIds());
      });
      const clearAll = document.createElement("button");
      clearAll.type = "button";
      clearAll.textContent = "全パートを解除";
      clearAll.addEventListener("click", () => {
        choices.querySelectorAll("input").forEach((input) => { input.checked = false; });
        details.dataset.keepEmpty = "true";
        updateChapterSelectionSummary();
        void updateDeckSelection(selectedDeckIds());
      });
      actions.append(selectAll, clearAll);
      menu.append(actions, choices);
      details.append(summary, menu);
      elements.deckFilter.append(deckChoice);
      elements.chapterFilter.append(details);
    }
    updateChapterSelectionSummary();
  }
}

// 目次の章ごとに選択数を表示し、保存先にはパートの安定した番号を使用する。
function updateChapterSelectionSummary() {
  const pickers = [...elements.chapterFilter.querySelectorAll(".chapter-picker")];
  for (const picker of pickers) {
    const inputs = [...picker.querySelectorAll('input[name="deck-filter"]')];
    const count = inputs.filter(input => input.checked).length;
    const prefix = pickers.length === 1 ? "パートを選択" : `${picker.dataset.chapterLabel}のパート`;
    picker.querySelector("summary").textContent = count === inputs.length
      ? `${prefix}：すべて（${count}パート）` : `${prefix}：${count} / ${inputs.length}パート`;
    if (pickers.length > 1 && count === inputs.length) picker.querySelector("summary").textContent = `${picker.dataset.chapterLabel}：全${count}パート`;
    const deck = [...elements.deckFilter.querySelectorAll('input[name="chapter-deck-filter"]')].find(input => input.value === picker.dataset.chapterId);
    deck.checked = count > 0; deck.indeterminate = count > 0 && count < inputs.length;
    if (count > 0) delete picker.dataset.keepEmpty;
    picker.classList.toggle("is-hidden", count === 0 && !picker.dataset.keepEmpty);
  }
}

function selectedFilters() {
  return {
    macroRegion: elements.macroRegionFilter.value,
    regionDetail: elements.regionDetailFilter.value,
    category: elements.categoryFilter.value,
  };
}

const defaultQuestionStyleLabels = {
  "": "三段階すべて",
  beginner: "通常の一問一答",
  reverse: "逆一問一答",
  integrated: "統合説明",
};

function questionStyleLabel(stage) {
  if (combinedQuestionStyles[stage]) {
    return combinedQuestionStyles[stage].map(questionStyleLabel).join("＋");
  }
  const labels = state.subject?.stageLabels ?? defaultQuestionStyleLabels;
  return labels[stage || "all"] ?? defaultQuestionStyleLabels[stage] ?? stage;
}

function setQuestionStyleOptions() {
  const selected = elements.questionStyleFilter.value;
  const availableStyles = availableQuestionStyles();
  elements.questionStyleFilter.replaceChildren(
    ...[
      ["", questionStyleLabel("")],
      ...availableStyles.map((style) => [style, questionStyleLabel(style)]),
    ].map(([value, label]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      return option;
    }),
  );
  elements.questionStyleFilter.value = ["", ...availableStyles].includes(selected)
    ? selected
    : "";
}

function setAvailableSelectValue(select, value) {
  select.value = [...select.options].some((option) => option.value === value)
    ? value
    : "";
}

function supportsSequentialStudy() {
  return state.subject?.learningType !== "mindset" && !isOriginalSession() &&
    !studyRoutineUsesDeckTarget(activeRoutineItem());
}

function selectedSequentialStudy() {
  return supportsSequentialStudy() && elements.sequentialStudy.checked;
}

function setupDeckOrder() {
  return orderedDeckIds(state.deckEntries.map(deck => deck.id),
    state.setupPreferences.subjects[state.activeSubjectId]?.deckOrder);
}

// 評価した問題。次の問題を選ぶ間だけ保持し、順番学習で同じ問題を続けて出さないために使う。
let ratedQuestionId = "";

function sequentialPlanForTerms(terms, stage, now = new Date(), avoidQuestionId = "") {
  const deckOrder = state.activeSession && state.sequentialEnabled
    ? state.sequentialDeckOrder : setupDeckOrder().filter(id => state.activeDeckIds.includes(id));
  return sequentialStudyPlan({
    tasks: createSequentialStudyTasks(terms, stage), progress: state.progress, deckOrder,
    questionDeckIds: new Map([...state.questionDeckById].map(([id, deck]) => [id, deck.entry.id])),
    retryQuestionIds: !isListeningMode() && state.activeSession ? state.retryQuestionIds : new Set(),
    queuedQuestionIds: state.activeSession ? state.queue.map(task => task.questionId) : [],
    avoidQuestionId, now, shuffle: state.activeSession ? state.shuffleEnabled : elements.setupShuffle.checked,
  });
}

function renderSequentialSetup() {
  const supported = supportsSequentialStudy();
  const enabled = selectedSequentialStudy();
  elements.sequentialField.classList.toggle("is-hidden", !supported);
  const unit = activeSubjectUsesChapterDecks() ? "パート" : "デッキ";
  elements.sequentialStudy.nextElementSibling.querySelector("strong").textContent = `選んだ${unit}を順番に覚える`;
  elements.sequentialOrder.hidden = !enabled;
  elements.sequentialStatus.hidden = !enabled;
  elements.questionAmountFilter.disabled = enabled;
  if (!enabled) return;
  const order = setupDeckOrder().filter(id => selectedDeckIds().includes(id));
  const plan = sequentialPlanForTerms(selectedStudyTerms(), selectedSetupStage());
  elements.sequentialOrder.replaceChildren(...order.map((id, index) => {
    const row = document.createElement("div");
    row.className = "sequential-order-row";
    const name = document.createElement("span");
    name.textContent = `${index + 1}. ${deckDisplayLabel(state.deckEntries.find(deck => deck.id === id)).replaceAll("｜", " ")}${plan.masteredDeckIds.includes(id) ? "（マスター）" : ""}`;
    row.append(name);
    for (const [direction, label] of [[-1, "上へ"], [1, "下へ"]]) {
      const button = document.createElement("button");
      button.type = "button"; button.className = "secondary-button"; button.textContent = label;
      button.dataset.sequentialDeck = id; button.dataset.direction = direction;
      button.setAttribute("aria-label", `${name.textContent}を${label}`);
      button.disabled = index + direction < 0 || index + direction >= order.length || deckSelectionUpdating;
      row.append(button);
    }
    return row;
  }));
  elements.sequentialStatus.textContent = plan.currentDeckId
    ? `次に覚える${unit}：${deckDisplayLabel(state.deckEntries.find(deck => deck.id === plan.currentDeckId)).replaceAll("｜", " ")}`
    : "選んだ範囲はすべてマスターしています。復習時期が来た問題を出題します。";
}

function refreshSequentialQueue(now = new Date()) {
  if (state.questionBatch) { refreshQuestionBatchQueue(); return; }
  if (!state.activeSession || !state.sequentialEnabled) return;
  const plan = sequentialPlanForTerms(state.terms, state.selectedStage, now,
    isListeningMode() ? "" : state.currentTask?.questionId ?? ratedQuestionId);
  const candidates = new Set(plan.queue.map(task => task.questionId));
  // 聞き流しでは、評価なしで聞いた問題を同じ回で繰り返さない。
  state.queue = plan.queue.filter(task => task.questionId !== state.currentTask?.questionId &&
    (!isListeningMode() || state.unseenQuestionIds.has(task.questionId)));
  if (!isListeningMode()) {
    state.unseenQuestionIds = new Set([...candidates, ...(state.currentTask ? [state.currentTask.questionId] : [])]);
  }
}

async function saveRoutineQuestionLimit() {
  const item = activeRoutineItem();
  if (!item || studyRoutineUsesDeckTarget(item)) return true;
  const target = Number(elements.questionLimit.value);
  if (target === item.questionTarget && !item.overtimePending) return true;
  const run = setStudyRoutineQuestionTarget(state.routineRun, item.id, target);
  const saved = await saveCloudStudyRoutine({ routineRun: run });
  const savedItem = saved.setupPreferences.routineRun?.items.find(candidate => candidate.id === item.id);
  if (savedItem?.questionTarget !== target) throw new Error("目標問題数を保存できませんでした。もう一度お試しください。");
  syncRoutinePreferences(saved.setupPreferences, saved.studyDate);
  if (savedItem.completedCount >= savedItem.questionTarget) {
    showOnly(elements.studyShell);
    showRoutineStepCompletion({ completedItem: savedItem, nextItem: currentStudyRoutineItem(state.routineRun) });
    return false;
  }
  return true;
}

function applySetupPreferences() {
  const preferences = normalizeSetupPreferences(state.setupPreferences);
  const subject = preferences.subjects[state.activeSubjectId];
  elements.sequentialStudy.checked = subject?.sequentialEnabled === true;
  const routineItem = activeRoutineItem();
  elements.questionLimit.value = routineItem && !studyRoutineUsesDeckTarget(routineItem)
    ? String(routineItem.questionTarget) : String(subject?.questionLimit ?? "");
  const deck = subject?.decks?.[state.activeDeckIds[0]] ?? {};
  elements.excludeTimeQuestions.checked = deck.excludeTimeQuestions !== false;
  renderQuestionTypes(resolveQuestionTypes(subject?.selectedQuestionTypes, deck.excludeTimeQuestions !== false, activeSubjectUsesChapterDecks() ? ["short_answer"] : []));
  setAvailableSelectValue(elements.macroRegionFilter, deck.macroRegion ?? "");
  updateRegionDetailOptions();
  setAvailableSelectValue(elements.regionDetailFilter, deck.regionDetail ?? "");
  setAvailableSelectValue(elements.categoryFilter, deck.category ?? "");
  setAvailableSelectValue(elements.questionStyleFilter, deck.questionStyle ?? "");
  elements.questionAmountFilter.value =
    supportsOneQuestionPerTerm() &&
    deck.questionAmountMode === oneQuestionPerTermMode
      ? oneQuestionPerTermMode
      : "all";
  const savedMode = subject?.studyMode ?? "memorize";
  const restoredMode =
    listeningModes.has(savedMode) && !speechController.supported
      ? "memorize"
      : savedMode;
  for (const option of elements.studyModeOptions) {
    option.checked = option.value === restoredMode;
  }
  document.querySelector("#vocabulary-stream-enabled").checked = subject?.vocabularyStreamEnabled === true && state.subject?.learningType === "vocabulary";
  fillSetupReviewSettings();
}

function activeStages() {
  return availableQuestionStyles().includes(state.selectedStage)
    ? selectedStageList(state.selectedStage)
    : availableQuestionStages();
}

function countQuestions(terms, stages = learningStages) {
  return terms.reduce(
    (total, term) =>
      total +
      stages.reduce(
        (termTotal, stage) => termTotal + (term.stages[stage]?.length ?? 0),
        0,
      ),
    0,
  );
}

function updateRegionDetailOptions(resetSelection = false) {
  const macroRegion = elements.macroRegionFilter.value;
  const filterLabels = state.subject?.filterLabels ?? {};
  if (!macroRegion) {
    setSelectOptions(
      elements.regionDetailFilter,
      [],
      `${filterLabels.macroRegion ?? "大分類"}を選ぶと選択できます`,
    );
    elements.regionDetailFilter.disabled = true;
    return;
  }

  const matchingTerms = filterTermsBySelection(state.allTerms, { macroRegion });
  const details = sortedUnique(
    matchingTerms.map((term) => term.geography?.regionDetail),
  );
  if (resetSelection) {
    elements.regionDetailFilter.value = "";
  }
  setSelectOptions(
    elements.regionDetailFilter,
    details,
    `すべての${filterLabels.regionDetail ?? "小分類"}`,
  );
  elements.regionDetailFilter.disabled = false;
}

function supportsQuestionTypes() {
  return ["world-history", "world-history-s"].includes(state.activeSubjectId) ||
    activeSubjectUsesChapterDecks();
}

function selectedQuestionTypes() {
  return [...elements.questionTypeOptions.querySelectorAll("input:checked")].map(input => input.value);
}

function renderQuestionTypes(selected) {
  const showCounts = activeSubjectUsesChapterDecks();
  const counts = {};
  if (showCounts) for (const term of state.allTerms) for (const questions of Object.values(term.stages ?? {})) {
    for (const question of questions) counts[question.type] = (counts[question.type] ?? 0) + 1;
  }
  // 問題編集で追加した、まだ分類していない問題も選択できるようにする。
  const labels = showCounts && counts.short_answer ? { ...questionTypes, short_answer: "未分類" } : questionTypes;
  elements.questionTypeOptions.replaceChildren(...Object.entries(labels).map(([value, name]) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = value;
    input.checked = selected.includes(value);
    label.append(input, document.createTextNode(showCounts ? `${name}（${counts[value] ?? 0}問）` : name));
    return label;
  }));
  elements.questionTypeField.open = false;
}

function filterConfiguredQuestions(terms, types, excludeTime) {
  return supportsQuestionTypes()
    ? filterQuestionTypes(terms, resolveQuestionTypes(types, excludeTime, activeSubjectUsesChapterDecks() ? ["short_answer"] : []))
    : filterTimeQuestions(terms, supportsTimeQuestionExclusion() && excludeTime);
}

function supportsTimeQuestionExclusion() {
  return !supportsQuestionTypes() && state.activeSubjectId !== "original" &&
    state.subject?.learningType !== "vocabulary" &&
    hasTimeQuestions(state.allTerms);
}

function selectedTimeQuestionExclusion() {
  return supportsTimeQuestionExclusion() && elements.excludeTimeQuestions.checked;
}

function selectedStudyTerms() {
  return filterConfiguredQuestions(
    filterTermsBySelection(state.allTerms, selectedFilters()),
    selectedQuestionTypes(), selectedTimeQuestionExclusion(),
  );
}

function updateSetupPreview() {
  const stream = selectedVocabularyStream();
  elements.questionStyleFilter.disabled = stream;
  elements.questionStyleFilter.closest(".setup-field").classList.toggle("is-hidden", stream || Boolean(state.subject?.simpleQuestions) ||
    (availableQuestionStyles().length <= 1 && !availableQuestionStages().includes("beginner")));
  const currentRoutine = activeRoutineItem();
  elements.questionLimitField.classList.toggle("is-hidden", state.inRoutine && studyRoutineUsesDeckTarget(currentRoutine));
  elements.questionLimit.required = Boolean(currentRoutine && !studyRoutineUsesDeckTarget(currentRoutine));
  elements.questionLimit.max = currentRoutine ? "10000" : "999999";
  elements.questionLimitLabel.textContent = currentRoutine ? "今回のメニューの目標問題数" : "今回の問題数（任意）";
  elements.routineQuestionLimitNote.hidden = !currentRoutine;
  renderSequentialSetup();
  elements.questionTypeField.classList.toggle("is-hidden", !supportsQuestionTypes());
  const typeCount = selectedQuestionTypes().length;
  elements.questionTypeSummary.textContent = typeCount ? `出題する問題の種類（${typeCount}種類）` : "出題する問題の種類（１種類以上選んでください）";
  elements.timeQuestionField.classList.toggle("is-hidden", !supportsTimeQuestionExclusion());
  const noParts = activeSubjectUsesChapterDecks() && selectedDeckIds().length === 0;
  const terms = noParts ? [] : selectedStudyTerms();
  const selectedStage = selectedSetupStage();
  const studyMode = selectedStudyMode();
  const listening = listeningModes.has(studyMode);
  const questionAmountMode = selectedQuestionAmountMode();
  const selectedStages = selectedStageList(selectedStage);
  const stages = selectedStages.length > 0
    ? selectedStages
    : availableQuestionStages();
  const questions = countQuestions(terms, stages);
  const dueQuestions = selectedSequentialStudy()
    ? sequentialPlanForTerms(terms, selectedStage).queue.length
    : (
    questionAmountMode === oneQuestionPerTermMode
      ? createTermQuestionQueue
      : createQuestionQueue
  )(
    terms,
    state.progress,
    state.subject.masteryTarget,
    selectedStage,
  ).length;
  const beginnerQuestions = terms.reduce(
    (total, term) => total + (term.stages.beginner?.length ?? 0),
    0,
  );
  const savedSession = savedSessionForMode(studyMode);
  const hasSavedSession = Boolean(savedSession);
  elements.resumeStudy.classList.toggle("is-hidden", !hasSavedSession);
  elements.resumeStudy.disabled = noParts || deckSelectionUpdating || !state.cloudReady || !hasSavedSession;
  elements.startStudy.disabled =
    deckSelectionUpdating ||
    terms.length === 0 ||
    questions === 0 ||
    !state.cloudReady ||
    (listening &&
      (!speechController.supported ||
        dueQuestions === 0));
  elements.startStudy.textContent = hasSavedSession
    ? "はじめから"
    : listening
      ? "聞き流しを開始"
      : stream ? "3語表示で開始" : "暗記モードを開始";
  const routineItem = activeRoutineItem();
  if (routineItem) {
    const remaining = routineRemainingCount(routineItem);
    if (routineItem.overtimePending) {
      elements.startStudy.disabled = true;
      elements.startStudy.textContent = "追加復習中は続きから再開";
      elements.resumeStudy.textContent = "追加の復習を再開";
    } else if (studyRoutineUsesDeckTarget(routineItem)) {
      const remainingText = routineRemainingText(routineItem);
      elements.startStudy.textContent = hasSavedSession
        ? `はじめから進める（残り${remainingText}）`
        : `開始する（残り${remainingText}）`;
      elements.resumeStudy.textContent = `前回の続きから（残り${remainingText}）`;
    } else {
      elements.startStudy.textContent = hasSavedSession
        ? `残り${remaining}問をはじめから進める`
        : `残り${remaining}問を開始`;
      elements.resumeStudy.textContent = `前回の続きから（残り${remaining}問）`;
    }
  } else {
    elements.resumeStudy.textContent = "前回の続きから";
  }
  elements.selectionSummary.textContent =
    terms.length === 0 || questions === 0
      ? `条件に合う${termUnitLabel()}がありません。選択を変更してください。`
      : listening && !speechController.supported
        ? "この端末では音声読み上げを利用できません。"
        : listening && dueQuestions === 0
          ? "現在、復習時刻を迎えた読み上げ対象の問題はありません。"
          : listening
            ? `${terms.length}${termUnitLabel()}・読み上げ対象 ${dueQuestions}問（読み上げ：${listeningContentLabel()}${
                questionAmountMode === oneQuestionPerTermMode
                  ? "・1項目につき1問"
                  : ""
              }）`
      : questionAmountMode === oneQuestionPerTermMode
        ? `${terms.length}${termUnitLabel()}・今回${dueQuestions}問（1項目につき1問・最大${terms.length}問）`
      : state.subject?.simpleQuestions
        ? `${questions}問（一問一答）`
      : selectedStage
        ? `${terms.length}${termUnitLabel()}・${questions}問（${questionStyleLabel(selectedStage)}）`
        : !availableQuestionStages().includes("beginner")
          ? `${terms.length}${termUnitLabel()}・${questions}問（${questionStyleLabel(availableQuestionStages()[0])}）`
        : `${terms.length}${termUnitLabel()}・${questions}問（開始時は${questionStyleLabel("beginner")} ${beginnerQuestions}問）`;
  if (routineItem?.overtimePending) {
    elements.selectionSummary.textContent =
      `目標の${studyRoutineUsesDeckTarget(routineItem) ? `${routineUnitLabel(routineItem)}数` : "問題数"}は達成済みです。続きから追加の復習を再開してください。`;
  }
  elements.cloudStatus.classList.toggle("is-connected", state.cloudReady);
  elements.cloudStatus.innerHTML = state.cloudReady
    ? isOriginalSession() ? "問題・復習記録：このブラウザーに保存／学習時間：Cloudflareへ保存" : "学習記録：Cloudflareに接続済み"
    : '学習記録：未接続　<a href="/settings.html">設定ページでアクセスキーを登録</a>';
  updateRoundProgressDisplay();
}

function formatInterval(seconds) {
  if (seconds % 86400 === 0) {
    return `${seconds / 86400}日後`;
  }
  if (seconds % 3600 === 0) {
    return `${seconds / 3600}時間後`;
  }
  if (seconds % 60 === 0) {
    return `${seconds / 60}分後`;
  }
  return `${seconds}秒後`;
}

function updateRatingIntervals() {
  const intervalSecondsByRating = {
    again: state.reviewSettings.againSeconds,
    hard: state.reviewSettings.hardSeconds,
    good: state.reviewSettings.goodSeconds,
    easy: state.reviewSettings.easySeconds,
  };
  for (const button of elements.ratingActions) {
    const interval = button.querySelector("small");
    if (interval) {
      interval.textContent = formatInterval(
        intervalSecondsByRating[button.dataset.rating],
      );
    }
  }
}

function configureSetup() {
  const temporary = isOriginalSession();
  document.getElementById("edit-questions").hidden = temporary || isMindsetMode();
  document.querySelector(".setup-review-heading p").textContent = temporary
    ? `個別の復習間隔はこのブラウザーに保存し、問題を変えても引き継ぎます。${originalReviewStorageNotice()}`
    : "変更するとCloudflareへ保存され、学習中メニューにも同じ設定が表示されます。";
  elements.studyStop.querySelector("small").textContent = temporary ? "続きは端末に保存" : "この一周を保存";
  const filterLabels = state.subject?.filterLabels ?? {};
  const fieldMappings = [
    [elements.macroRegionField, elements.macroRegionLabel, filterLabels.macroRegion],
    [elements.regionDetailField, elements.regionDetailLabel, filterLabels.regionDetail],
    [elements.categoryField, elements.categoryLabel, filterLabels.category],
  ];
  for (const [field, label, text] of fieldMappings) {
    field.classList.toggle("is-hidden", !text);
    if (text) label.textContent = text;
  }
  setQuestionStyleOptions();
  // 逆向きの説明だけの政治経済Kのように、基礎がなく選べる問題スタイルが一つなら選択欄を出さない。
  elements.questionStyleFilter.closest(".setup-field").classList.toggle(
    "is-hidden", Boolean(state.subject?.simpleQuestions) ||
      (availableQuestionStyles().length <= 1 && !availableQuestionStages().includes("beginner")),
  );
  elements.questionAmountField.classList.toggle(
    "is-hidden",
    !supportsOneQuestionPerTerm(),
  );
  const macroRegions = sortedUnique(
    state.allTerms.flatMap((term) => getMacroRegionTags(term)),
  );
  const categories = sortedUnique(state.allTerms.map((term) => term.category));
  setSelectOptions(
    elements.macroRegionFilter,
    macroRegions,
    `すべての${filterLabels.macroRegion ?? "大分類"}`,
  );
  setSelectOptions(
    elements.categoryFilter,
    categories,
    filterLabels.category ? `すべての${filterLabels.category}` : "すべて",
  );
  updateRegionDetailOptions();
  elements.setupShuffle.checked = state.shuffleEnabled;
  for (const option of elements.studyModeOptions) {
    option.closest(".study-mode-choice")?.classList.remove("is-hidden");
    if (listeningModes.has(option.value)) {
      option.disabled = !speechController.supported;
    }
  }
  document.querySelector("#vocabulary-stream-setting").classList.toggle("is-hidden", state.subject?.learningType !== "vocabulary");
  document.querySelector("#vocabulary-stream-enabled").disabled = state.subject?.learningType !== "vocabulary";
  applySetupPreferences();
  if (temporary) {
    const savedSession = state.savedSessions.memorize;
    if (savedSession) setSetupControlsFromSession(savedSession);
  }
  [
    elements.questionSpeech,
    elements.answerSpeech,
    elements.yearMnemonicSpeech,
    elements.overviewSpeech,
  ].forEach(
    (button) => button.classList.toggle("is-hidden", !speechController.supported),
  );
  updateSpeechButtons();
  updateRatingIntervals();
  updateSetupPreview();
  renderRoutineSetupContext();
}

// 1行に収める計測は画面の配置を確定させて重いため、描画の直前に1回だけ行う。
// 問題の切り替え時に読み上げの開始を待たせない。
let questionHeadingFitFrame = 0;
function scheduleQuestionHeadingFit() {
  if (questionHeadingFitFrame) return;
  questionHeadingFitFrame = window.requestAnimationFrame(() => {
    questionHeadingFitFrame = 0;
    fitQuestionHeading();
  });
}

// 上部の問題番号と学習状況を1行に収める。入らない時だけ文字の大きさを縮める。
function fitQuestionHeading() {
  const heading = elements.questionHeading;
  heading.style.removeProperty("--heading-fit");
  // 右寄せの学習状況は左へはみ出して重なるため、縮めずに並べた幅で測る。
  heading.classList.add("is-measuring");
  const available = heading.clientWidth;
  const needed = heading.scrollWidth;
  heading.classList.remove("is-measuring");
  if (available === 0 || needed <= available) return;
  const scale = Math.max(0.6, (available - 1) / needed);
  heading.style.setProperty("--heading-fit", scale.toFixed(3));
}

// スマートフォン縦向きでは「一巡の」「この回の」を隠して「残り ◯問」だけにする。
function setQueueProgressText(remaining) {
  const scope = document.createElement("span");
  scope.className = "queue-progress-scope";
  scope.textContent = isListeningMode() ? "一巡の" : "この回の";
  elements.queueProgress.replaceChildren(scope, `残り ${remaining}問`);
}

// 開始画面の選択で決まる学習対象のうち、最新の評価が不正解以外の問題数を「20／100」の形で示す。未回答は分子に数えない。
function passProgressQuestionIds() {
  if (state.sequentialEnabled) return createSequentialStudyTasks(state.terms, state.selectedStage).map(task => task.questionId);
  const stages = activeStages();
  return state.terms.flatMap(term => stages.flatMap(stage => (term.stages[stage] ?? []).map(question => question.id)));
}

function passProgressParts(questionIds = passProgressQuestionIds()) {
  const passed = questionIds.filter(id => hasPassingRating(state.progress.questions[id])).length;
  const scope = document.createElement("span");
  scope.className = "pass-progress-scope";
  scope.textContent = "不正解以外 ";
  return [scope, `${passed}／${questionIds.length}`];
}

function setPassProgressText(questionIds) {
  elements.passProgress.replaceChildren(...passProgressParts(questionIds));
}

function updateOverallProgress() {
  if (state.sequentialEnabled) {
    const tasks = createSequentialStudyTasks(state.terms, state.selectedStage);
    const passed = tasks.filter(task => hasPassingRating(state.progress.questions[task.questionId])).length;
    setPassProgressText(tasks.map(task => task.questionId));
    const plan = sequentialPlanForTerms(state.terms, state.selectedStage);
    elements.overallProgress.textContent = `習得 ${passed} / ${tasks.length}問`;
    elements.termProgress.classList.remove("is-hidden");
    elements.termProgress.textContent = `マスター ${plan.masteredDeckIds.length} / ${state.activeDeckIds.length}${activeSubjectUsesChapterDecks() ? "パート" : "デッキ"}`;
    elements.progressBar.style.width = `${tasks.length ? passed / tasks.length * 100 : 0}%`;
    return;
  }
  const mastery = getOverallMastery(
    state.terms,
    state.progress,
    state.subject.masteryTarget,
    activeStages(),
  );
  const percent =
    mastery.totalQuestions === 0
      ? 0
      : (mastery.masteredQuestions / mastery.totalQuestions) * 100;
  elements.overallProgress.textContent = `習得 ${mastery.masteredQuestions} / ${mastery.totalQuestions}問`;
  setPassProgressText(passProgressQuestionIds());
  // 問題スタイルを選んだ時の習得数は「習得」と重なるので表示しない。
  elements.termProgress.classList.toggle("is-hidden", Boolean(state.selectedStage));
  elements.termProgress.textContent = `完全習得 ${mastery.masteredTerms} / ${mastery.totalTerms}${termUnitLabel()}`;
  elements.progressBar.style.width = `${percent}%`;
}

const aiQuestion = createAiChat({
  dialog: elements.aiQuestionDialog,
  getAccessKey: getStoredAccessKey,
  requestRelayUrl: () => cloudRequest("/v1/ai-relay"),
  getContext() {
    const question = currentQuestion(), term = currentTerm();
    if (!question || !term || !state.answerVisible || !showsAiQuestion(state.subject)) return null;
    return {
      key: `${state.activeSubjectId}:${question.id}`,
      prompt: question.prompt,
      answer: getQuestionAnswerDisplayText(question),
      explanation: getQuestionExplanation(term, question),
    };
  },
  onOpen: pauseForAiQuestion,
});

const studyFieldEditor = createStudyFieldEditor({
  root: elements.studyShell,
  context() {
    const question=currentQuestion(), term=currentTerm();
    if (!question || !term || state.saving) return null;
    return {questionId:question.id,termId:term.id,subjectId:state.activeSubjectId,deckId:deckForQuestion(question.id)?.entry.id,original:isOriginalSession()};
  },
  pause() {
    stopStudyClock(); stopListeningSequence(); state.inlineEditing=true;
    if(isListeningMode()) {state.listeningPaused=true; void queueActiveSessionSave().catch(() => {});}
  },
  async load(snapshot) {
    if(snapshot.original) return {...currentQuestion()};
    return cloudRequest('/v1/question-editor?'+new URLSearchParams({subject:snapshot.subjectId,deck:snapshot.deckId,question:snapshot.questionId}));
  },
  async save(snapshot,field,pending,loaded) {
    if(snapshot.questionId!==state.currentTask?.questionId) throw new Error("表示中の問題が変わりました。開き直してください。");
    if(snapshot.original) {
      const questions=originalDeck.terms.map(term=>({...term.stages.beginner[0]}));
      const question=questions.find(question=>question.id===snapshot.questionId); question[field]=pending.value;
      await saveOriginalQuestionEdit(questions);
      for(const term of originalDeck.terms) for(const question of term.stages.beginner) {
        if(question.id===snapshot.questionId){question[field]=pending.value;if(field==='prompt')term.term=pending.value;}
      }
      const questionInView=currentQuestion();questionInView[field]=pending.value;
      if(field==='prompt')currentTerm().term=pending.value;
      return;
    }
    const result=await cloudRequest('/v1/question-editor',{method:'POST',body:JSON.stringify({
      subjectId:snapshot.subjectId,deckId:snapshot.deckId,questionId:snapshot.questionId,
      action:'field',field,value:pending.value,operationId:pending.operationId,revision:loaded.revision,
    })});
    if(!result.ok || !result.term || !result.deckEntry) throw new Error("保存結果を確認できませんでした。");
    const patch=result.term, questionPatches=new Map(Object.values(patch.stages).flat().map(question=>[question.id,question]));
    const deck=deckForQuestion(snapshot.questionId);
    for(const term of new Set([...state.allTerms,...state.terms,...deck.terms])) {
      if(term.id!==patch.id)continue;
      for(const [key,value] of Object.entries(patch))if(key!=='stages')term[key]=structuredClone(value);
      for(const question of Object.values(term.stages).flat())if(questionPatches.has(question.id))Object.assign(question,structuredClone(questionPatches.get(question.id)));
    }
    for(const [id,question] of questionPatches)if(state.questionById.has(id))Object.assign(state.questionById.get(id),structuredClone(question));
    Object.assign(deck.entry,result.deckEntry);deck.subject.contentVersion=result.deckEntry.contentVersion;
    for(const entry of state.deckEntries)if(entry.id===snapshot.deckId)Object.assign(entry,result.deckEntry);
    const subject=state.subjectEntries.find(subject=>subject.id===snapshot.subjectId);
    for(const entry of subject?.decks??[])if(entry.id===snapshot.deckId)Object.assign(entry,result.deckEntry);
  },
  finish() {state.inlineEditing=false;renderQuestion();startStudyClock();},
});

const vocabularyStreamView = createVocabularyStreamView(document.querySelector("#vocabulary-stream-panel"), {
  reveal: () => isListeningMode() ? advanceListeningManually() : revealCurrentAnswer(),
  rate: (index, rating) => {
    if (index === 0 && !state.vocabularyStreamRows[0]?.activityId) void rateCurrentQuestion(rating);
    else void reviseVocabularyStreamRating(index, rating);
  },
  back: () => isListeningMode() ? goBackListeningOneStep() : goBackOneStep(),
  toggle: toggleListening,
  advance: advanceListeningManually,
  togglePlayback: target => {
    if (!elements.studyMenuLayer.contains(target)) toggleVocabularyStreamPlayback();
  },
  pausePlayback: pauseVocabularyStreamPlayback,
});

function memorizeStreamSpeechPaused() {
  return isVocabularyStream() && state.vocabularyStreamSpeechPaused;
}

function vocabularyStreamPlaybackReady() {
  return isVocabularyStream() && Boolean(state.currentTask) && !hasReachedQuestionLimit() &&
    !state.studyMenuOpen && !state.inlineEditing;
}

// 3語表示でボタン以外をタップした時。聞き流しは読み上げと自動送りを、暗記モードは自動の読み上げを止め・再開する。
function toggleVocabularyStreamPlayback() {
  if (!vocabularyStreamPlaybackReady()) return;
  if (isListeningMode()) {
    toggleListening();
    return;
  }
  // 再開は利用者の操作の中で行い、止めていた読み上げを続きから鳴らす。読み終えていた時は今の単語を読み直す。
  speechController.unlock();
  if (state.vocabularyStreamSpeechPaused) {
    state.vocabularyStreamSpeechPaused = false;
    renderVocabularyStream();
    showListeningPlaybackFeedback("play");
    if (speechController.paused && speechController.resume()) return;
    speechController.stop();
    if (state.answerVisible) autoSpeakAnswerAndOverview();
    else autoSpeakQuestion();
    return;
  }
  state.vocabularyStreamSpeechPaused = true;
  renderVocabularyStream();
  if (!speechController.pause()) speechController.stop();
  showListeningPlaybackFeedback("pause");
}

// 過去の単語へ遡り始めた時は止めるだけにし、止まっている時はそのままにする。
function pauseVocabularyStreamPlayback() {
  if (!vocabularyStreamPlaybackReady()) return;
  if (isListeningMode() ? state.listeningPaused : state.vocabularyStreamSpeechPaused) return;
  if (isListeningMode() && deferUntilRatingSaved(pauseVocabularyStreamPlayback)) return;
  toggleVocabularyStreamPlayback();
}

function vocabularyStreamSummary() {
  const batch = state.questionBatch;
  const count = batch ? `${batch.completedQuestionIds.length}／${batch.questionIds.length}問` : `${launchAnsweredCount()}問`;
  // 3語表示（暗記・聞き流し）でも「不正解以外 20／100」を同じ定義で見せる。
  return [...passProgressParts(), ` · 今回 ${count} · ${formatStudyDuration(launchStudySeconds())}`];
}

function syncVocabularyStreamRows() {
  if (!isVocabularyStream() || !state.currentTask) return;
  const first = state.vocabularyStreamRows[0];
  if (!first || first.questionId !== state.currentTask.questionId || first.activityId) {
    state.vocabularyStreamRows.unshift({ ...state.currentTask, answerVisible: state.answerVisible,
      rating: "", activityId: "", previousRecord: null, answeredAt: "", routineCounted: false });
    state.vocabularyStreamRows = state.vocabularyStreamRows.slice(0, vocabularyStreamRowLimit);
  }
  state.vocabularyStreamRows[0].answerVisible = state.answerVisible;
}

function renderVocabularyStream() {
  if (!isVocabularyStream() || !state.currentTask) return;
  syncVocabularyStreamRows();
  vocabularyStreamView.render({
    rows: state.vocabularyStreamRows,
    currentTask: state.currentTask,
    answerVisible: state.answerVisible,
    saving: studyControlsLocked(),
    listening: isListeningMode(),
    paused: isListeningMode() ? state.listeningPaused : state.vocabularyStreamSpeechPaused,
    savingRows: vocabularyStreamSavingRows,
    canGoBack: state.history.length > 0,
    summary: vocabularyStreamSummary(),
    resolve(row) {
      const term = termForTask(row), question = questionForTask(row);
      return term && question ? { word: term.term, meaning: getQuestionAnswerDisplayText(question) } : null;
    },
    interval(rating) { return formatInterval(state.reviewSettings[`${rating}Seconds`]); },
  });
}

async function reviseVocabularyStreamRating(index, rating, { soundPlayed = false } = {}) {
  const row = state.vocabularyStreamRows[index];
  if (!isVocabularyStream() || !row?.activityId || vocabularyStreamSavingRows.has(row) ||
      state.vocabularyStreamRows.slice(0, index).some(newer => newer.questionId === row.questionId)) return;
  const question = questionForTask(row);
  const term = termForTask(row);
  if (!question || !term) return;
  const busy = state.saving || state.vocabularyStreamRatingSaving;
  // 待つ間に新しい行が増えても、押した行を訂正する。
  if (deferRatingUntilSaved(rating, () => {
    const position = state.vocabularyStreamRows.indexOf(row);
    return position >= 0 ? reviseVocabularyStreamRating(position, rating, { soundPlayed: true }) : undefined;
  }, busy)) return;
  if (busy) return;
  if (!soundPlayed) ratingSoundPlayer.play(rating);
  // 選択中の評価をもう一度押した時は押下を取り消し、評価なし（回答前の学習記録）へ戻す。
  if (row.rating === rating) rating = "";
  const reviseAnalysis = createQuestionAnalysisSnapshot(state.subject, term, question);
  const listening = isListeningMode();
  const studyMode = state.studyMode;
  const sessionDatasetVersion = state.sessionDatasetVersion;
  const failuresBefore = listeningSaves.failures;
  let finishPreparation;
  vocabularyStreamRatingPreparation = new Promise(resolve => { finishPreparation = resolve; });
  const ratingSave = startRatingSave();
  vocabularyStreamSavingRows.add(row);
  state.vocabularyStreamRatingSaving = true;
  if (!listening) state.saving = true;
  renderActionControls();
  let routineChange = null;
  let before = null;
  let failed = false;
  const saveRevision = async () => {
    // 自動送りの保存より後に訂正し、さらに後の自動送りは訂正の保存を待つ。
    if (failuresBefore !== listeningSaves.failures) return false;
    await studySessionSave.catch(() => {});
    if (sessionDatasetVersion !== state.sessionDatasetVersion || studyMode !== state.studyMode ||
        state.vocabularyStreamRows.some(newer => newer !== row && newer.questionId === row.questionId &&
          (!newer.activityId || Date.parse(newer.answeredAt ?? "") > Date.parse(row.answeredAt ?? "")))) return false;
    const beforeRecord = state.progress.questions[row.questionId];
    before = {
      record: beforeRecord ? { ...beforeRecord } : null,
      session: captureActiveSession(), history: [...state.history],
      routine: normalizeStudyRoutineRun(state.routineRun), updatedAt: state.progress.updatedAt,
    };
    if (row.previousRecord) state.progress.questions[row.questionId] = { ...row.previousRecord };
    else delete state.progress.questions[row.questionId];
    const answeredAt = row.answeredAt || (row.rating ? beforeRecord?.lastAnsweredAt : null) || new Date().toISOString();
    if (rating) rateQuestion(state.progress, row.questionId, rating, state.subject.masteryTarget,
      state.reviewSettings, new Date(answeredAt));
    const oldRating = row.rating;
    state.ratingCounts = reviseRatingCounts(state.ratingCounts, oldRating, rating);
    if (state.questionBatch && !state.questionBatch.questionIds.includes(row.questionId)) {
      state.questionLimitRatings = reviseRatingCounts(state.questionLimitRatings, oldRating, rating);
    }
    updateQuestionBatch(row.questionId, rating);
    state.queue = state.queue.filter(task => task.questionId !== row.questionId);
    if (rating === "again" && (!listening || state.questionBatch)) state.retryQuestionIds.add(row.questionId);
    else state.retryQuestionIds.delete(row.questionId);
    enqueueDueSessionTasks();
    ensureUnseenTasksQueued();
    enqueuePendingRetryTasksImmediately();
    if (state.inRoutine && activeRoutineItem()) {
      const itemIndex = state.routineRun.currentIndex;
      const key = JSON.stringify([datasetVersionForQuestion(row.questionId), row.questionId]);
      const items = state.routineRun.items.map((item, position) => position === itemIndex ? {
        ...item,
        completedCount: Math.max(0, item.completedCount - (row.routineCounted ? 1 : 0)),
        ...(item.completedQuestionKeys && row.routineCounted ? { completedQuestionKeys: item.completedQuestionKeys.filter(value => value !== key) } : {}),
        ratingCounts: reviseRatingCounts(item.ratingCounts, oldRating, ""),
      } : item);
      routineChange = recordStudyRoutineQuestion({ ...state.routineRun, items }, state.activeSubjectId,
        datasetVersionForQuestion(row.questionId), row.questionId, 0, rating,
        { uniqueQuestions: Boolean(state.questionBatch), deferCompletion: hasPendingRoutineOvertimeReview() });
      restoreRoutineRun(routineChange.run);
      row.routineCounted = routineChange.counted;
      if (!activeRoutineItem()?.overtimePending) clearRoutineOvertime();
    }
    row.rating = rating;
    row.answeredAt = answeredAt;
    // 訂正より古い操作は戻さず、この後に進んだ問題の戻り方だけを残す。
    state.history = [];
    const record = state.progress.questions[row.questionId] ? { ...state.progress.questions[row.questionId] } : null;
    const session = captureActiveSession();
    const routineRun = routineChange?.changed ? normalizeStudyRoutineRun(state.routineRun) : undefined;
    if (routineChange?.completedItem) ratingSave.locksControls = true;
    if (listening && routineChange?.completedItem) {
      stopListeningSequence();
      state.listeningPaused = true;
      state.saving = true;
    }
    finishPreparation();
    studySessionSave = studySessionSave.catch(() => {}).then(() => saveCloudStudyAnswer(
      datasetVersionForQuestion(row.questionId), row.questionId, record, session, {
        studyMode, reviseActivityId: row.activityId, reviseAnalysis, reviseRating: rating, sessionDatasetVersion, routineRun,
      },
    ));
    const saved = await studySessionSave;
    setSavedSessionForMode(studyMode, saved.session);
    return true;
  };
  // 聞き流しでは評価の保存中も再生を続け、後続の進行保存だけを順番に待たせる。
  const save = listening ? listeningSaves.tail.then(saveRevision) : saveRevision();
  const settled = save.then(() => {}, () => {});
  if (listening) {
    listeningSaves.tail = settled;
    listeningSaves.pending.push(settled);
  }
  try {
    await save;
  } catch (error) {
    failed = true;
    if (before) {
      if (before.record) state.progress.questions[row.questionId] = before.record;
      else delete state.progress.questions[row.questionId];
      state.progress.updatedAt = before.updatedAt;
      restoreActiveSession(before.session, { updateControls: false });
      state.answerVisible = before.session?.answerVisible === true;
      state.history = before.history;
      restoreRoutineRun(before.routine);
    }
    if (listening) {
      listeningSaves.failures += 1;
      stopListeningSequence();
      state.listeningPaused = true;
    }
    ratingSaves.generation += 1;
    state.unlockMessage = `評価を保存できませんでした。${error.message}`;
  } finally {
    finishPreparation();
    vocabularyStreamSavingRows.delete(row);
    state.vocabularyStreamRatingSaving = false;
    if (!listening || failed || routineChange?.completedItem) state.saving = false;
    if (listening) listeningSaves.pending.splice(listeningSaves.pending.indexOf(settled), 1);
  }
  try {
    if (routineChange?.completedItem && !failed) {
      setVocabularyStreamScreen(false);
      showRoutineStepCompletion(routineChange);
    } else renderQuestion();
  } finally {
    ratingSave.finish();
  }
}

function renderQuestion() {
  if (showQuestionLimitCompletion()) return;
  setVocabularyStreamScreen(isVocabularyStream() && Boolean(state.currentTask));
  const term = currentTerm();
  const question = currentQuestion();
  if (!term || !question) {
    renderCompletion();
    return;
  }
  // 完了画面から一手戻った時に、完了画面の続きの操作を残さない。
  state.routineCompletionAction = "";
  state.routineTransition = null;
  if (isVocabularyStream()) {
    elements.completionCard.classList.add("is-hidden");
    elements.contextCard.classList.add("is-hidden");
    elements.questionCard.classList.add("is-hidden");
    renderVocabularyStream();
    renderActionControls();
    updateStudyTimeDisplay();
    updateOverallProgress();
    elements.unlockNotice.textContent = state.unlockMessage;
    elements.unlockNotice.classList.toggle("is-hidden", !state.unlockMessage);
    state.unlockMessage = "";
    return;
  }
  const vocabularyMode = state.subject?.learningType === "vocabulary";
  const stagedClassicalChineseMeaning =
    isClassicalChineseMeaningQuestion(state.currentTask, question);

  elements.completionCard.classList.add("is-hidden");
  elements.contextCard.classList.remove("is-hidden");
  elements.questionCard.classList.remove("is-hidden");
  elements.questionCard.classList.toggle("is-vocabulary", vocabularyMode);
  elements.questionCard.classList.toggle(
    "is-staged-term",
    stagedClassicalChineseMeaning,
  );
  elements.actionDock.classList.remove("is-hidden");
  updateSpeechButtons();

  elements.contextCard.classList.toggle(
    "is-beginner-stage",
    question.stage === "beginner",
  );
  const hidesTerm = shouldHideTerm(question, state.answerVisible);
  elements.contextCard.classList.toggle("is-vocabulary", vocabularyMode);
  elements.contextCard.classList.toggle(
    "is-hidden",
    (vocabularyMode && hidesTerm) || stagedClassicalChineseMeaning ||
      Boolean(state.subject?.simpleQuestions) ||
      hiddenTermCardSubjectIds.has(state.activeSubjectId),
  );
  elements.stageName.classList.toggle(
    "is-hidden",
    vocabularyMode || stagedClassicalChineseMeaning,
  );
  elements.stageName.textContent = vocabularyMode
    ? ""
    : questionStyleLabel(question.stage);
  elements.termTitle.textContent = hidesTerm
    ? vocabularyMode
      ? ""
      : questionStyleLabel(question.stage)
    : term.term;
  const showsClassicalChineseReading =
    !stagedClassicalChineseMeaning ||
    state.answerVisible ||
    state.classicalChineseReadingVisible;
  elements.termReading.textContent = hidesTerm
    ? vocabularyMode
      ? "答えを表示すると単語と品詞を確認できます"
      : "問題文とは別の用語欄と読みは、回答を表示するまで表示されません"
    : showsClassicalChineseReading
      ? term.reading
      : "";
  elements.termReading.classList.toggle(
    "is-hidden",
    stagedClassicalChineseMeaning && !showsClassicalChineseReading,
  );
  elements.contextCard.classList.toggle("reveals-term", !hidesTerm);

  elements.questionNumber.textContent = `${
    state.completedRoundCount + 1
  }周目｜${isListeningMode() ? "聞き流し" : "出題"} ${
    state.answeredThisSession + 1
  }｜今回 ${launchAnsweredCount()}問`;
  updateStudyTimeDisplay();
  const displayedQuestionPrompt = getQuestionPromptForDisplay(
    question,
    state.answerVisible,
  );
  elements.questionSpokenBlock.classList.remove("is-hidden");
  elements.questionSpeech.classList.toggle(
    "is-hidden",
    !speechController.supported || stagedClassicalChineseMeaning,
  );
  elements.questionText.textContent = stagedClassicalChineseMeaning
    ? term.term
    : displayedQuestionPrompt;
  elements.questionReading.textContent =
    stagedClassicalChineseMeaning && showsClassicalChineseReading
      ? `読み：${term.reading}`
      : "";
  elements.questionReading.classList.toggle(
    "is-hidden",
    !stagedClassicalChineseMeaning || !showsClassicalChineseReading,
  );
  const answerDisplayText = getQuestionAnswerDisplayText(question);
  renderEmphasizedText(
    elements.answerText,
    stagedClassicalChineseMeaning
      ? `意味：${answerDisplayText}`
      : answerDisplayText,
  );
  elements.answerPanel.classList.toggle("is-hidden", !state.answerVisible);
  elements.answerNote.classList.toggle(
    "is-hidden",
    !state.answerVisible || !question.answerNote,
  );
  elements.answerNote.textContent = question.answerNote;
  renderVocabularySpeechGroups();

  const explanation = getQuestionExplanation(term, question);
  const yearMnemonic = getQuestionYearMnemonic(term, question);
  const showsYearMnemonic =
    state.answerVisible && Boolean(yearMnemonic);
  const showsTermOverview =
    state.answerVisible && (Boolean(explanation) || showsYearMnemonic);
  elements.termOverviewText.classList.toggle(
    "is-hidden",
    !state.answerVisible || !explanation,
  );
  elements.yearMnemonic.classList.toggle("is-hidden", !showsYearMnemonic);
  elements.yearMnemonicSpeech.classList.toggle(
    "is-hidden",
    !speechController.supported || !showsYearMnemonic,
  );
  elements.yearMnemonicText.textContent = prepareMnemonicDisplayText(
    yearMnemonic,
  );
  elements.overviewSpeech.classList.toggle(
    "is-hidden",
    !speechController.supported || !explanation,
  );
  renderEmphasizedText(
    elements.termOverviewText,
    explanation,
  );
  renderAiQuestionButton();
  renderQuestionMap(question, state.answerVisible);
  answerVisuals.render(question, state.answerVisible, state.activeSubjectId);
  const showsTermImage = renderQuestionImage(question, state.answerVisible);
  const showsSupplement = showsTermOverview || showsTermImage || state.answerVisible;
  elements.termOverview.classList.toggle("is-hidden", !showsSupplement);
  renderTermTags(term, question, showsSupplement);

  renderActionControls();
  setQueueProgressText(state.queue.length + 1);
  if (state.questionBatch && !state.inRoutine) {
    elements.queueProgress.textContent = `今回の学習 ${state.questionBatch.completedQuestionIds.length}／${state.questionBatch.questionIds.length}問`;
  }
  renderRoutineSetupContext();
  elements.unlockNotice.textContent = state.unlockMessage;
  elements.unlockNotice.classList.toggle("is-hidden", !state.unlockMessage);
  state.unlockMessage = "";

  updateOverallProgress();
  scheduleQuestionHeadingFit();
  setContentDensity(
    elements.questionCard,
    stagedClassicalChineseMeaning ? term.term : displayedQuestionPrompt,
    answerDisplayText,
    explanation,
    yearMnemonic,
  );
  const fittedAnswerElements = [elements.answerText];
  if (explanation) {
    fittedAnswerElements.push(elements.termOverviewText);
  }
  if (showsYearMnemonic) {
    fittedAnswerElements.push(elements.yearMnemonicText);
  }
  fitTextInsideCard(
    elements.questionCard,
    fittedAnswerElements,
    state.answerVisible,
  );
}

function renderCompletion() {
  setVocabularyStreamScreen(false);
  answerVisuals.reset();
  speechController.stop();
  state.currentTask = null;
  elements.contextCard.classList.add("is-hidden");
  elements.questionCard.classList.add("is-hidden");
  elements.completionCard.classList.remove("is-hidden");
  updateRoundProgressDisplay();
  const listening = isListeningMode();
  elements.completionReturn.classList.remove("is-hidden");
  elements.completionHome.classList.add("is-hidden");
  elements.routineResultSummary.classList.add("is-hidden");
  renderRatingResult(
    activeRoutineItem()?.ratingCounts ?? state.ratingCounts,
  );
  const routineItem = activeRoutineItem();
  const waitsForMemorizeRetry =
    !listening && state.activeSession && state.retryQuestionIds.size > 0;
  if (
    routineItem &&
    routineRemainingCount(routineItem) > 0 &&
    !waitsForMemorizeRetry
  ) {
    state.routineCompletionAction = "reselect";
    state.routineTransition = null;
    elements.actionDock.classList.add("is-hidden");
    elements.listeningDock.classList.add("is-hidden");
    elements.completionEyebrow.textContent = "学習内容を選び直す";
    if (studyRoutineUsesDeckTarget(routineItem)) {
      const unit = routineUnitLabel(routineItem);
      elements.completionTitle.textContent =
        `${routineSubjectTitle(routineItem.subjectId)}の選んだ${unit}で出題できる問題を終えました`;
      elements.completionMessage.textContent =
        `この項目は${routineItemCompleted(routineItem)}／${routineItem.deckTarget}${unit}まで完了しています。残り${routineRemainingText(routineItem)}を選んでください。`;
    } else {
      elements.completionTitle.textContent =
        `${routineSubjectTitle(routineItem.subjectId)}の現在出題できる問題をすべて終えました`;
      elements.completionMessage.textContent =
        `この項目は${routineItem.completedCount}／${routineItem.questionTarget}問まで完了しています。残り${routineRemainingCount(routineItem)}問を進めるデッキや学習方法を選んでください。`;
    }
    elements.completionReturn.textContent =
      `残り${routineRemainingText(routineItem)}の学習内容を選ぶ`;
    updateOverallProgress();
    return;
  }
  state.routineCompletionAction = "";
  elements.completionReturn.textContent = "開始画面に戻る";
  if (state.sequentialEnabled) {
    const plan = sequentialPlanForTerms(state.terms, state.selectedStage);
    elements.completionEyebrow.textContent = "今回の出題を完了";
    elements.completionTitle.textContent = plan.currentDeckId
      ? "現在のパートで出題できる問題を終えました"
      : "選んだ範囲をすべてマスターしています";
    elements.completionMessage.textContent = plan.currentDeckId && listening
      ? "次のパートへ進むには、今のパートの全問題を「難しい・正解・簡単」のいずれかで評価してください。"
      : "復習時期が来た問題は、次回も優先して出題します。";
    renderActionControls();
    updateOverallProgress();
    return;
  }
  if (listening) {
    setQueueProgressText(0);
    elements.completionEyebrow.textContent = "一巡完了";
    elements.completionTitle.textContent = `聞き流しを${state.sessionTasks.length}問完了しました`;
    elements.completionMessage.textContent = `今回選んだ${state.terms.length}${termUnitLabel()}・${state.sessionTasks.length}問を一通り聞き終えました。学習時間は${formatStudyDuration(state.studySeconds)}です。`;
    renderActionControls();
    updateOverallProgress();
    return;
  }
  elements.completionEyebrow.textContent = "全段階完了";
  if (state.activeSession && state.retryQuestionIds.size > 0) {
    if (showPendingRetryImmediately()) return;
    elements.completionTitle.textContent =
      "不正解だった問題を再出題できませんでした";
    elements.completionMessage.textContent =
      "開始画面へ戻り、前回の続きから再開してください。";
    renderActionControls();
    updateOverallProgress();
    return;
  }
  const nextDueAt = getNextDueAt(
    state.terms,
    state.progress,
    state.subject.masteryTarget,
    state.selectedStage,
  );
  const mastery = getOverallMastery(
    state.terms,
    state.progress,
    state.subject.masteryTarget,
    activeStages(),
  );
  if (nextDueAt) {
    elements.completionTitle.textContent = "現在、復習時刻を迎えた問題はありません";
    elements.completionMessage.textContent = `次の復習は ${new Intl.DateTimeFormat("ja-JP", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(nextDueAt))} です。`;
  } else if (mastery.masteredTerms === mastery.totalTerms) {
    elements.completionMessage.textContent =
      "今回選んだ範囲を完全習得しました。復習予定は設定した間隔で追加されます。";
  } else {
    elements.completionTitle.textContent = "現在出題できる問題はありません";
    elements.completionMessage.textContent =
      "前段階の問題を習得すると、次の段階がデッキへ追加されます。";
  }
  renderActionControls();
  updateOverallProgress();
}

function buildQueue() {
  if (state.sequentialEnabled) {
    state.queue = sequentialPlanForTerms(state.terms, state.selectedStage).queue;
    return;
  }
  const tasks = (usesOneQuestionPerTerm()
    ? createTermQuestionQueue
    : createQuestionQueue)(
    state.terms,
    state.progress,
    state.subject.masteryTarget,
    state.selectedStage,
  );
  state.queue = state.shuffleEnabled ? shuffleTasks(tasks) : tasks;
}

function applyQuestionRating(term, question, rating) {
  const stageBefore = state.selectedStage
    ? null
    : getTermStage(term, state.progress, state.subject.masteryTarget);
  rateQuestion(
    state.progress,
    question.id,
    rating,
    state.subject.masteryTarget,
    state.reviewSettings,
  );
  if (state.sequentialEnabled || state.questionBatch) return;
  if (state.selectedStage || usesOneQuestionPerTerm()) {
    return;
  }
  const stageAfter = getTermStage(
    term,
    state.progress,
    state.subject.masteryTarget,
  );
  if (stageAfter === stageBefore) {
    return;
  }
  if (stageAfter === "complete") {
    return;
  }
  addTasksToActiveSession(
    getTasksForStage(term, stageAfter, state.progress),
  );
}

async function rateListeningQuestion(rating, { soundPlayed = false } = {}) {
  if (hasReachedQuestionLimit()) return;
  const late = isVocabularyStream() ? null : lateListeningRatingTarget();
  if (late) {
    await ratePreviousListeningQuestion(rating, late);
    return;
  }
  state.lateListeningRating = null;
  const term = currentTerm();
  const question = currentQuestion();
  if (!term || !question || !state.answerVisible) return;
  if (deferRatingUntilSaved(rating, () => rateListeningQuestion(rating, { soundPlayed: true }))) return;
  if (state.saving) return;
  if (!soundPlayed) ratingSoundPlayer.play(rating);
  const resumesFromPause = state.listeningPaused;
  stopListeningSequence();
  if (listeningSaves.pending.length > 0) {
    // 前の問題の保存が終わってから評価を保存する。保存に失敗して巻き戻った時は評価しない。
    const failuresBefore = listeningSaves.failures;
    state.saving = true;
    renderActionControls();
    await listeningSaves.tail;
    state.saving = false;
    if (failuresBefore !== listeningSaves.failures) return;
  }
  const ratingSave = startRatingSave();
  try {
    await recordListeningRating(term, question, rating, resumesFromPause, ratingSave);
  } finally {
    ratingSave.finish();
  }
}

async function recordListeningRating(term, question, rating, resumesFromPause, ratingSave) {
  stopStudyClock();
  state.saving = true;
  renderActionControls();
  const pendingStudySessionSave = studySessionSave.catch(() => {});
  const pendingStudyTimeSave = queueCurrentStudyTimeSave();
  const snapshot = createRatingUndoSnapshot({
    progress: state.progress,
    questionId: question.id,
    queue: state.queue,
    currentTask: state.currentTask,
    answerVisible: state.answerVisible,
    answeredThisSession: state.answeredThisSession,
    ratingCounts: state.ratingCounts,
    unlockMessage: state.unlockMessage,
  });
  snapshot.studySession = captureActiveSession();
  if (state.inRoutine) {
    snapshot.routineRun = normalizeStudyRoutineRun(state.routineRun);
  }
  const activity = createRatingActivity(term, question, rating);
  snapshot.studyActivityEventId = activity.eventId;
  snapshot.studyActivityDatasetVersion = datasetVersionForQuestion(question.id);
  const historyBefore = [...state.history];
  const streamRow = isVocabularyStream() ? state.vocabularyStreamRows[0] : null;
  if (streamRow) {
    streamRow.rating = rating;
    streamRow.activityId = activity.eventId;
    streamRow.previousRecord = snapshot.previousQuestionRecord;
    streamRow.answerVisible = true;
    vocabularyStreamSavingRows.add(streamRow);
  }
  state.ratingCounts = addRatingCount(state.ratingCounts, rating);
  applyQuestionRating(term, question, rating);
  if (streamRow) streamRow.answeredAt = state.progress.questions[question.id].lastAnsweredAt;
  state.unseenQuestionIds.delete(question.id);
  if (state.questionBatch && rating === "again") state.retryQuestionIds.add(question.id);
  else state.retryQuestionIds.delete(question.id);
  updateQuestionBatch(question.id, rating);
  state.answeredThisSession += 1;
  state.currentTask = null;
  ratedQuestionId = question.id;
  ensureUnseenTasksQueued();
  ratedQuestionId = "";
  state.currentTask = state.queue.shift() ?? null;
  state.answerVisible = false;
  state.answerRevealedAt = 0;
  const listeningPassComplete = !state.currentTask;
  const sessionComplete =
    listeningPassComplete && state.retryQuestionIds.size === 0 && state.unseenQuestionIds.size === 0;
  const routineChange = recordActiveRoutineQuestion(
    question.id,
    state.screenStudySeconds,
    rating,
    { completedDeckIds: state.inRoutine && sessionComplete ? [...state.activeDeckIds] : [] },
  );
  if (streamRow) streamRow.routineCounted = routineChange?.counted === true;
  ratingSave.locksControls = Boolean(routineChange?.completedItem) || listeningPassComplete;
  snapshot.completedRoundId = sessionComplete
    ? snapshot.studySession?.roundId
    : null;
  if (sessionComplete) {
    state.activeSession = false;
    state.listeningPaused = true;
  }
  startNewStudyScreen();
  if (!routineChange?.completedItem) {
    renderQuestion();
  }
  window.scrollTo({ top: 0, behavior: "smooth" });

  try {
    await pendingStudySessionSave;
    await pendingStudyTimeSave;
    const saved = await saveCloudStudyAnswer(
      snapshot.studyActivityDatasetVersion,
      question.id,
      state.progress.questions[question.id],
      captureActiveSession(),
      {
        studyMode: "listen-answer",
        activity,
        completeRoundId: snapshot.completedRoundId,
        sessionDatasetVersion: state.sessionDatasetVersion,
        routineRun: routineChange?.changed ? state.routineRun : undefined,
      },
    );
    vocabularyStreamSavingRows.delete(streamRow);
    setSavedSessionForMode("listen-answer", saved.session);
    setRoundProgress(saved.roundProgress);
  } catch (error) {
    vocabularyStreamSavingRows.delete(streamRow);
    ratingSaves.generation += 1;
    restoreRatingUndoSnapshot(state.progress, snapshot, state.reviewSettings);
    restoreActiveSession(snapshot.studySession, { updateControls: false });
    if (Object.hasOwn(snapshot, "routineRun")) {
      restoreRoutineRun(snapshot.routineRun);
    }
    state.history = historyBefore;
    state.answerVisible = true;
    state.listeningPaused = true;
    state.unlockMessage = error.message;
    state.saving = false;
    ensureCurrentStudyScreen();
    renderQuestion();
    return;
  }

  pushHistory(snapshot);
  state.saving = false;
  if (showQuestionLimitCompletion()) return;
  if (routineChange?.completedItem) {
    if (sessionComplete) {
      setSavedSessionForMode("listen-answer", null);
    }
    showRoutineStepCompletion(routineChange);
    return;
  }
  if (listeningPassComplete) {
    state.listeningPaused = true;
    if (sessionComplete) {
      setSavedSessionForMode("listen-answer", null);
    }
    renderActionControls();
    return;
  }
  state.listeningPaused = false;
  if (resumesFromPause) {
    showListeningPlaybackFeedback("play");
  }
  if (isVocabularyStream()) renderActionControls();
  startStudyClock();
  const nextQuestionRunId = ++state.listeningRunId;
  state.listeningTimer = window.setTimeout(() => {
    state.listeningTimer = null;
    if (
      nextQuestionRunId === state.listeningRunId &&
      !state.listeningPaused &&
      isListeningMode()
    ) {
      beginListeningQuestion();
    }
  }, state.listeningQuestionIntervalSeconds * 1000);
}

// 次の問題の回答が出るまでは、直前に終えた問題を評価できる。
function lateListeningRatingTarget() {
  const late = state.lateListeningRating;
  return late &&
    isListeningMode() &&
    !state.answerVisible &&
    late.nextQuestionId === state.currentTask?.questionId
    ? late
    : null;
}

// 直前の問題の評価は、読み上げ中の問題を止めずに裏で保存する。評価なしで保存済みの
// 聞き流しの記録を評価付きの記録に置き換え、戻る操作では評価前のその問題へ戻す。
async function ratePreviousListeningQuestion(rating, late) {
  if (state.saving) return;
  const term = termForTask(late.task);
  const question = questionForTask(late.task);
  if (!term || !question) return;
  state.lateListeningRating = null;
  ratingSoundPlayer.play(rating);
  renderActionControls();
  const failuresBefore = listeningSaves.failures;
  let snapshot = null;
  let ratingCountsBefore = null;
  let routineRunBefore;
  let batchBefore;
  const save = listeningSaves.tail.then(async () => {
    // 前の問題の保存に失敗して巻き戻した後は、その問題をもう一度聞いてから評価する。
    if (failuresBefore !== listeningSaves.failures) return false;
    snapshot = createRatingUndoSnapshot({
      progress: state.progress,
      questionId: question.id,
      queue: [],
      currentTask: late.task,
      answerVisible: true,
      answeredThisSession: state.answeredThisSession,
      ratingCounts: state.ratingCounts,
      unlockMessage: "",
    });
    snapshot.studySession = late.undoSnapshot.studySession;
    if (Object.hasOwn(late.undoSnapshot, "routineRun")) {
      snapshot.routineRun = late.undoSnapshot.routineRun;
    }
    snapshot.completedRoundId = null;
    const activity = {
      ...createStudyActivity(question.id),
      rating,
      analysis: createQuestionAnalysisSnapshot(state.subject, term, question),
    };
    snapshot.studyActivityEventId = activity.eventId;
    snapshot.studyActivityDatasetVersion = datasetVersionForQuestion(question.id);
    ratingCountsBefore = state.ratingCounts;
    state.ratingCounts = addRatingCount(state.ratingCounts, rating);
    applyQuestionRating(term, question, rating);
    batchBefore = state.questionBatch;
    updateQuestionBatch(question.id, rating);
    if (state.questionBatch && rating === "again") {
      state.retryQuestionIds.add(question.id);
      refreshQuestionBatchQueue();
    }
    let routineRun;
    if (state.inRoutine) {
      routineRunBefore = state.routineRun;
      const change = reviseStudyRoutineListeningRating(
        state.routineRun,
        state.activeSubjectId,
        rating,
        { counted: late.routineCounted, datasetVersion: datasetVersionForQuestion(question.id), questionId: question.id },
      );
      if (change.changed) {
        restoreRoutineRun(change.run);
        routineRun = state.routineRun;
      }
    }
    const session = captureActiveSession();
    const sessionDatasetVersion = state.sessionDatasetVersion;
    studySessionSave = studySessionSave
      .catch(() => {})
      .then(() => saveCloudStudyAnswer(
        snapshot.studyActivityDatasetVersion,
        question.id,
        state.progress.questions[question.id],
        session,
        {
          studyMode: "listen-answer",
          activity,
          replaceActivityId: late.activity.eventId,
          sessionDatasetVersion,
          routineRun,
        },
      ));
    const saved = await studySessionSave;
    if (state.sessionDatasetVersion === sessionDatasetVersion) {
      setSavedSessionForMode("listen-answer", saved.session);
      setRoundProgress(saved.roundProgress);
    }
    return true;
  });
  const settled = save.then(() => {}, () => {});
  listeningSaves.tail = settled;
  listeningSaves.pending.push(settled);
  try {
    if (!(await save)) return;
    // 戻る操作で、評価なしの進行ではなく評価として取り消せるようにする。
    const historyIndex = state.history.findIndex(
      (entry) =>
        entry.type === "listening-advance" &&
        entry.studyActivityEventId === late.activity.eventId,
    );
    if (historyIndex >= 0) state.history[historyIndex] = snapshot;
    if (isListeningMode() && state.currentTask) renderQuestion();
  } catch (error) {
    if (snapshot) {
      restoreRatingUndoSnapshot(state.progress, snapshot, state.reviewSettings);
      state.ratingCounts = ratingCountsBefore;
      if (batchBefore) {
        updateQuestionBatch(question.id, batchBefore.completedQuestionIds.includes(question.id) ? "" : "again");
        state.retryQuestionIds.delete(question.id);
        refreshQuestionBatchQueue();
      }
      if (routineRunBefore !== undefined) restoreRoutineRun(routineRunBefore);
    }
    state.unlockMessage = `前の問題の評価を保存できませんでした。${error.message}`;
    if (isListeningMode() && state.currentTask) renderQuestion();
  } finally {
    listeningSaves.pending.splice(listeningSaves.pending.indexOf(settled), 1);
  }
}

async function rateCurrentQuestion(rating, { soundPlayed = false } = {}) {
  if (hasReachedQuestionLimit()) return;
  if (isListeningMode()) {
    await rateListeningQuestion(rating, { soundPlayed });
    return;
  }
  const term = currentTerm();
  const question = currentQuestion();
  if (!term || !question || !state.answerVisible) return;
  if (deferRatingUntilSaved(rating, () => rateCurrentQuestion(rating, { soundPlayed: true }))) return;
  if (state.saving) return;
  speechController.stop();
  if (!soundPlayed) ratingSoundPlayer.play(rating);
  const ratingSave = startRatingSave();
  try {
    await recordCurrentQuestionRating(term, question, rating, ratingSave);
  } finally {
    ratingSave.finish();
  }
}

async function recordCurrentQuestionRating(term, question, rating, ratingSave) {
  stopStudyClock();
  state.saving = true;
  renderActionControls();
  const pendingStudySessionSave = studySessionSave.catch(() => {});
  const pendingStudyTimeSave = queueCurrentStudyTimeSave();

  const snapshot = createRatingUndoSnapshot({
    progress: state.progress,
    questionId: question.id,
    queue: state.queue,
    currentTask: state.currentTask,
    answerVisible: state.answerVisible,
    answeredThisSession: state.answeredThisSession,
    ratingCounts: state.ratingCounts,
    unlockMessage: state.unlockMessage,
  });
  snapshot.studySession = captureActiveSession();
  if (state.inRoutine) {
    snapshot.routineRun = normalizeStudyRoutineRun(state.routineRun);
  }
  const activity = createRatingActivity(term, question, rating);
  snapshot.studyActivityEventId = activity.eventId;
  const historyBefore = [...state.history];
  const streamRow = isVocabularyStream() ? state.vocabularyStreamRows[0] : null;
  if (streamRow) {
    streamRow.rating = rating;
    streamRow.activityId = activity.eventId;
    streamRow.previousRecord = snapshot.previousQuestionRecord;
    streamRow.answerVisible = true;
    vocabularyStreamSavingRows.add(streamRow);
  }
  state.ratingCounts = addRatingCount(state.ratingCounts, rating);
  applyQuestionRating(term, question, rating);
  if (streamRow) streamRow.answeredAt = state.progress.questions[question.id].lastAnsweredAt;
  state.unseenQuestionIds.delete(question.id);
  updateQuestionBatch(question.id, rating);
  if (rating === "again") {
    state.retryQuestionIds.add(question.id);
  } else {
    state.retryQuestionIds.delete(question.id);
  }
  state.answeredThisSession += 1;
  state.currentTask = null;
  ratedQuestionId = question.id;
  enqueueDueSessionTasks();
  ensureUnseenTasksQueued();
  enqueuePendingRetryTasksImmediately();
  ratedQuestionId = "";
  state.currentTask = state.queue.shift() ?? null;
  state.answerVisible = false;
  state.answerRevealedAt = 0;
  const sessionComplete =
    !state.currentTask &&
    state.unseenQuestionIds.size === 0 &&
    state.retryQuestionIds.size === 0;
  snapshot.completedRoundId = sessionComplete
    ? snapshot.studySession?.roundId
    : null;
  if (sessionComplete) {
    state.activeSession = false;
  }
  // 一周を終えた時は、選んでいたデッキ（パート）をメニューの消化数へ加える。
  const completedDeckIds = state.inRoutine && sessionComplete ? [...state.activeDeckIds] : [];
  startRoutineOvertimeIfNeeded(rating, { completedDeckIds });
  const routineChange = recordActiveRoutineQuestion(
    question.id,
    state.screenStudySeconds,
    rating,
    {
      deferCompletion: hasPendingRoutineOvertimeReview(),
      completedDeckIds,
    },
  );
  if (streamRow) streamRow.routineCounted = routineChange?.counted === true;
  if (routineChange?.completedItem) clearRoutineOvertime();
  // 区切りの完了画面や一周の終わりへ移る時は、次の問題がないため保存中のボタンを止めておく。
  ratingSave.locksControls = Boolean(routineChange?.completedItem) || sessionComplete;
  startNewStudyScreen();

  if (!routineChange?.completedItem) {
    renderQuestion();
    autoSpeakQuestion();
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
  try {
    await pendingStudySessionSave;
    await pendingStudyTimeSave;
    const saved = await saveCloudStudyAnswer(
      datasetVersionForQuestion(question.id),
      question.id,
      state.progress.questions[question.id],
      captureActiveSession(),
      {
        studyMode: "memorize",
        activity,
        completeRoundId: snapshot.completedRoundId,
        sessionDatasetVersion: state.sessionDatasetVersion,
        routineRun: routineChange?.changed ? state.routineRun : undefined,
      },
    );
    vocabularyStreamSavingRows.delete(streamRow);
    setSavedSessionForMode("memorize", saved.session);
    setRoundProgress(saved.roundProgress);
  } catch (error) {
    vocabularyStreamSavingRows.delete(streamRow);
    ratingSaves.generation += 1;
    speechController.stop();
    restoreRatingUndoSnapshot(state.progress, snapshot, state.reviewSettings);
    restoreActiveSession(snapshot.studySession, { updateControls: false });
    if (Object.hasOwn(snapshot, "routineRun")) {
      restoreRoutineRun(snapshot.routineRun);
    }
    state.history = historyBefore;
    state.unlockMessage = error.message;
    state.saving = false;
    ensureCurrentStudyScreen();
    renderQuestion();
    return;
  }
  state.saving = false;
  pushHistory(snapshot);
  if (showQuestionLimitCompletion()) return;
  if (routineChange?.completedItem) {
    setVocabularyStreamScreen(false);
    showRoutineStepCompletion(routineChange);
    return;
  }
  startStudyClock();
  renderActionControls();
}

async function resetAllProgress() {
  if (!state.cloudReady || state.saving) {
    return;
  }
  state.saving = true;
  elements.resetProgress.disabled = true;
  try {
    const datasetVersions = new Set([
      state.sessionDatasetVersion,
      ...state.activeDeckIds.map(
        (deckId) => state.loadedDecks.get(deckId)?.subject.version,
      ),
    ]);
    await Promise.all(
      [...datasetVersions].filter(Boolean).map(resetCloudProgress),
    );
  } catch (error) {
    elements.selectionSummary.textContent = error.message;
    state.saving = false;
    elements.resetProgress.disabled = false;
    return;
  }
  state.progress = createEmptyProgress();
  state.savedSessions = createEmptySavedSessions();
  state.sessionRoundId = "";
  setRoundProgress();
  state.activeSession = false;
  state.sessionTasks = [];
  state.unseenQuestionIds = new Set();
  state.retryQuestionIds = new Set();
  state.sessionStartedAt = null;
  clearRoutineOvertime();
  state.activeDeckIds.forEach((deckId) => {
    const deck = state.loadedDecks.get(deckId);
    if (deck && !isOriginalSession()) clearLegacyProgress(deck);
  });
  state.answeredThisSession = 0;
  state.ratingCounts = createEmptyRatingCounts();
  state.studySeconds = 0;
  state.screenStudySeconds = 0;
  state.studyTimeEventId = "";
  state.studyTimeSavedSeconds = 0;
  state.unlockMessage = "";
  state.queue = [];
  state.currentTask = null;
  state.answerVisible = false;
  state.history = [];
  state.answerRevealedAt = 0;
  state.saving = false;
  elements.resetProgress.disabled = false;
  updateSetupPreview();
  elements.cloudStatus.textContent = isOriginalSession() ? "このブラウザーの学習記録を初期化しました。" : "学習記録をCloudflare上で初期化しました。";
}

function validateQuestionLimit() {
  return (state.inRoutine && studyRoutineUsesDeckTarget(activeRoutineItem())) || elements.questionLimit.reportValidity();
}

function refreshQuestionBatchQueue() {
  const pending = pendingQuestionBatchIds(state.questionBatch);
  const tasks = new Map(state.sessionTasks.map(task => [task.questionId, task]));
  const ids = [...new Set([...state.queue.map(task => task.questionId), ...pending])];
  state.queue = ids.filter(id => pending.has(id) && id !== state.currentTask?.questionId && tasks.has(id))
    .map(id => cloneTask(tasks.get(id)));
  if (state.sequentialEnabled) {
    // 前のパートに不正解が残る間は、その再出題を次のパートより先に行う。
    // 同じパートでは、不正解の再出題を未出題の問題の後ろへ回し、すぐ次に繰り返さない。
    const deckOrder = new Map(state.sequentialDeckOrder.map((id, index) => [id, index]));
    const retrying = task => state.retryQuestionIds.has(task.questionId);
    state.queue.sort((left, right) => {
      const reviewed = task => Boolean(state.progress.questions[task.questionId]?.lastAnsweredAt) && !retrying(task);
      if (reviewed(left) !== reviewed(right)) return reviewed(left) ? -1 : 1;
      const deckGap = (deckOrder.get(deckForQuestion(left.questionId)?.entry.id) ?? Infinity) -
        (deckOrder.get(deckForQuestion(right.questionId)?.entry.id) ?? Infinity);
      return deckGap || Number(retrying(left)) - Number(retrying(right));
    });
    if (isListeningMode()) {
      const allowed = new Set(sequentialPlanForTerms(state.terms, state.selectedStage).queue.map(task => task.questionId));
      state.queue = state.queue.filter(task => allowed.has(task.questionId) || state.retryQuestionIds.has(task.questionId));
    }
    // 固定した問題の中に別の問題がある限り、評価した問題をすぐ次に出さない。
    state.queue = avoidImmediateRepeat(state.queue, ratedQuestionId);
  }
}

function updateQuestionBatch(questionId, rating = "") {
  state.questionBatch = rateQuestionBatch(state.questionBatch, questionId, rating);
}

function initializeQuestionLimit() {
  state.questionLimit = !state.inRoutine && elements.questionLimit.value !== ""
    ? Number(elements.questionLimit.value) : null;
  const item = activeRoutineItem();
  const target = item && !studyRoutineUsesDeckTarget(item) ? item.questionTarget : state.questionLimit;
  if (target === null || target === undefined) { state.questionBatch = null; return; }
  const routineItemId = item ? `${state.routineRun.id}:${item.id}` : "";
  const previous = state.questionBatch?.routineItemId === routineItemId && !questionBatchComplete(state.questionBatch)
    ? state.questionBatch : null;
  if (previous?.target === target) {
    refreshQuestionBatchQueue();
    return;
  }
  const remaining = item ? routineRemainingCount(item) : target;
  const count = remaining + (item ? previous?.completedQuestionIds.length ?? 0 : 0);
  const countedKeys = new Set(item?.completedQuestionKeys ?? []);
  const extra = state.sessionTasks.filter(task => state.retryQuestionIds.has(task.questionId) ||
    (state.unseenQuestionIds.has(task.questionId) &&
      (!state.progress.questions[task.questionId]?.lastAnsweredAt || isQuestionDue(state.progress, task.questionId))));
  if (state.sequentialEnabled) {
    const order = new Map(state.sequentialDeckOrder.map((id, index) => [id, index]));
    extra.sort((a, b) => (order.get(deckForQuestion(a.questionId)?.entry.id) ?? Infinity) - (order.get(deckForQuestion(b.questionId)?.entry.id) ?? Infinity));
  }
  const candidates = [
    ...(previous ? previous.completedQuestionIds.map(questionId => ({ questionId })) : []),
    ...(previous ? previous.questionIds.map(questionId => ({ questionId })) : []),
    ...(state.currentTask ? [state.currentTask] : []), ...state.queue, ...extra,
  ].filter(task => previous?.completedQuestionIds.includes(task.questionId) ||
    !countedKeys.has(JSON.stringify([datasetVersionForQuestion(task.questionId), task.questionId])));
  state.questionBatch = createQuestionBatch(candidates, count, { target, routineItemId });
  if (previous && state.questionBatch) {
    state.questionBatch.completedQuestionIds = previous.completedQuestionIds.filter(id => state.questionBatch.questionIds.includes(id));
  }
  if (!state.questionBatch?.questionIds.includes(state.currentTask?.questionId) ||
      state.questionBatch.completedQuestionIds.includes(state.currentTask?.questionId)) state.currentTask = null;
  refreshQuestionBatchQueue();
  state.currentTask ??= state.queue.shift() ?? null;
  state.questionLimitStart = state.answeredThisSession;
  state.questionLimitRatings = { ...state.ratingCounts };
  state.questionLimitSeconds = state.studySeconds;
}

function hasReachedQuestionLimit() {
  return !state.inRoutine && questionBatchComplete(state.questionBatch);
}

function showQuestionLimitCompletion() {
  if (!hasReachedQuestionLimit()) return false;
  if (state.saving) return true;
  setVocabularyStreamScreen(false);
  answerVisuals.reset();
  stopListeningSequence();
  stopStudyClock();
  state.listeningPaused = true;
  state.routineCompletionAction = "";
  elements.contextCard.classList.add("is-hidden");
  elements.questionCard.classList.add("is-hidden");
  elements.actionDock.classList.add("is-hidden");
  elements.listeningDock.classList.add("is-hidden");
  elements.completionCard.classList.remove("is-hidden");
  elements.completionReturn.classList.remove("is-hidden");
  elements.completionReturn.textContent = "開始画面に戻る";
  elements.completionHome.classList.add("is-hidden");
  elements.routineResultSummary.classList.add("is-hidden");
  elements.completionEyebrow.textContent = "指定した問題数を完了";
  const completedCount = state.questionBatch.questionIds.length;
  elements.completionTitle.textContent = `${completedCount}問の学習を完了しました`;
  elements.completionMessage.textContent = `学習時間は${formatStudyDuration(state.studySeconds - state.questionLimitSeconds)}です。${state.activeSession ? "残りの問題は、開始画面の「前回の続きから」で再開できます。" : ""}`;
  elements.queueProgress.textContent = `今回の学習 ${completedCount}／${completedCount}問`;
  renderRatingResult(Object.fromEntries(Object.entries(state.ratingCounts).map(
    ([rating, count]) => [rating, Math.max(0, count - (state.questionLimitRatings[rating] ?? 0))],
  )));
  updateRoundProgressDisplay();
  updateOverallProgress();
  return true;
}

async function beginStudy() {
  if (!validateQuestionLimit()) return;
  if (startingStudy || deckSelectionUpdating) {
    return;
  }
  const selectedTerms = selectedStudyTerms();
  if (selectedTerms.length === 0 || !state.cloudReady) {
    updateSetupPreview();
    return;
  }
  const studyMode = selectedStudyMode();
  const savedSession = switchStudySessionMode(
    savedSessionForMode(studyMode),
    studyMode,
  );
  if (
    savedSession &&
    !window.confirm(
      "前回の一周を終了し、現在の条件で、未回答または復習時刻を迎えた問題をはじめから学習しますか？\n問題ごとの正誤記録と復習日時は消えません。",
    )
  ) {
    return;
  }

  startingStudy = true;
  elements.startStudy.disabled = true;
  // ボタンを押した操作の中で評価音の出力を閉じ、再生許可と準備音を済ませて、保存通信の後の読み上げに備える。
  void ratingSoundPlayer.releaseOutput?.();
  speechController.unlock({ reset: true, probe: true });
  try {
    if (state.inRoutine && !await saveRoutineQuestionLimit()) { startingStudy = false; return; }
    await queueSetupPreferenceSave();
  } catch (error) {
    startingStudy = false;
    updateSetupPreview();
    elements.cloudStatus.textContent = `開始設定を共有できませんでした。${error.message}`;
    return;
  }

  state.excludeTimeQuestions = selectedTimeQuestionExclusion();
  state.selectedQuestionTypes = supportsQuestionTypes() ? selectedQuestionTypes() : null;
  setStudyTerms(selectedTerms);
  state.selectedStage = selectedSetupStage();
  state.sequentialEnabled = selectedSequentialStudy();
  state.sequentialDeckOrder = setupDeckOrder().filter(id => state.activeDeckIds.includes(id));
  state.questionAmountMode = state.sequentialEnabled ? "all" : selectedQuestionAmountMode();
  state.studyMode = studyMode;
  state.vocabularyStreamEnabled = selectedVocabularyStream();
  state.vocabularyStreamRows = [];
  state.shuffleEnabled = elements.setupShuffle.checked;
  speechController.stop();
  state.activeSession = false;
  state.retryQuestionIds = new Set();
  state.questionBatch = null;
  buildQueue();
  state.sessionTasks = state.sequentialEnabled
    ? createSequentialStudyTasks(state.terms, state.selectedStage) : state.queue.map(cloneTask);
  state.unseenQuestionIds = new Set(
    state.sessionTasks.filter(task => !state.progress.questions[task.questionId]?.lastAnsweredAt ||
      isQuestionDue(state.progress, task.questionId)).map((task) => task.questionId),
  );
  state.retryQuestionIds = new Set();
  state.sessionRoundId = createEventId();
  state.currentTask = state.queue.shift() ?? null;
  clearRoutineOvertime();
  state.answerVisible = false;
  state.answeredThisSession = 0;
  state.ratingCounts = createEmptyRatingCounts();
  state.studySeconds = 0;
  state.screenStudySeconds = 0;
  state.studyTimeEventId = "";
  state.studyTimeSavedSeconds = 0;
  state.unlockMessage = "";
  state.history = [];
  state.answerRevealedAt = 0;
  state.listeningPaused = false;
  state.pendingListeningActivity = null;
  state.sessionStartedAt = new Date().toISOString();
  state.activeSession = state.sessionTasks.length > 0;
  initializeQuestionLimit();
  startNewStudyScreen();
  clearListeningTimer();
  const startsMemorizeScreenBeforeSave = !isListeningMode();
  if (startsMemorizeScreenBeforeSave) {
    state.saving = true;
    showOnly(elements.studyShell);
    renderQuestion();
    autoSpeakQuestion();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  try {
    if (state.activeSession) {
      const saved = await saveCloudStudySession(
        state.sessionDatasetVersion,
        captureActiveSession(),
      );
      setSavedSessionForMode(studyMode, saved);
    } else {
      await deleteCloudStudySession(state.sessionDatasetVersion);
      setSavedSessionForMode(studyMode, null);
    }
  } catch (error) {
    speechController.stop();
    stopStudyClock({ capture: false });
    state.activeSession = false;
    state.saving = false;
    elements.cloudStatus.textContent = `一周を保存できませんでした。${error.message}`;
    startingStudy = false;
    showOnly(elements.setupPanel);
    updateSetupPreview();
    return;
  }

  const questionCount = countQuestions(state.terms, activeStages());
  const selectedStyle = questionStyleLabel(state.selectedStage);
  elements.completionTitle.textContent = state.selectedStage
    ? `${selectedStyle}：${state.terms.length}${termUnitLabel()}・${questionCount}問を習得しました`
    : `${state.terms.length}${termUnitLabel()}・${questionCount}問を完全習得しました`;
  if (!startsMemorizeScreenBeforeSave) {
    showOnly(elements.studyShell);
    beginListeningQuestion();
  } else {
    state.saving = false;
    renderActionControls();
  }
  if (!startsMemorizeScreenBeforeSave) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  startingStudy = false;
}

async function resumeStudy() {
  if (!validateQuestionLimit()) return;
  const requestedStudyMode = selectedStudyMode();
  const savedStudySession = savedSessionForMode(requestedStudyMode);
  const studyMode = activeRoutineItem()?.overtimePending
    ? savedStudySession?.studyMode ?? requestedStudyMode
    : requestedStudyMode;
  const savedSession = switchStudySessionMode(
    savedStudySession,
    studyMode,
  );
  if (startingStudy || deckSelectionUpdating || !savedSession || !state.cloudReady) return;
  startingStudy = true;
  elements.resumeStudy.disabled = true;
  elements.startStudy.disabled = true;
  // ボタンを押した操作の中で評価音の出力を閉じ、再生許可と準備音を済ませて、保存通信の後の読み上げに備える。
  void ratingSoundPlayer.releaseOutput?.();
  speechController.unlock({ reset: true, probe: true });
  try {
    if (state.inRoutine && !await saveRoutineQuestionLimit()) { startingStudy = false; return; }
    await queueSetupPreferenceSave();
  } catch (error) {
    startingStudy = false;
    updateSetupPreview();
    elements.cloudStatus.textContent = `開始設定を共有できませんでした。${error.message}`;
    return;
  }
  // 開始画面の選択を優先し、古い途中記録の設定でチェックを戻さない。
  const shuffleChanged = savedSession.shuffleEnabled !== elements.setupShuffle.checked;
  savedSession.shuffleEnabled = elements.setupShuffle.checked;
  savedSession.excludeTimeQuestions = selectedTimeQuestionExclusion();
  savedSession.sequentialEnabled = selectedSequentialStudy();
  savedSession.deckOrder = setupDeckOrder().filter(id => state.activeDeckIds.includes(id));
  if (savedSession.sequentialEnabled) {
    // 途中記録の語ではなく、今の選択範囲から出題対象を作り直す。範囲外の問題は復元時に外れる。
    const terms = selectedStudyTerms();
    const previousIds = new Set(savedSession.tasks.map(task => task.questionId));
    savedSession.termIds = terms.map(term => term.id);
    savedSession.tasks = createSequentialStudyTasks(terms, savedSession.selectedStage);
    savedSession.unseenQuestionIds.push(...savedSession.tasks.filter(task => !previousIds.has(task.questionId)).map(task => task.questionId));
    savedSession.questionAmountMode = "all";
  }
  savedSession.selectedQuestionTypes = supportsQuestionTypes() ? selectedQuestionTypes() : null;
  const stream = selectedVocabularyStream();
  if (stream !== Boolean(savedSession.vocabularyStreamEnabled)) savedSession.vocabularyStreamRows = [];
  savedSession.vocabularyStreamEnabled = stream;
  if (stream) {
    savedSession.selectedStage = "beginner";
    savedSession.tasks = savedSession.tasks.filter(task => task.stage === "beginner");
    const ids = new Set(savedSession.tasks.map(task => task.questionId));
    savedSession.queue = savedSession.queue.filter(task => ids.has(task.questionId));
    if (!ids.has(savedSession.currentTask?.questionId)) {
      savedSession.currentTask = null;
      savedSession.answerVisible = false;
    }
  }
  const eligibleIds = new Set(filterConfiguredQuestions(state.allTerms, savedSession.selectedQuestionTypes, savedSession.excludeTimeQuestions)
    .flatMap((term) => Object.values(term.stages).flat().map((question) => question.id)));
  if (!savedSession.tasks.some((task) => eligibleIds.has(task.questionId))) {
    startingStudy = false;
    updateSetupPreview();
    elements.cloudStatus.textContent = "現在の条件では再開できる問題がありません。問題の種類や除外設定を変更するか、はじめから開始してください。";
    return;
  }
  if (!restoreActiveSession(savedSession)) {
    await deleteCloudStudySession(state.sessionDatasetVersion).catch(() => {});
    setSavedSessionForMode(studyMode, null);
    state.activeSession = false;
    elements.cloudStatus.textContent = "前回の一周を復元できなかったため、はじめから開始してください。";
    startingStudy = false;
    updateSetupPreview();
    return;
  }
  if (isListeningMode() && !speechController.supported) {
    elements.cloudStatus.textContent = "この端末では、前回の聞き流しを再開できません。";
    startingStudy = false;
    updateSetupPreview();
    return;
  }
  if (state.sequentialEnabled) {
    // 問題数指定を作り直す時も、今の範囲の順番学習の並びから選ぶ。
    state.queue = sequentialPlanForTerms(state.terms, state.selectedStage).queue
      .filter(task => task.questionId !== state.currentTask?.questionId).map(cloneTask);
  }
  initializeQuestionLimit();
  if (state.sequentialEnabled && !state.questionBatch) {
    state.currentTask = null;
    state.answerVisible = false;
  }
  refreshPendingReviewTasks();
  enqueueDueSessionTasks();
  ensureUnseenTasksQueued();
  enqueuePendingRetryTasksImmediately();
  if (shuffleChanged && !state.sequentialEnabled) {
    if (state.shuffleEnabled) {
      state.queue = shuffleTasks(state.queue);
    } else {
      const sourceOrder = new Map(createQuestionQueue(
        state.terms, state.progress, state.subject.masteryTarget, state.selectedStage,
      ).map((task, index) => [task.questionId, index]));
      state.queue.sort((left, right) =>
        (sourceOrder.get(left.questionId) ?? Infinity) - (sourceOrder.get(right.questionId) ?? Infinity));
    }
  }
  if (!state.currentTask) {
    state.currentTask = state.queue.shift() ?? null;
  }
  if (
    isListeningMode() &&
    !state.currentTask &&
    state.retryQuestionIds.size === 0
  ) {
    await deleteCloudStudySession(
      state.sessionDatasetVersion,
    ).catch(() => {});
    setSavedSessionForMode("listen-answer", null);
    state.activeSession = false;
    elements.cloudStatus.textContent = "前回の聞き流しは一巡を完了しています。はじめから開始してください。";
    startingStudy = false;
    updateSetupPreview();
    return;
  }
  ensureCurrentStudyScreen();
  state.answerVisible = state.answerVisible && Boolean(state.currentTask);
  state.classicalChineseReadingVisible = false;
  state.listeningPaused = false;
  clearListeningTimer();
  const resumesMemorizeScreenBeforeSave = !isListeningMode();
  if (resumesMemorizeScreenBeforeSave) {
    state.saving = true;
    showOnly(elements.studyShell);
    renderQuestion();
    autoSpeakQuestion();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  try {
    const saved = await saveCloudStudySession(
      state.sessionDatasetVersion,
      captureActiveSession(),
    );
    setSavedSessionForMode(studyMode, saved);
  } catch (error) {
    speechController.stop();
    stopStudyClock({ capture: false });
    state.saving = false;
    elements.cloudStatus.textContent = `前回の一周を再開できませんでした。${error.message}`;
    startingStudy = false;
    showOnly(elements.setupPanel);
    updateSetupPreview();
    return;
  }
  if (!resumesMemorizeScreenBeforeSave) {
    showOnly(elements.studyShell);
    beginListeningQuestion();
  } else {
    state.saving = false;
    renderActionControls();
  }
  if (!resumesMemorizeScreenBeforeSave) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  startingStudy = false;
}

async function activateDecks(deckIds, { keepDeckSelection = false } = {}) {
  questionImagesReady ??= loadQuestionImages().then((images) => { state.questionImages = images; });
  await Promise.all([questionImagesReady, state.activeSubjectId === "world-history-so" ? answerVisuals.load() : null]);
  const selected = new Set(deckIds);
  const deckEntries = state.deckEntries.filter((deck) => selected.has(deck.id));
  if (deckEntries.length === 0) {
    throw new Error("学習するデッキを1つ以上選択してください。");
  }
  const loadToken = state.deckLoadToken + 1;
  state.deckLoadToken = loadToken;
  const deckInputs = [...elements.setupPanel.querySelectorAll('input[name="deck-filter"]')];
  if (!keepDeckSelection) {
    deckInputs.forEach((input) => {
      input.disabled = true;
    });
  }

  const loaded = await Promise.all(
    deckEntries.map(async (entry) => {
      if (state.activeSubjectId === "original" && originalDeck) return { entry, ...originalDeck };
      const subject = await fetchJson(entry.indexPath);
      const chunks = await Promise.all(
        subject.chunks.map((chunk) => fetchJson(chunk.path)),
      );
      return { entry, subject, terms: chunks.flatMap((chunk) => chunk.terms) };
    }),
  );
  if (loadToken !== state.deckLoadToken) return;

  const firstSubject = loaded[0].subject;
  if (
    loaded.some(
      (deck) =>
        deck.subject.id !== firstSubject.id ||
        deck.subject.learningType !== firstSubject.learningType ||
        deck.subject.masteryTarget !== firstSubject.masteryTarget,
    )
  ) {
    throw new Error("学習方式の異なるデッキは同時に選択できません。");
  }
  const questionDeckById = new Map();
  const termDeckById = new Map();
  for (const deck of loaded) {
    for (const term of deck.terms) {
      if (termDeckById.has(term.id)) {
        throw new Error(`複数デッキで用語番号が重複しています（${term.id}）。`);
      }
      termDeckById.set(term.id, deck);
      for (const stage of learningStages) {
        for (const question of term.stages[stage] ?? []) {
          if (questionDeckById.has(question.id)) {
            throw new Error(`複数デッキで問題番号が重複しています（${question.id}）。`);
          }
          questionDeckById.set(question.id, deck);
        }
      }
    }
  }
  state.activeDeckIds = deckEntries.map((deck) => deck.id);
  state.activeDeckId = state.activeDeckIds[0];
  state.loadedDecks = new Map(loaded.map((deck) => [deck.entry.id, deck]));
  state.questionDeckById = questionDeckById;
  state.termDeckById = termDeckById;
  state.sessionDatasetVersion = createSessionDatasetVersion(
    state.activeSubjectId,
    state.activeDeckIds,
    new Map(
      loaded.map((deck) => [deck.entry.id, deck.subject.version]),
    ),
  );
  state.subject = {
    ...firstSubject,
    version: state.sessionDatasetVersion,
    termCount: loaded.reduce((total, deck) => total + deck.terms.length, 0),
    questionCount: loaded.reduce(
      (total, deck) => total + countQuestions(deck.terms),
      0,
    ),
  };
  state.allTerms = loaded.flatMap((deck) => deck.terms);
  state.historySpeechReadings =
    state.subject.learningType !== "vocabulary"
      ? createHistorySpeechReadings(state.allTerms)
      : {};
  state.terms = [];
  state.termById = new Map();
  state.questionById = new Map();
  try {
    await loadProgressFromCloud();
  } catch (error) {
    state.progress = createEmptyProgress();
    state.savedSessions = createEmptySavedSessions();
    setRoundProgress();
    state.sharedReviewSettings = { ...defaultReviewSettings };
    syncRoutinePreferences(normalizeSetupPreferences());
    applyReviewSettings();
    state.shuffleEnabled = false;
    state.listeningPauseSeconds = 0;
    state.listeningQuestionIntervalSeconds = 0;
    state.studyRoutineOvertimeSeconds = defaultStudyRoutineOvertimeSeconds;
    state.studyTimeLimitSeconds = defaultStudyTimeLimitSeconds;
    state.speechParts = normalizeSpeechParts();
    state.cloudReady = false;
    state.cloudError = error.message;
  }
  if (loadToken !== state.deckLoadToken) return;

  state.queue = [];
  state.currentTask = null;
  state.sessionTasks = [];
  state.unseenQuestionIds = new Set();
  state.retryQuestionIds = new Set();
  state.sessionRoundId = "";
  state.sessionStartedAt = null;
  clearRoutineOvertime();
  state.activeSession = false;
  state.answerVisible = false;
  state.answeredThisSession = 0;
  state.ratingCounts = createEmptyRatingCounts();
  state.studySeconds = 0;
  state.screenStudySeconds = 0;
  state.studyTimeEventId = "";
  state.studyTimeSavedSeconds = 0;
  state.unlockMessage = "";
  state.history = [];
  state.answerRevealedAt = 0;
  state.studyMode = "memorize";
  state.listeningPaused = false;
  state.pendingListeningActivity = null;
  clearListeningTimer();
  state.saving = false;
  elements.macroRegionFilter.value = "";
  elements.regionDetailFilter.value = "";
  elements.categoryFilter.value = "";
  state.sequentialEnabled = false;
  state.sequentialDeckOrder = [];
  if (!keepDeckSelection) {
    deckInputs.forEach((input) => {
      input.checked = state.activeDeckIds.includes(input.value);
      input.disabled = false;
    });
  }
  const deckNames = deckEntries.map(deckDisplayLabel);
  const shortDeckNames = deckNames.map((name) => name.split("｜")[0]);
  elements.subjectName.textContent = `${state.subject.title}｜${
    activeSubjectUsesChapterDecks() ? soStudyLabel(deckEntries, state.subjectEntries.find(subject => subject.id === state.activeSubjectId)?.chapterGroups) :
      deckEntries.length === 1 ? shortDeckNames[0] : `${deckEntries.length}デッキ`
  }`;
  elements.setupTitle.textContent = `${state.subject.title}の学習範囲を選ぶ`;
  configureSetup();
  if (!routeChanging && visiblePanel === elements.setupPanel) syncScreenUrl(elements.setupPanel, true);
  if (!state.cloudReady && state.cloudError) {
    elements.cloudStatus.innerHTML = `${state.cloudError}　<a href="/settings.html">設定ページを開く</a>`;
  }
}

const subjectSorter = createSubjectSorter(
  elements.subjectOptions, document.querySelector("#subject-order-status"),
  async (subjectOrder) => {
    const saveVersion = ++setupPreferenceSaveVersion;
    setupPreferenceSave = setupPreferenceSave.catch(() => {}).then(async () => {
      const saved = await saveCloudSettings({ setupPreferences: {
        ...state.setupPreferences, subjectOrder,
      } });
      if (JSON.stringify(saved.setupPreferences.subjectOrder) !== JSON.stringify(subjectOrder)) {
        throw new Error("保存先の更新を確認してから再度お試しください。");
      }
      // 並び順以外の、保存中に変更された画面設定は上書きしない。
      state.setupPreferences.subjectOrder = saved.setupPreferences.subjectOrder;
      if (saveVersion === setupPreferenceSaveVersion) renderRoutineDashboard();
      return saved;
    });
    await setupPreferenceSave;
  },
);
function renderSubjectOptions() {
  subjectSorter.beforeRender();
  const subjects = orderSubjects([
    { id: "original", title: "オリジナル" }, ...state.subjectEntries,
  ], state.setupPreferences.subjectOrder);
  elements.subjectOptions.replaceChildren(
    ...subjects.map((subject) => {
      const tile = document.createElement("div");
      tile.className = "subject-tile";
      tile.dataset.sortSubject = subject.id;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "subject-choice";
      if (subject.id === "original") button.dataset.originalStudy = "true";
      else button.dataset.subjectId = subject.id;
      const title = document.createElement("strong");
      title.textContent = subject.title;
      button.append(title);
      const handle = document.createElement("button");
      handle.type = "button";
      handle.className = "subject-drag-handle";
      handle.textContent = "⠿";
      handle.setAttribute("aria-label", subject.title + "の並び順を変更");
      handle.setAttribute("aria-describedby", "subject-order-help");
      handle.title = "ドラッグして移動（矢印キーでも変更できます）";
      tile.append(button, handle);
      return tile;
    }),
    (() => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "subject-choice random-video-choice";
      button.dataset.randomVideoAction = "play";
      button.disabled = initialSettingsLoading || !state.cloudConnected;
      const title = document.createElement("strong");
      title.textContent = "動画をランダム再生";
      button.append(title);
      return button;
    })(),
  );
  subjectSorter.setEnabled(!initialSettingsLoading && state.cloudConnected && state.subjectEntries.length > 0);
  document.querySelector("#subject-order-help").textContent = initialSettingsLoading
    ? "並び順を読み込んでいます…"
    : state.cloudConnected ? "ドラッグで並べ替え。スマートフォンでは右のつまみを動かしてください。つまみの矢印キー操作にも対応しています。"
      : "並び順を保存するには、設定でCloudflareへの接続を確認してください。";
}
function showSubjectSelection() {
  discardOriginalSession();
  stopListeningSequence();
  state.inRoutine = false;
  state.standaloneVideoMode = false;
  state.routineCompletionAction = "";
  state.routineTransition = null;
  state.activeSession = false;
  state.currentTask = null;
  state.queue = [];
  state.answerVisible = false;
  elements.subjectName.textContent = "科目を選択";
  renderRoutineDashboard();
  renderSubjectOptions();
  showOnly(elements.subjectPanel);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function activateSubject(subjectId, requestedDecks = []) {
  const subjectEntry = state.subjectEntries.find(
    (subject) => subject.id === subjectId,
  );
  if (!subjectEntry) {
    throw new Error("選択した科目が見つかりません。");
  }
  state.activeSubjectId = subjectEntry.id;
  state.deckEntries =
    Array.isArray(subjectEntry.decks) && subjectEntry.decks.length > 0
      ? subjectEntry.decks
      : [{ ...subjectEntry, id: "deck-1" }];
  const defaultDeckId = subjectEntry.defaultDeckId ?? state.deckEntries[0].id;
  const savedSubject = state.setupPreferences.subjects[subjectEntry.id];
  const requestedDeckIds = savedSubject?.selectedDeckIds?.length
    ? savedSubject.selectedDeckIds
    : [savedSubject?.lastDeckId];
  const selectedDeckIds = normalizeDeckSelection(
    state.deckEntries.map((deck) => deck.id),
    requestedDecks.length ? requestedDecks : requestedDeckIds,
    defaultDeckId,
    subjectEntry.deckSelectionAliases,
  );
  setDeckOptions(state.deckEntries, selectedDeckIds);
  await activateDecks(selectedDeckIds);
}

function routeForPanel(panel) {
  if (panel === elements.subjectPanel) return { view: "home" };
  if (panel === originalPanel) return { subject: "original", view: "input" };
  if ([elements.setupPanel, elements.studyShell, elements.mindsetPlayerPanel, elements.mindsetCompletionPanel].includes(panel) && state.activeSubjectId) {
    return {
      subject: state.activeSubjectId,
      view: panel === elements.setupPanel ? "setup" : "study",
      decks: state.activeDeckIds,
      mode: state.studyMode,
      routine: state.inRoutine,
    };
  }
  return null;
}

function syncScreenUrl(panel, replace = false) {
  const route = routeForPanel(panel);
  if (!route) return;
  const url = appRouteUrl(route);
  if (url !== window.location.pathname + window.location.search) {
    window.history[replace ? "replaceState" : "pushState"]({ anki: true }, "", url);
  }
  document.title = route.view === "home" ? "Anki | 科目選択"
    : `Anki | ${route.subject === "original" ? "オリジナル" : state.subject?.title ?? "科目別学習"} | ${route.view === "study" ? "学習" : route.view === "input" ? "問題を登録" : "学習を始める"}`;
}

function restoreStudyRoute(route) {
  const session = switchStudySessionMode(savedSessionForMode(route.mode), route.mode);
  if (!state.cloudReady || !session || !restoreActiveSession(session)) return false;
  enqueueDueSessionTasks();
  ensureUnseenTasksQueued();
  enqueuePendingRetryTasksImmediately();
  state.currentTask ??= state.queue.shift() ?? null;
  if (!state.currentTask && !questionBatchComplete(state.questionBatch)) {
    state.activeSession = false;
    return false;
  }
  if (!state.sequentialEnabled && !state.questionBatch) {
    elements.questionLimit.value = "";
    initializeQuestionLimit();
  }
  ensureCurrentStudyScreen();
  state.listeningPaused = true;
  clearListeningTimer();
  showOnly(elements.studyShell);
  renderQuestion();
  // URLからの復元だけで音声再生や次の問題への進行を始めない。
  return true;
}

async function saveBeforeRouteChange() {
  stopListeningSequence();
  stopStudyClock();
  stopMindsetPlayback();
  if (state.activeSession) {
    await queueCurrentStudyTimeSave();
    await queueActiveSessionSave();
  }
  await Promise.allSettled([setupPreferenceSave, studySessionSave, studyTimeSave]);
}

function navigateToRoute(route, { replace = false, fromHistory = false } = {}) {
  const request = ++routeRequest;
  routeChanging = true;
  stopListeningSequence();
  stopStudyClock();
  stopMindsetPlayback();
  if (!fromHistory) {
    const url = appRouteUrl(route);
    if (url !== window.location.pathname + window.location.search) {
      window.history[replace ? "replaceState" : "pushState"]({ anki: true }, "", url);
    }
  }
  routeQueue = routeQueue.catch(() => {}).then(async () => {
    await studyFieldEditor.closeForNavigation();
    // 回答の保存・開始処理の途中で別科目の状態に入れ替えない。
    while (
      startingStudy ||
      state.saving ||
      deckSelectionUpdating ||
      listeningSaves.pending.length > 0
    ) {
      await new Promise((resolve) => window.setTimeout(resolve, 25));
    }
    if (request !== routeRequest) return;
    try {
      try {
        await saveBeforeRouteChange();
      } catch (error) {
        state.unlockMessage = `移動前の学習記録を保存できませんでした。${error.message}`;
        elements.cloudStatus.textContent = state.unlockMessage;
        if (visiblePanel === elements.studyShell) renderQuestion();
        return;
      }
      if (request !== routeRequest) return;
      if (!route.subject) {
        showSubjectSelection();
        return;
      }
      showOnly(elements.loadingPanel);
      await initialSettingsReady;
      if (request !== routeRequest) return;
      state.inRoutine = false;
      state.activeSession = false;
      discardOriginalSession();
      if (route.subject === "original") {
        showOnly(originalPanel);
        originalStudy.open();
        if (route.view !== "input") await originalStudy.start();
      } else {
        await catalogReady;
        if (request !== routeRequest) return;
        if (!state.subjectEntries.some((subject) => subject.id === route.subject)) {
          showSubjectSelection();
          document.querySelector("#subject-loading-status").textContent = "指定された科目が見つかりません。科目を選び直してください。";
          return;
        }
        await activateSubject(route.subject, route.decks);
        if (request !== routeRequest) return;
        state.inRoutine = route.routine && currentStudyRoutineItem(state.routineRun)?.subjectId === route.subject;
        const routineItem = activeRoutineItem();
        if (routineItem && !studyRoutineUsesDeckTarget(routineItem)) {
          elements.questionLimit.value = String(routineItem.questionTarget);
        }
        if (isMindsetMode()) {
          showMindsetPlayer();
          return;
        }
        showOnly(elements.setupPanel);
        renderRoutineSetupContext();
        updateSetupPreview();
      }
      if (request !== routeRequest) return;
      if (route.view === "study" && visiblePanel === elements.setupPanel && !restoreStudyRoute(route)) {
        elements.cloudStatus.textContent = state.cloudError || "再開できる学習記録がありません。開始条件を確認して学習を始めてください。";
      }
    } catch (error) {
      if (request === routeRequest) {
        elements.errorMessage.textContent = error.message;
        showOnly(elements.errorPanel);
      }
    } finally {
      if (request === routeRequest) {
        routeChanging = false;
        syncScreenUrl(visiblePanel, true);
        if (route.view !== "study" && state.cloudReady && [elements.setupPanel, elements.mindsetPlayerPanel].includes(visiblePanel)) {
          queueVisibleSetupPreferenceSave();
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  });
  return routeQueue;
}

window.addEventListener("popstate", () => {
  void navigateToRoute(readAppRoute(window.location.search), { fromHistory: true });
});

async function loadInitialSettings() {
  try {
    if (getStoredAccessKey()) {
      const cloudState = await loadCloudState();
      state.shuffleEnabled = cloudState.settings.shuffleEnabled;
      state.listeningPauseSeconds = normalizeListeningPauseSeconds(cloudState.settings.listeningPauseSeconds);
      state.listeningQuestionIntervalSeconds = normalizeListeningQuestionIntervalSeconds(cloudState.settings.listeningQuestionIntervalSeconds);
      state.studyRoutineOvertimeSeconds = normalizeStudyRoutineOvertimeSeconds(cloudState.settings.studyRoutineOvertimeSeconds);
      state.studyTimeLimitSeconds = normalizeStudyTimeLimitSeconds(cloudState.settings.studyTimeLimitSeconds);
      state.speechParts = normalizeSpeechParts(cloudState.settings.speechParts);
      syncRoutinePreferences(cloudState.settings.setupPreferences, cloudState.studyDate);
      state.cloudConnected = true;
      saveSpeechSettings(cloudState.settings);
    } else {
      state.cloudConnected = false;
    }
  } catch {
    state.cloudConnected = false;
  } finally {
    initialSettingsLoading = false;
    document.querySelector("#routine-loading-status").textContent = "";
    renderRoutineDashboard();
    renderSubjectOptions();
  }
}

async function start() {
  const initialRoute = readAppRoute(window.location.search);
  initialSettingsLoading = true;
  // HTMLの時点から科目選択画面を表示し、取得できた部分から更新する。
  routeChanging = true;
  showSubjectSelection();
  routeChanging = false;
  document.querySelector("#subject-loading-status").textContent = "科目一覧を読み込んでいます…";
  document.querySelector("#routine-loading-status").textContent = "学習メニューを読み込んでいます…";
  document.querySelector("#retry-subjects").classList.add("is-hidden");
  catalogReady = fetchJson("index.json").then((catalog) => {
    if (catalog.schemaVersion !== 3 || !Array.isArray(catalog.subjects) || !catalog.subjects.length) {
      throw new Error("科目一覧の形式が正しくありません。");
    }
    state.catalog = catalog;
    state.subjectEntries = catalog.subjects;
    renderSubjectOptions();
    renderRoutineDashboard();
    document.querySelector("#subject-loading-status").textContent = "";
  });
  void catalogReady.catch((error) => {
    document.querySelector("#subject-loading-status").textContent = error.message;
    document.querySelector("#retry-subjects").classList.remove("is-hidden");
  });
  initialSettingsReady = loadInitialSettings();
  if (initialRoute.subject) {
    await navigateToRoute(initialRoute, { replace: true, fromHistory: true });
  } else {
    syncScreenUrl(elements.subjectPanel, true);
  }
}

async function openQuestionEditor(event) {
  event.preventDefault();
  if (deckSelectionUpdating || state.mindsetSaving || !state.activeSubjectId || isOriginalSession()) return;
  stopListeningSequence();
  if (isMindsetMode()) {
    stopMindsetPlayback();
    stopMindsetStudyClock();
  }
  const params = new URLSearchParams({ subject: state.activeSubjectId });
  for (const deckId of state.activeDeckIds) params.append("deck", deckId);
  if (state.inRoutine) params.set("routine", "1");
  try { await (isMindsetMode() ? setupPreferenceSave : queueSetupPreferenceSave()); } catch { /* 編集画面側で接続状況を案内する。 */ }
  window.location.assign(`/question-editor.html?${params}`);
}
document.getElementById("edit-questions").addEventListener("click", openQuestionEditor);
elements.mindsetEdit.addEventListener("click", openQuestionEditor);

elements.subjectOptions.addEventListener("click", (event) => {
  if (event.target.closest("button[data-original-study]")) {
    void navigateToRoute({ subject: "original", view: "input" });
    return;
  }
  const randomVideoButton = event.target.closest(
    "button[data-random-video-action='play']",
  );
  if (randomVideoButton) {
    randomVideoButton.disabled = true;
    void showStandaloneRandomVideo().catch((error) => {
      state.standaloneVideoMode = false;
      elements.errorMessage.textContent = error.message;
      showOnly(elements.errorPanel);
    });
    return;
  }
  const button = event.target.closest("button[data-subject-id]");
  if (!button) return;
  void navigateToRoute({ subject: button.dataset.subjectId, view: "setup" });
});
document.addEventListener(
  "click",
  () => {
    speechController.unlock();
  },
  { capture: true },
);
elements.startRoutine.addEventListener("click", () => {
  void startRoutineFromBeginning();
});
elements.continueRoutine.addEventListener("click", () => {
  void continueRoutine();
});
elements.skipRoutineItem.addEventListener("click", () => {
  void skipCurrentRoutineItem({
    showError(message) {
      elements.routineMultiplierStatus.textContent = message;
      elements.routineMultiplierStatus.classList.add("is-error");
    },
  });
});
elements.routineSetupSkip.addEventListener("click", () => {
  void skipCurrentRoutineItem({
    launchNext: true,
    showError(message) {
      elements.cloudStatus.textContent = message;
    },
  });
});
elements.mindsetSkip.addEventListener("click", () => {
  void skipCurrentRoutineItem({
    launchNext: true,
    showError(message) {
      state.mindsetErrorMessage = message;
      renderMindsetPlayer();
    },
  });
});
elements.routineMultiplier.addEventListener("input", () => {
  renderRoutineMultiplierControl(elements.routineMultiplier.value);
});
elements.routineMultiplier.addEventListener("change", () => {
  void saveRoutineMultiplier();
});
elements.routineSkipVideos.addEventListener("change", () => {
  void saveRoutineVideoSkip();
});
elements.routineVideoComplete.addEventListener("click", () => {
  if (state.standaloneVideoMode) {
    elements.routineVideoComplete.disabled = true;
    void showStandaloneRandomVideo().catch((error) => {
      state.standaloneVideoMode = false;
      elements.errorMessage.textContent = error.message;
      showOnly(elements.errorPanel);
    });
  } else {
    void completeCurrentRoutineVideo();
  }
});
elements.routineVideoHome.addEventListener("click", () => {
  showSubjectSelection();
});
elements.mindsetPrevious.addEventListener("click", () => {
  moveMindset(-1, { autoplay: true });
});
elements.mindsetToggle.addEventListener("click", toggleMindsetPlayback);
elements.mindsetResume.addEventListener("click", () => {
  chooseMindsetStart();
});
elements.mindsetStartOver.addEventListener("click", () => {
  chooseMindsetStart({ fromBeginning: true });
});
elements.mindsetNext.addEventListener("click", () => {
  moveMindset(1, { autoplay: true });
});
elements.mindsetHome.addEventListener("click", () => {
  void returnToSubjectSelection();
});
elements.mindsetRestart.addEventListener("click", () => {
  showMindsetPlayer({ fromBeginning: true });
});
elements.mindsetCompletionHome.addEventListener("click", () => {
  void returnToSubjectSelection();
});
elements.mindsetSpeechRate.addEventListener(
  "input",
  updateMindsetSpeechRateOutput,
);
elements.mindsetSpeechRate.addEventListener("change", () => {
  void saveMindsetPlaybackSettings({ restartSpeech: true });
});
elements.mindsetIntervalSeconds.addEventListener("change", () => {
  void saveMindsetPlaybackSettings();
});

async function updateDeckSelection(deckIds) {
  pendingDeckSelection = deckIds;
  if (deckSelectionUpdating) return;

  deckSelectionUpdating = true;
  elements.startStudy.disabled = true;
  elements.resumeStudy.disabled = true;
  elements.setupPanel.setAttribute("aria-busy", "true");
  // デッキは続けて選べるようにし、読み込み中に他の設定や科目が変わるのを防ぐ。
  const protectedControls = new Map(
    [
      ...elements.setupPanel.querySelectorAll("input, select, button"),
      ...document.querySelectorAll(".site-header a"),
    ]
      .filter((control) => !elements.deckFilter.contains(control) && !elements.chapterFilter.contains(control))
      .map((control) => [control, control.inert]),
  );
  protectedControls.forEach((_, control) => {
    control.inert = true;
  });
  let failure = null;
  try {
    await setupPreferenceSave.catch(() => {});
    while (pendingDeckSelection) {
      const next = pendingDeckSelection;
      pendingDeckSelection = null;
      if (next.length === 0) {
        elements.cloudStatus.textContent = "パートは1つ以上選択してください。";
        continue;
      }
      elements.cloudStatus.textContent = "選択したデッキを反映しています。";
      try {
        // 同時に複数の読み込みを反映せず、途中で変更された選択は次にまとめて処理する。
        await activateDecks(next, { keepDeckSelection: true });
        if (state.cloudError) throw new Error(state.cloudError);
        failure = null;
      } catch (error) {
        failure = error;
        state.cloudReady = false;
      }
    }
    if (!failure && state.cloudReady && selectedDeckIds().length) queueVisibleSetupPreferenceSave();
  } finally {
    deckSelectionUpdating = false;
    protectedControls.forEach((inert, control) => {
      control.inert = inert;
    });
    elements.setupPanel.removeAttribute("aria-busy");
    updateSetupPreview();
    if (failure) {
      elements.cloudStatus.textContent = `デッキを反映できませんでした。選び直して再試行してください。${failure.message}`;
    }
  }
}

function handleDeckOrChapterSelection(event) {
  if (event.target.name === "chapter-deck-filter") {
    const picker = [...elements.chapterFilter.querySelectorAll(".chapter-picker")].find(item => item.dataset.chapterId === event.target.value);
    const inputs = [...picker.querySelectorAll('input[name="deck-filter"]')];
    const previous = inputs.map(input => input.checked);
    inputs.forEach(input => { input.checked = event.target.checked; });
    if (!selectedDeckIds().length) {
      inputs.forEach((input,index) => { input.checked = previous[index]; });
      elements.cloudStatus.textContent = "デッキは1つ以上選択してください。";
      updateChapterSelectionSummary();
      return;
    }
    updateChapterSelectionSummary();
    void updateDeckSelection(selectedDeckIds());
    return;
  }
  const deckIds = selectedDeckIds();
  if (deckIds.length === 0) {
    event.target.checked = true;
    elements.cloudStatus.textContent = activeSubjectUsesChapterDecks()
      ? "パートは1つ以上選択してください。" : "デッキは1つ以上選択してください。";
    return;
  }
  updateChapterSelectionSummary();
  void updateDeckSelection(deckIds);
}
elements.deckFilter.addEventListener("change", handleDeckOrChapterSelection);
elements.chapterFilter.addEventListener("change", handleDeckOrChapterSelection);

elements.macroRegionFilter.addEventListener("change", () => {
  updateRegionDetailOptions(true);
  updateSetupPreview();
  queueVisibleSetupPreferenceSave();
});
for (const control of [
  elements.regionDetailFilter,
  elements.categoryFilter,
  elements.questionStyleFilter,
  elements.questionAmountFilter,
  elements.excludeTimeQuestions,
  elements.questionTypeOptions,
]) {
  control.addEventListener("change", () => {
    updateSetupPreview();
    queueVisibleSetupPreferenceSave();
  });
}
for (const option of elements.studyModeOptions) {
  option.addEventListener("change", () => {
    updateSetupPreview();
    queueVisibleSetupPreferenceSave();
  });
}
document.querySelector("#vocabulary-stream-enabled").addEventListener("change", () => {
  updateSetupPreview();
  queueVisibleSetupPreferenceSave();
});
elements.setupShuffle.addEventListener("change", () => {
  updateSetupPreview();
  queueVisibleSetupPreferenceSave();
});
elements.sequentialStudy.addEventListener("change", () => {
  updateSetupPreview();
  queueVisibleSetupPreferenceSave();
});
elements.sequentialOrder.addEventListener("click", event => {
  const button = event.target.closest("button[data-sequential-deck]");
  if (!button || deckSelectionUpdating) return;
  const order = setupDeckOrder();
  const selected = order.filter(id => selectedDeckIds().includes(id));
  const index = selected.indexOf(button.dataset.sequentialDeck);
  const other = selected[index + Number(button.dataset.direction)];
  if (!other) return;
  const left = order.indexOf(selected[index]), right = order.indexOf(other);
  [order[left], order[right]] = [order[right], order[left]];
  const subject = state.setupPreferences.subjects[state.activeSubjectId] ?? {};
  state.setupPreferences.subjects[state.activeSubjectId] = { ...subject, deckOrder: order };
  updateSetupPreview();
  queueVisibleSetupPreferenceSave();
  elements.sequentialOrder.querySelector(`button[data-sequential-deck="${button.dataset.sequentialDeck}"][data-direction="${button.dataset.direction}"]`)?.focus();
});
elements.questionLimit.addEventListener("change", () => {
  if (!elements.questionLimit.checkValidity()) return;
  if (!state.inRoutine) queueVisibleSetupPreferenceSave();
});
elements.setupReviewShared.addEventListener("change", () => {
  if (!elements.setupReviewShared.checked) return;
  setupCustomReviewDraft = readSetupReviewFields();
  updateSetupReviewScope();
  saveSetupReviewPreference();
});
elements.setupReviewCustom.addEventListener("change", () => {
  if (!elements.setupReviewCustom.checked) return;
  updateSetupReviewScope();
  saveSetupReviewPreference();
});
for (const [valueInput, unitSelect] of Object.values(setupReviewFields)) {
  for (const control of [valueInput, unitSelect]) {
    control.addEventListener("change", () => {
      if (!elements.setupReviewCustom.checked) return;
      setupCustomReviewDraft = readSetupReviewFields();
      saveSetupReviewPreference();
    });
  }
}
elements.startStudy.addEventListener("click", () => void beginStudy());
elements.resumeStudy.addEventListener("click", () => void resumeStudy());
elements.homeLink.addEventListener("click", (event) => {
  event.preventDefault();
  void returnToSubjectSelection();
});
document.querySelector("#header-home-link").addEventListener("click", (event) => {
  event.preventDefault();
  void returnToSubjectSelection();
});

elements.changeSubject.addEventListener("click", () => {
  void returnToSubjectSelection();
});

elements.studyMenuTrigger.addEventListener("click", openStudyMenu);
elements.studyMenuClose.addEventListener("click", () => closeStudyMenu());
elements.studyMenuBackdrop.addEventListener("click", () => closeStudyMenu());
elements.studyMenuSetup.addEventListener("click", () => {
  closeStudyMenu({ resumeStudy: false });
  void returnToSetup();
});
elements.studyMenuHome.addEventListener("click", () => {
  closeStudyMenu({ resumeStudy: false });
  void returnToSubjectSelection();
});
elements.studyMenuSpeechRate.addEventListener(
  "input",
  updateStudyMenuSpeechRateOutput,
);
elements.studyMenuSpeechRate.addEventListener("change", () => {
  void studyMenuAutoSave.now();
});
elements.studyMenuQuestionIntervalSeconds.addEventListener("input", () => {
  if (elements.studyMenuQuestionIntervalSeconds.checkValidity()) studyMenuAutoSave.later();
});
elements.studyMenuQuestionIntervalSeconds.addEventListener("change", () => {
  if (elements.studyMenuQuestionIntervalSeconds.checkValidity()) void studyMenuAutoSave.now();
});
elements.studyMenuReviewShared.addEventListener("change", () => {
  if (!elements.studyMenuReviewShared.checked) return;
  studyMenuCustomReviewDraft = readStudyMenuReviewFields();
  updateStudyMenuReviewScope();
  void studyMenuAutoSave.now();
});
elements.studyMenuReviewCustom.addEventListener("change", () => {
  if (elements.studyMenuReviewCustom.checked) {
    updateStudyMenuReviewScope();
    void studyMenuAutoSave.now();
  }
});
for (const [valueInput, unitSelect] of Object.values(studyMenuReviewFields)) {
  for (const control of [valueInput, unitSelect]) {
    control.addEventListener("input", () => {
      if (elements.studyMenuReviewCustom.checked && elements.studyMenuSettings.checkValidity()) {
        studyMenuCustomReviewDraft = readStudyMenuReviewFields();
        studyMenuAutoSave.later();
      }
    });
    control.addEventListener("change", () => {
      if (elements.studyMenuReviewCustom.checked) {
        studyMenuCustomReviewDraft = readStudyMenuReviewFields();
        if (elements.studyMenuSettings.checkValidity()) void studyMenuAutoSave.now();
      }
    });
  }
}
elements.studyMenuSettings.addEventListener("submit", (event) => {
  event.preventDefault();
  if (elements.studyMenuSettings.checkValidity()) void studyMenuAutoSave.now();
});
elements.studyStop.addEventListener("click", () => void returnToSetup());
elements.backAction.addEventListener("click", goBackOneStep);
elements.nextAction.addEventListener("click", revealCurrentAnswer);
elements.listeningBackAction.addEventListener("click", () =>
  void goBackListeningOneStep(),
);
elements.listeningToggleAction.addEventListener("click", toggleListening);
elements.listeningNextAction.addEventListener("click", advanceListeningManually);
elements.questionSpeech.addEventListener("click", () =>
  toggleSpeechPart("question"),
);
elements.aiQuestionButton.addEventListener("click", () => aiQuestion.open());
elements.answerSpeech.addEventListener("click", () =>
  toggleSpeechPart("answer"),
);
elements.yearMnemonicSpeech.addEventListener("click", () =>
  toggleSpeechPart("mnemonic"),
);
for (const button of elements.vocabularySpeechButtons) {
  button.addEventListener("click", () =>
    toggleSpeechPart(`vocabulary-${button.dataset.vocabularySpeech}`),
  );
}
elements.overviewSpeech.addEventListener("click", () =>
  toggleSpeechPart("overview"),
);
elements.termImageContent.addEventListener("error", () => {
  elements.termImage.classList.add("is-hidden");
  elements.termOverviewMain.classList.remove("has-image", "image-only");
});
for (const button of elements.ratingActions) {
  button.addEventListener("click", () =>
    void rateCurrentQuestion(button.dataset.rating),
  );
}
elements.completionReturn.addEventListener("click", () => {
  if (state.routineCompletionAction === "next") {
    void launchRoutineCurrentStep().catch((error) => {
      elements.errorMessage.textContent = error.message;
      showOnly(elements.errorPanel);
    });
    return;
  }
  if (state.routineCompletionAction === "done") {
    showSubjectSelection();
    return;
  }
  void returnToSetup();
});
elements.completionHome.addEventListener("click", () => {
  void returnToSubjectSelection();
});

elements.resetProgress.addEventListener("click", () => {
  if (
    window.confirm(
      "選択中のデッキの正誤記録と復習予定を初期化しますか？\n日別の学習記録は残ります。",
    )
  ) {
    void resetAllProgress();
  }
});
elements.retryButton.addEventListener("click", start);
document.querySelector("#retry-subjects").addEventListener("click", start);

elements.studyShell.addEventListener("pointerdown", (event) => {
  if (
    !isListeningMode() ||
    !state.currentTask ||
    !window.matchMedia("(orientation: portrait) and (pointer: coarse)").matches ||
    (state.inlineEditing || event.target.closest("button, a, input, select, textarea, label"))
  ) {
    listeningTouchStart = null;
    return;
  }
  listeningTouchStart = {
    pointerId: event.pointerId,
    x: event.clientX,
    y: event.clientY,
  };
});

elements.studyShell.addEventListener("pointerup", (event) => {
  const start = listeningTouchStart;
  listeningTouchStart = null;
  if (!start || start.pointerId !== event.pointerId) {
    return;
  }
  const horizontalDistance = event.clientX - start.x;
  const absoluteHorizontalDistance = Math.abs(horizontalDistance);
  const verticalDistance = Math.abs(event.clientY - start.y);
  if (
    absoluteHorizontalDistance < 60 ||
    absoluteHorizontalDistance <= verticalDistance * 1.2
  ) {
    return;
  }
  suppressNextListeningClick = true;
  window.setTimeout(() => {
    suppressNextListeningClick = false;
  }, 0);
  if (horizontalDistance > 0) {
    void goBackListeningOneStep();
  } else {
    advanceListeningManually();
  }
});

elements.studyShell.addEventListener("pointercancel", () => {
  listeningTouchStart = null;
});

elements.studyShell.addEventListener("click", (event) => {
  // 3語表示の画面の操作は3語表示側で扱う。完了画面では通常の表示と同じく左半分のタップで一手戻る。
  if (isVocabularyStream() && state.currentTask) return;
  if (hasReachedQuestionLimit()) return;
  if (suppressNextListeningClick) {
    suppressNextListeningClick = false;
    return;
  }
  const usesStudyHalfScreenNavigation = window.matchMedia(
    "(orientation: landscape) and (max-height: 600px)",
  ).matches;
  const usesLandscapeListeningThirds =
    isListeningMode() &&
    Boolean(state.currentTask) &&
    usesStudyHalfScreenNavigation;
  const usesPortraitListeningTap =
    isListeningMode() &&
    Boolean(state.currentTask) &&
    window.matchMedia("(orientation: portrait) and (pointer: coarse)").matches;
  const usesListeningResultHalfScreenBack =
    isListeningMode() &&
    !state.currentTask &&
    window.matchMedia("(pointer: coarse)").matches;
  if (
    (!usesStudyHalfScreenNavigation &&
      !usesLandscapeListeningThirds &&
      !usesPortraitListeningTap &&
      !usesListeningResultHalfScreenBack) ||
    event.target.closest("button, a, input, select, textarea, label")
  ) {
    return;
  }
  if (usesPortraitListeningTap) {
    toggleListening();
    return;
  }
  if (usesLandscapeListeningThirds) {
    const touchZone = Math.min(
      2,
      Math.floor(event.clientX / (window.innerWidth / 3)),
    );
    if (touchZone === 0) {
      void goBackListeningOneStep();
    } else if (touchZone === 1) {
      toggleListening();
    } else {
      advanceListeningManually();
    }
    return;
  }
  if (event.clientX < window.innerWidth / 2) {
    if (isListeningMode()) {
      void goBackListeningOneStep();
    } else {
      goBackOneStep();
    }
  } else if (isListeningMode()) {
    toggleListening();
  } else {
    performRightSideAction(true);
  }
});

window.addEventListener("keydown", (event) => {
  if (answerVisuals.modalOpen || aiQuestion.isOpen) return;
  if (hasReachedQuestionLimit() && !elements.studyShell.classList.contains("is-hidden")) return;
  if (!elements.mindsetPlayerPanel.classList.contains("is-hidden")) {
    if (event.target.closest("button, a, input, textarea, select") || event.repeat) {
      return;
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveMindset(-1, { autoplay: true });
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      moveMindset(1, { autoplay: true });
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      toggleMindsetPlayback();
    }
    return;
  }
  if (state.inlineEditing) return;
  if (state.studyMenuOpen) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeStudyMenu();
    }
    return;
  }
  if (
    event.target.closest("button, a, input, textarea, select") ||
    event.repeat
  ) {
    return;
  }
  if (isListeningMode()) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      void goBackListeningOneStep();
    } else if (
      state.currentTask && event.key === "ArrowRight"
    ) {
      event.preventDefault();
      advanceListeningManually();
    } else if (isVocabularyStream() && /^[1-4]$/.test(event.key)) {
      // 3語表示の聞き流しでは、数字キーで画面の上から2段目の単語を評価する。
      event.preventDefault();
      if (state.currentTask && !event.ctrlKey && !event.metaKey && !event.altKey) {
        vocabularyStreamView.rateVisibleRow(1, ["again", "hard", "good", "easy"][Number(event.key) - 1]);
      }
    } else if (
      state.currentTask &&
      (state.answerVisible || lateListeningRatingTarget()) &&
      /^[1-4]$/.test(event.key)
    ) {
      event.preventDefault();
      void rateCurrentQuestion(
        ["again", "hard", "good", "easy"][Number(event.key) - 1],
      );
    } else if (state.currentTask && (event.key === " " || event.key === "Enter")) {
      event.preventDefault();
      toggleListening();
    }
    return;
  }
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    goBackOneStep();
  } else if (state.currentTask && event.key === "ArrowRight") {
    event.preventDefault();
    performRightSideAction();
  } else if (state.currentTask && (event.key === " " || event.key === "Enter")) {
    event.preventDefault();
    if (state.answerVisible) {
      rateCurrentQuestion("good");
    } else {
      revealCurrentAnswer();
    }
  } else if (state.currentTask && state.answerVisible && /^[1-4]$/.test(event.key)) {
    event.preventDefault();
    rateCurrentQuestion(["again", "hard", "good", "easy"][Number(event.key) - 1]);
  }
});

window.addEventListener("resize", () => {
  if (state.currentTask) fitQuestionHeading();
  if (state.currentTask && state.answerVisible) {
    const question = currentQuestion();
    const term = currentTerm();
    const explanation = getQuestionExplanation(term, question);
    const yearMnemonic = getQuestionYearMnemonic(term, question);
    const targets = [elements.answerText];
    if (explanation) {
      targets.push(elements.termOverviewText);
    }
    if (yearMnemonic) {
      targets.push(elements.yearMnemonicText);
    }
    fitTextInsideCard(
      elements.questionCard,
      targets,
      true,
    );
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopStudyClock({ includeHidden: true });
    saveOriginalBeforeHide();
    stopMindsetStudyClock({ includeHidden: true });
    void queueCurrentStudyTimeSave({ keepalive: true }).catch(() => {});
    if (!isListeningMode()) {
      speechController.stop();
    }
  } else {
    startStudyClock();
    startMindsetStudyClock();
  }
});

window.addEventListener("pagehide", () => {
  stopMindsetPlayback();
  stopStudyClock({ includeHidden: true });
  stopMindsetStudyClock({ includeHidden: true });
  void queueCurrentStudyTimeSave({ keepalive: true }).catch(() => {});
  void ratingSoundPlayer.close();
});

start();

for (const button of document.querySelectorAll("[data-question-types]")) {
  button.addEventListener("click", () => {
    for (const input of elements.questionTypeOptions.querySelectorAll("input")) input.checked = button.dataset.questionTypes === "all";
    updateSetupPreview();
    queueVisibleSetupPreferenceSave();
  });
}
document.addEventListener("click", event => {
  if (!elements.questionTypeField.contains(event.target)) elements.questionTypeField.open = false;
});
elements.questionTypeField.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    elements.questionTypeField.open = false;
    elements.questionTypeSummary.focus();
  }
});
