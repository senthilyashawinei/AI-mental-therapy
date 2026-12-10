import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { generateCbtReframe } from '../lib/therapyService';
import type { ThoughtRecordEntry } from '../types';

interface GuidedExercisesViewProps {
  isSignedIn: boolean;
  onSaveThoughtRecord: (
    entry: Omit<ThoughtRecordEntry, 'id' | 'createdAtMs'>
  ) => Promise<void>;
  onRequestSignIn: () => void;
}

type ExerciseTab = 'breathing' | 'grounding' | 'cbt';
type BreathPatternId = 'box' | '478';

interface BreathPhase {
  label: string;
  guidance: string;
  seconds: number;
  scale: number;
}

const BREATH_PATTERNS: Record<
  BreathPatternId,
  { name: string; summary: string; phases: BreathPhase[] }
> = {
  box: {
    name: 'Box Breathing (4-4-4-4)',
    summary: 'Balances alertness and calm during acute stress.',
    phases: [
      { label: 'Inhale', guidance: 'Breathe in gently through your nose', seconds: 4, scale: 1.18 },
      { label: 'Hold', guidance: 'Keep the breath soft and unforced', seconds: 4, scale: 1.18 },
      { label: 'Exhale', guidance: 'Release slowly through your mouth', seconds: 4, scale: 0.85 },
      { label: 'Rest', guidance: 'Notice the quiet pause before inhaling', seconds: 4, scale: 0.85 },
    ],
  },
  '478': {
    name: 'Evening Calm (4-7-8)',
    summary: 'Lengthens the exhale to quiet racing thoughts.',
    phases: [
      { label: 'Inhale', guidance: 'Draw a steady breath in through your nose', seconds: 4, scale: 1.18 },
      { label: 'Hold', guidance: 'Let your shoulders drop while holding', seconds: 7, scale: 1.18 },
      { label: 'Exhale', guidance: 'Exhale smoothly with a soft sigh', seconds: 8, scale: 0.84 },
    ],
  },
};

const SENSORY_STEPS = [
  { count: 5, sense: 'See', prompt: 'Name five quiet details you can see around you.' },
  { count: 4, sense: 'Touch', prompt: 'Notice four physical textures you can feel right now.' },
  { count: 3, sense: 'Hear', prompt: 'Listen for three distinct sounds, near or distant.' },
  { count: 2, sense: 'Smell', prompt: 'Identify two subtle scents in the air.' },
  { count: 1, sense: 'Taste', prompt: 'Notice one taste or sip of water on your tongue.' },
];

function playSoftChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(432, ctx.currentTime);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.04, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.95);
    osc.onended = () => ctx.close().catch(() => {});
  } catch {
    // Audio playback unavailable
  }
}

export function GuidedExercisesView({
  isSignedIn,
  onSaveThoughtRecord,
  onRequestSignIn,
}: GuidedExercisesViewProps) {
  const [activeTab, setActiveTab] = useState<ExerciseTab>('breathing');
  const [stonesImgFailed, setStonesImgFailed] = useState(false);

  // Breathing state
  const [patternId, setPatternId] = useState<BreathPatternId>('box');
  const [isBreathingActive, setIsBreathingActive] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(BREATH_PATTERNS.box.phases[0].seconds);
  const [cyclesCompleted, setCyclesCompleted] = useState(0);
  const [chimeEnabled, setChimeEnabled] = useState(false);

  const pattern = BREATH_PATTERNS[patternId];
  const currentPhase = pattern.phases[phaseIdx] ?? pattern.phases[0];
  const chimeRef = useRef(chimeEnabled);
  chimeRef.current = chimeEnabled;

  useEffect(() => {
    setIsBreathingActive(false);
    setPhaseIdx(0);
    setSecondsLeft(BREATH_PATTERNS[patternId].phases[0].seconds);
    setCyclesCompleted(0);
  }, [patternId]);

  useEffect(() => {
    if (!isBreathingActive) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;

        setPhaseIdx((curIdx) => {
          const nextIdx = (curIdx + 1) % pattern.phases.length;
          if (nextIdx === 0) {
            setCyclesCompleted((c) => c + 1);
          }
          if (chimeRef.current) {
            playSoftChime();
          }
          setSecondsLeft(pattern.phases[nextIdx].seconds);
          return nextIdx;
        });

        return prev;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isBreathingActive, pattern.phases]);

  // Grounding state
  const [sensoryNotes, setSensoryNotes] = useState<string[]>(['', '', '', '', '']);
  const [groundingDone, setGroundingDone] = useState(false);

  // CBT Thought Record state
  const [situation, setSituation] = useState('');
  const [automaticThought, setAutomaticThought] = useState('');
  const [emotion, setEmotion] = useState('Anxious');
  const [intensity, setIntensity] = useState(7);
  const [evidence, setEvidence] = useState('');
  const [balancedThought, setBalancedThought] = useState('');
  const [aiPerspective, setAiPerspective] = useState<string | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<string | null>(null);
  const [isReframing, setIsReframing] = useState(false);
  const [isSavingRecord, setIsSavingRecord] = useState(false);
  const [cbtMessage, setCbtMessage] = useState<string | null>(null);

  const handleAskHavenReframe = async () => {
    if (!situation.trim() || !automaticThought.trim()) {
      setCbtMessage('Add both the situation and automatic thought to get a perspective.');
      return;
    }
    setIsReframing(true);
    setCbtMessage(null);
    try {
      const result = await generateCbtReframe({
        situation,
        automaticThought,
        emotion,
        intensity,
        evidence,
      });
      setAiPerspective(result.perspective);
      setAiSuggestion(result.suggestedBalancedThought);
    } catch (err) {
      setCbtMessage(err instanceof Error ? err.message : 'Unable to generate perspective.');
    } finally {
      setIsReframing(false);
    }
  };

  const handleSaveThoughtRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!situation.trim() || !automaticThought.trim()) {
      setCbtMessage('Please fill in at least the situation and automatic thought.');
      return;
    }
    setIsSavingRecord(true);
    setCbtMessage(null);
    try {
      await onSaveThoughtRecord({
        situation,
        automaticThought,
        emotion,
        intensity,
        evidence,
        balancedThought: balancedThought || aiSuggestion || '',
        aiPerspective: aiPerspective || undefined,
      });
      setSituation('');
      setAutomaticThought('');
      setEvidence('');
      setBalancedThought('');
      setAiPerspective(null);
      setAiSuggestion(null);
      setCbtMessage('Thought record saved to your Journal History.');
    } catch (err) {
      setCbtMessage(err instanceof Error ? err.message : 'Unable to save record.');
    } finally {
      setIsSavingRecord(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header + Sub-tabs */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#5B6864] mb-1">
              Practical Regulation · Evidence-Based Tools
            </p>
            <h1 className="font-editorial text-2xl sm:text-3xl font-medium text-[#11181C]">
              Guided Grounding &amp; Reframing
            </h1>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 bg-[#EAEFEE] rounded-xl self-start"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'breathing'}
              onClick={() => setActiveTab('breathing')}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'breathing'
                  ? 'bg-white text-[#11181C] shadow-xs'
                  : 'text-[#5B6864] hover:text-[#11181C]'
              }`}
            >
              Breathing Pacer
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'grounding'}
              onClick={() => setActiveTab('grounding')}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'grounding'
                  ? 'bg-white text-[#11181C] shadow-xs'
                  : 'text-[#5B6864] hover:text-[#11181C]'
              }`}
            >
              5-4-3-2-1 Grounding
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cbt'}
              onClick={() => setActiveTab('cbt')}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'cbt'
                  ? 'bg-white text-[#11181C] shadow-xs'
                  : 'text-[#5B6864] hover:text-[#11181C]'
              }`}
            >
              CBT Thought Record
            </button>
          </div>
        </div>

        {/* 1. BREATHING PACER */}
        {activeTab === 'breathing' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 bg-white border border-[#E2E7E5] rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-between min-h-[420px]">
              <div className="w-full flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-[#F6F8F7] border border-[#E2E7E5] rounded-xl">
                  <button
                    type="button"
                    onClick={() => setPatternId('box')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      patternId === 'box'
                        ? 'bg-white text-[#11181C] shadow-xs'
                        : 'text-[#5B6864] hover:text-[#11181C]'
                    }`}
                  >
                    Box 4-4-4-4
                  </button>
                  <button
                    type="button"
                    onClick={() => setPatternId('478')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      patternId === '478'
                        ? 'bg-white text-[#11181C] shadow-xs'
                        : 'text-[#5B6864] hover:text-[#11181C]'
                    }`}
                  >
                    Calm 4-7-8
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setChimeEnabled((c) => !c)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#5B6864] hover:text-[#11181C] border border-[#E2E7E5] rounded-xl transition-colors"
                >
                  {chimeEnabled ? (
                    <Volume2 className="w-3.5 h-3.5 text-[#1E5648]" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  <span>{chimeEnabled ? 'Chime On' : 'Chime Off'}</span>
                </button>
              </div>

              {/* Animated Ring */}
              <div className="my-8 flex flex-col items-center justify-center">
                <div className="relative w-52 h-52 flex items-center justify-center">
                  <div
                    style={{
                      transform: `scale(${isBreathingActive ? currentPhase.scale : 1})`,
                      transition: `transform ${currentPhase.seconds}s cubic-bezier(0.16, 1, 0.3, 1)`,
                    }}
                    className="absolute inset-4 rounded-full bg-[#EEF4F1] border border-[#BDD2C9]"
                  />
                  <div className="relative z-10 text-center">
                    <p className="font-editorial text-2xl font-medium text-[#11181C]">
                      {isBreathingActive ? currentPhase.label : 'Ready'}
                    </p>
                    <p className="font-mono text-3xl font-medium tabular-nums text-[#1E5648] mt-1">
                      {secondsLeft}s
                    </p>
                  </div>
                </div>
                <p className="text-sm text-[#3A4744] text-center max-w-sm mt-4">
                  {isBreathingActive ? currentPhase.guidance : pattern.summary}
                </p>
              </div>

              {/* Controls */}
              <div className="w-full flex flex-wrap items-center justify-between gap-4 border-t border-[#EEF1F0] pt-5">
                <span className="text-xs font-mono tabular-nums text-[#5B6864]">
                  Cycles completed: {cyclesCompleted}
                </span>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsBreathingActive(false);
                      setPhaseIdx(0);
                      setSecondsLeft(pattern.phases[0].seconds);
                    }}
                    aria-label="Reset breathing timer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#3A4744] bg-[#F6F8F7] border border-[#E2E7E5] rounded-xl hover:bg-[#EAEFEE] transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsBreathingActive((active) => !active)}
                    className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium text-white bg-[#1E5648] rounded-xl hover:bg-[#17473B] transition-colors"
                  >
                    {isBreathingActive ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>Begin</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-[#E2E7E5] rounded-2xl overflow-hidden flex flex-col">
              <div className="h-52 relative bg-[#EAEFEE]">
                {!stonesImgFailed ? (
                  <img
                    src="/src/assets/images/haven_grounding_stones_1796892382245.jpg"
                    alt="Smooth river stones resting gently on raked mineral sand"
                    referrerPolicy="no-referrer"
                    onError={() => setStonesImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#EAEFEE] to-[#D4E2DC]" />
                )}
              </div>
              <div className="p-6 space-y-3 flex-1">
                <h2 className="font-editorial text-lg font-medium text-[#11181C]">
                  {pattern.name}
                </h2>
                <p className="text-sm text-[#5B6864] leading-relaxed">
                  Steady, rhythmic exhalations signal safety to the vagus nerve and help interrupt
                  acute anxiety spirals within two to three minutes.
                </p>
                <div className="pt-2 border-t border-[#EEF1F0] space-y-1.5 text-xs text-[#3A4744]">
                  {pattern.phases.map((p, i) => (
                    <div key={`${p.label}-${i}`} className="flex justify-between">
                      <span className="font-medium">{p.label}</span>
                      <span className="font-mono tabular-nums text-[#5B6864]">
                        {p.seconds} seconds
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. 5-4-3-2-1 GROUNDING */}
        {activeTab === 'grounding' && (
          <div className="bg-white border border-[#E2E7E5] rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EEF1F0] pb-4">
              <div>
                <h2 className="font-editorial text-xl font-medium text-[#11181C]">
                  5-4-3-2-1 Sensory Grounding
                </h2>
                <p className="text-sm text-[#5B6864] mt-1">
                  Anchor your attention back into the physical room around you, one sense at a time.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSensoryNotes(['', '', '', '', '']);
                  setGroundingDone(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#5B6864] border border-[#E2E7E5] rounded-xl hover:text-[#11181C] hover:bg-[#F6F8F7] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Exercise</span>
              </button>
            </div>

            <div className="space-y-4">
              {SENSORY_STEPS.map((step, index) => (
                <div
                  key={step.sense}
                  className="p-4 rounded-xl bg-[#F8FAF9] border border-[#E2E7E5] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`sense-${step.sense}`}
                      className="text-sm font-semibold text-[#11181C]"
                    >
                      <span className="font-mono tabular-nums text-[#1E5648] mr-2">
                        {step.count}.
                      </span>
                      {step.sense}
                    </label>
                    {sensoryNotes[index].trim().length > 0 && (
                      <CheckCircle2 className="w-4 h-4 text-[#1E5648]" />
                    )}
                  </div>
                  <p className="text-xs text-[#5B6864]">{step.prompt}</p>
                  <input
                    id={`sense-${step.sense}`}
                    type="text"
                    value={sensoryNotes[index]}
                    onChange={(e) => {
                      const next = [...sensoryNotes];
                      next[index] = e.target.value;
                      setSensoryNotes(next);
                    }}
                    placeholder={`Write what you notice (${step.count} ${step.sense.toLowerCase()})...`}
                    className="w-full rounded-xl bg-white border border-[#DCE2DF] px-3.5 py-2.5 text-sm text-[#11181C] placeholder:text-[#84928D] focus:outline-none focus:border-[#1E5648]"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              {groundingDone ? (
                <p className="text-sm font-medium text-[#1E5648]">
                  Take one slow breath. You are right here in this moment.
                </p>
              ) : (
                <span className="text-xs text-[#5B6864]">
                  Move at an unhurried pace—there is no right or wrong answer.
                </span>
              )}
              <button
                type="button"
                onClick={() => setGroundingDone(true)}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#1E5648] rounded-xl hover:bg-[#17473B] transition-colors"
              >
                Complete Grounding
              </button>
            </div>
          </div>
        )}

        {/* 3. CBT THOUGHT RECORD */}
        {activeTab === 'cbt' && (
          <form
            onSubmit={handleSaveThoughtRecord}
            className="bg-white border border-[#E2E7E5] rounded-2xl p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EEF1F0] pb-4">
              <div>
                <h2 className="font-editorial text-xl font-medium text-[#11181C]">
                  CBT Thought Record
                </h2>
                <p className="text-sm text-[#5B6864] mt-1">
                  Separate facts from anxious interpretations and practice a balanced view.
                </p>
              </div>
              {!isSignedIn && (
                <button
                  type="button"
                  onClick={onRequestSignIn}
                  className="px-3.5 py-2 text-xs font-medium text-[#1E5648] bg-[#EEF4F1] border border-[#D4E2DC] rounded-xl hover:bg-[#E3EDE8] transition-colors"
                >
                  Sign in to save to journal
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label
                  htmlFor="cbt-situation"
                  className="block text-sm font-semibold text-[#11181C] mb-1.5"
                >
                  1. What happened? (Situation)
                </label>
                <textarea
                  id="cbt-situation"
                  rows={3}
                  maxLength={600}
                  value={situation}
                  onChange={(e) => setSituation(e.target.value)}
                  placeholder="e.g., My manager asked for a quick chat tomorrow morning without context."
                  className="w-full rounded-xl bg-[#F6F8F7] border border-[#DCE2DF] px-4 py-3 text-sm text-[#11181C] placeholder:text-[#73827D] focus:outline-none focus:border-[#1E5648]"
                />
              </div>

              <div>
                <label
                  htmlFor="cbt-thought"
                  className="block text-sm font-semibold text-[#11181C] mb-1.5"
                >
                  2. Automatic thought
                </label>
                <textarea
                  id="cbt-thought"
                  rows={3}
                  maxLength={1000}
                  value={automaticThought}
                  onChange={(e) => setAutomaticThought(e.target.value)}
                  placeholder="e.g., I must have made a major mistake and I am about to be reprimanded."
                  className="w-full rounded-xl bg-[#F6F8F7] border border-[#DCE2DF] px-4 py-3 text-sm text-[#11181C] placeholder:text-[#73827D] focus:outline-none focus:border-[#1E5648]"
                />
              </div>

              <div>
                <label
                  htmlFor="cbt-emotion"
                  className="block text-sm font-semibold text-[#11181C] mb-1.5"
                >
                  3. Primary emotion &amp; intensity
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id="cbt-emotion"
                    type="text"
                    maxLength={120}
                    value={emotion}
                    onChange={(e) => setEmotion(e.target.value)}
                    placeholder="e.g., Dread, Anxious, Inadequate"
                    className="flex-1 rounded-xl bg-[#F6F8F7] border border-[#DCE2DF] px-4 py-2.5 text-sm text-[#11181C] focus:outline-none focus:border-[#1E5648]"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={intensity}
                      aria-label="Emotion intensity"
                      onChange={(e) => setIntensity(Number(e.target.value))}
                      className="w-24 accent-[#1E5648]"
                    />
                    <span className="font-mono text-xs tabular-nums text-[#1E5648] w-10 text-right">
                      {intensity}/10
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="cbt-evidence"
                  className="block text-sm font-semibold text-[#11181C] mb-1.5"
                >
                  4. Evidence &amp; missing context
                </label>
                <textarea
                  id="cbt-evidence"
                  rows={2}
                  maxLength={1500}
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                  placeholder="What facts point to other possibilities besides the worst case?"
                  className="w-full rounded-xl bg-[#F6F8F7] border border-[#DCE2DF] px-4 py-2.5 text-sm text-[#11181C] placeholder:text-[#73827D] focus:outline-none focus:border-[#1E5648]"
                />
              </div>
            </div>

            {/* AI Socratic Perspective Helper */}
            <div className="rounded-xl bg-[#F6F8F7] border border-[#E2E7E5] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#11181C]">
                    Need a gentle outside perspective?
                  </p>
                  <p className="text-xs text-[#5B6864] mt-0.5">
                    Haven can help spot thought traps and suggest a balanced reframe.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAskHavenReframe}
                  disabled={isReframing}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#1E5648] bg-white border border-[#D4E2DC] rounded-xl hover:bg-[#EEF4F1] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {isReframing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>Ask Haven to Help Reframe</span>
                </button>
              </div>

              {aiPerspective && (
                <div className="pt-3 border-t border-[#E2E7E5] space-y-3">
                  <p className="text-sm text-[#2D3835] leading-relaxed">{aiPerspective}</p>
                  {aiSuggestion && (
                    <div className="p-3.5 rounded-xl bg-white border border-[#D4E2DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs text-[#11181C] leading-relaxed">
                        <span className="font-semibold text-[#1E5648]">Suggested reframe: </span>
                        {aiSuggestion}
                      </p>
                      <button
                        type="button"
                        onClick={() => setBalancedThought(aiSuggestion)}
                        className="px-3 py-1.5 text-xs font-medium text-[#1E5648] bg-[#EEF4F1] rounded-lg hover:bg-[#E3EDE8] transition-colors whitespace-nowrap shrink-0"
                      >
                        Use suggestion
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="cbt-balanced"
                className="block text-sm font-semibold text-[#11181C] mb-1.5"
              >
                5. Balanced alternative thought
              </label>
              <textarea
                id="cbt-balanced"
                rows={3}
                maxLength={1500}
                value={balancedThought}
                onChange={(e) => setBalancedThought(e.target.value)}
                placeholder="Write a more realistic, grounded way to hold this situation..."
                className="w-full rounded-xl bg-[#F6F8F7] border border-[#DCE2DF] px-4 py-3 text-sm text-[#11181C] placeholder:text-[#73827D] focus:outline-none focus:border-[#1E5648]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <span className="text-xs text-[#1E5648]">{cbtMessage}</span>
              <button
                type="submit"
                disabled={isSavingRecord}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1E5648] rounded-xl hover:bg-[#17473B] disabled:opacity-50 transition-colors"
              >
                {isSavingRecord && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Thought Record</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
