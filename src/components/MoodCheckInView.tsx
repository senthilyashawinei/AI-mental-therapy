import { useState } from 'react';
import {
  CloudRain,
  Compass,
  Loader2,
  Smile,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import type { MoodLogEntry } from '../types';

interface MoodCheckInViewProps {
  logs: MoodLogEntry[];
  isLoading: boolean;
  isSignedIn: boolean;
  onSaveMood: (score: number, emotions: string[], note: string) => Promise<void>;
  onDeleteMood: (id: string) => Promise<void>;
  onRequestSignIn: () => void;
}

const MOOD_LEVELS = [
  { score: 1, label: 'Very Heavy', description: 'Overwhelmed or drained', icon: CloudRain },
  { score: 2, label: 'Unsettled', description: 'Tense, anxious, or low', icon: Compass },
  { score: 3, label: 'Steady', description: 'Neutral and getting by', icon: Smile },
  { score: 4, label: 'Grounded', description: 'Calm and present', icon: Sparkles },
  { score: 5, label: 'Uplifted', description: 'Clear, rested, or hopeful', icon: Sun },
];

const EMOTION_OPTIONS = [
  'Calm',
  'Anxious',
  'Hopeful',
  'Overwhelmed',
  'Grateful',
  'Restless',
  'Heavy',
  'Clear',
  'Lonely',
  'Content',
  'Exhausted',
  'Curious',
];

function formatDateLabel(ms: number): string {
  return new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatFullTimestamp(ms: number): string {
  return new Date(ms).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function MoodCheckInView({
  logs,
  isLoading,
  isSignedIn,
  onSaveMood,
  onDeleteMood,
  onRequestSignIn,
}: MoodCheckInViewProps) {
  const [score, setScore] = useState<number>(3);
  const [selectedEmotions, setSelectedEmotions] = useState<string[]>(['Calm']);
  const [note, setNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const toggleEmotion = (emotion: string) => {
    setSelectedEmotions((prev) => {
      if (prev.includes(emotion)) {
        return prev.length > 1 ? prev.filter((e) => e !== emotion) : prev;
      }
      if (prev.length >= 5) {
        return [...prev.slice(1), emotion];
      }
      return [...prev, emotion];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    try {
      await onSaveMood(score, selectedEmotions, note);
      setNote('');
      setFeedback('Check-in recorded.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save check-in.');
    } finally {
      setIsSaving(false);
    }
  };

  // Prepare last 10 points chronologically for SVG trend chart
  const chartPoints = [...logs].slice(0, 10).reverse();
  const avgScore =
    logs.length > 0
      ? (logs.reduce((acc, item) => acc + item.score, 0) / logs.length).toFixed(1)
      : '—';

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#5B6864] mb-1">
              Emotional Weather · Daily Tracking
            </p>
            <h1 className="font-editorial text-2xl sm:text-3xl font-medium text-[#11181C]">
              How are you arriving right now?
            </h1>
          </div>
          {!isSignedIn && (
            <button
              type="button"
              onClick={onRequestSignIn}
              className="px-4 py-2 text-xs font-medium text-[#1E5648] bg-[#EEF4F1] border border-[#D4E2DC] rounded-xl hover:bg-[#E3EDE8] transition-colors whitespace-nowrap shrink-0"
            >
              Sign in to sync mood history
            </button>
          )}
        </div>

        {/* Form + Trend Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Check-in Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-white border border-[#E2E7E5] rounded-2xl p-6 space-y-6"
          >
            <div>
              <label className="block text-sm font-semibold text-[#11181C] mb-3">
                1. Overall state (1 to 5)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                {MOOD_LEVELS.map((item) => {
                  const Icon = item.icon;
                  const active = score === item.score;
                  return (
                    <button
                      key={item.score}
                      type="button"
                      onClick={() => setScore(item.score)}
                      className={`p-3 rounded-xl border text-left sm:text-center transition-colors flex sm:flex-col items-center gap-3 sm:gap-1.5 ${
                        active
                          ? 'bg-[#EEF4F1] border-[#1E5648] text-[#11181C]'
                          : 'bg-[#F9FBFA] border-[#E2E7E5] text-[#5B6864] hover:border-[#C7D1CE]'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[#1E5648]' : 'text-[#73827D]'
                        }`}
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#11181C]">{item.label}</p>
                        <p className="text-[11px] font-mono tabular-nums text-[#5B6864]">
                          {item.score}/5
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <label className="text-sm font-semibold text-[#11181C]">
                  2. Words that fit right now
                </label>
                <span className="text-xs text-[#5B6864] tabular-nums">
                  {selectedEmotions.length}/5 selected
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {EMOTION_OPTIONS.map((emotion) => {
                  const active = selectedEmotions.includes(emotion);
                  return (
                    <button
                      key={emotion}
                      type="button"
                      onClick={() => toggleEmotion(emotion)}
                      className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                        active
                          ? 'bg-[#1E5648] border-[#1E5648] text-white'
                          : 'bg-white border-[#E2E7E5] text-[#3A4744] hover:border-[#B9C5C1]'
                      }`}
                    >
                      {emotion}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="mood-note"
                className="block text-sm font-semibold text-[#11181C] mb-2"
              >
                3. Context or reflection note (optional)
              </label>
              <textarea
                id="mood-note"
                rows={3}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="What happened today, or what is sitting underneath this feeling?"
                className="w-full rounded-xl bg-[#F6F8F7] border border-[#DCE2DF] px-4 py-3 text-sm text-[#11181C] placeholder:text-[#73827D] focus:outline-none focus:border-[#1E5648]"
              />
            </div>

            <div className="flex items-center justify-between gap-4 pt-1">
              <span className="text-xs text-[#1E5648]">{feedback}</span>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1E5648] rounded-xl hover:bg-[#17473B] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Check-in</span>
              </button>
            </div>
          </form>

          {/* Mood Trend Card */}
          <div className="lg:col-span-5 bg-white border border-[#E2E7E5] rounded-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-editorial text-lg font-medium text-[#11181C]">
                  Recent Trend
                </h2>
                <p className="text-xs text-[#5B6864] mt-0.5">
                  Last {chartPoints.length} check-ins
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#5B6864]">Average</p>
                <p className="font-mono text-lg font-semibold tabular-nums text-[#1E5648]">
                  {avgScore}
                  <span className="text-xs font-normal text-[#5B6864]"> / 5</span>
                </p>
              </div>
            </div>

            {chartPoints.length < 2 ? (
              <div className="h-44 rounded-xl bg-[#F6F8F7] border border-[#EEF1F0] flex flex-col items-center justify-center p-6 text-center">
                <p className="text-sm font-medium text-[#3A4744]">
                  Your emotional rhythm appears here
                </p>
                <p className="text-xs text-[#5B6864] mt-1">
                  Log at least two check-ins to visualize changes over time.
                </p>
              </div>
            ) : (
              <div className="pt-2">
                <svg
                  viewBox="0 0 320 140"
                  className="w-full h-40 overflow-visible"
                  role="img"
                  aria-label="Mood trend chart"
                >
                  {[1, 2, 3, 4, 5].map((level) => {
                    const y = 120 - ((level - 1) / 4) * 100;
                    return (
                      <g key={level}>
                        <line
                          x1={24}
                          x2={308}
                          y1={y}
                          y2={y}
                          stroke="#E8ECEA"
                          strokeWidth="1"
                        />
                        <text
                          x={8}
                          y={y + 4}
                          fontSize="10"
                          fill="#73827D"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {level}
                        </text>
                      </g>
                    );
                  })}

                  <polyline
                    fill="none"
                    stroke="#1E5648"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={chartPoints
                      .map((pt, idx) => {
                        const x =
                          28 +
                          (idx / Math.max(1, chartPoints.length - 1)) * 272;
                        const y = 120 - ((pt.score - 1) / 4) * 100;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />

                  {chartPoints.map((pt, idx) => {
                    const x =
                      28 + (idx / Math.max(1, chartPoints.length - 1)) * 272;
                    const y = 120 - ((pt.score - 1) / 4) * 100;
                    return (
                      <g key={pt.id}>
                        <circle
                          cx={x}
                          cy={y}
                          r="4"
                          fill="#FFFFFF"
                          stroke="#1E5648"
                          strokeWidth="2.5"
                        />
                      </g>
                    );
                  })}
                </svg>
                <div className="flex justify-between text-[11px] font-mono tabular-nums text-[#73827D] px-4 mt-1">
                  <span>{formatDateLabel(chartPoints[0].createdAtMs)}</span>
                  <span>
                    {formatDateLabel(chartPoints[chartPoints.length - 1].createdAtMs)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* History List */}
        <div className="bg-white border border-[#E2E7E5] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E7E5] flex items-center justify-between gap-4">
            <h2 className="font-editorial text-lg font-medium text-[#11181C]">
              Check-in Log
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#5B6864]">
              {logs.length} entries
            </span>
          </div>

          {isLoading ? (
            <div className="p-6 space-y-3">
              <div className="h-12 bg-[#F6F8F7] rounded-xl animate-pulse" />
              <div className="h-12 bg-[#F6F8F7] rounded-xl animate-pulse" />
            </div>
          ) : logs.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-[#11181C]">No mood check-ins yet</p>
              <p className="text-xs text-[#5B6864] mt-1">
                Use the check-in panel above to log how you are feeling today.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EEF1F0]">
              {logs.map((entry) => {
                const levelMeta =
                  MOOD_LEVELS.find((l) => l.score === entry.score) ?? MOOD_LEVELS[2];
                return (
                  <div
                    key={entry.id}
                    className="px-6 py-4 flex items-start justify-between gap-4 hover:bg-[#FAFBFB] transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B6864]">
                        <span className="font-semibold text-[#11181C]">
                          {levelMeta.label}
                        </span>
                        <span className="font-mono tabular-nums text-[#1E5648]">
                          ({entry.score}/5)
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{entry.emotions.join(', ')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatFullTimestamp(entry.createdAtMs)}
                        </span>
                      </div>
                      {entry.note && (
                        <p className="text-sm text-[#3A4744] leading-relaxed">
                          {entry.note}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteMood(entry.id)}
                      aria-label="Delete mood entry"
                      className="p-2 rounded-lg text-[#73827D] hover:text-[#B42318] hover:bg-[#FDF2F2] transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
