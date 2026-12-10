import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookmarkCheck,
  Leaf,
  Loader2,
  ShieldAlert,
  Square,
} from 'lucide-react';
import { MODALITY_OPTIONS } from '../types';
import type { ChatMessage, Modality, SessionSummary, TherapySessionRecord } from '../types';

interface TherapyChatViewProps {
  modality: Modality;
  onChangeModality: (modality: Modality) => void;
  activeSession: TherapySessionRecord | null;
  messages: ChatMessage[];
  isLoadingMessages: boolean;
  isStreaming: boolean;
  errorMessage: string | null;
  crisisDetected: boolean;
  isSignedIn: boolean;
  onSendMessage: (text: string) => void;
  onStopStreaming: () => void;
  onSaveInsight: () => Promise<void>;
  isSavingInsight: boolean;
  onOpenCrisisModal: () => void;
  onRequestSignIn: () => void;
}

const STARTER_PROMPTS: { label: string; prompt: string }[] = [
  {
    label: 'Unpack an anxious spiral',
    prompt:
      "My mind keeps jumping to worst-case scenarios today and it's hard to focus. Can we slow down and unpack what's driving this?",
  },
  {
    label: 'Navigate a difficult conversation',
    prompt:
      'I keep replaying a tense conversation in my head and second-guessing what I said. Help me look at it with a bit more perspective.',
  },
  {
    label: 'Soften harsh self-criticism',
    prompt:
      'I made a mistake and my inner critic has been relentless about it. I want to practice responding to myself more kindly.',
  },
  {
    label: 'Take a 3-minute mental reset',
    prompt:
      "I feel mentally overloaded right now. Can you guide me through a brief grounding check-in before I tackle what's next?",
  },
];

function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function TherapyChatView({
  modality,
  onChangeModality,
  activeSession,
  messages,
  isLoadingMessages,
  isStreaming,
  errorMessage,
  crisisDetected,
  isSignedIn,
  onSendMessage,
  onStopStreaming,
  onSaveInsight,
  isSavingInsight,
  onOpenCrisisModal,
  onRequestSignIn,
}: TherapyChatViewProps) {
  const [draft, setDraft] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [emblemImgFailed, setEmblemImgFailed] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeModality =
    MODALITY_OPTIONS.find((m) => m.id === modality) ?? MODALITY_OPTIONS[0];

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isStreaming]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isStreaming) return;
    setDraft('');
    onSendMessage(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const sessionSummary: SessionSummary | null = activeSession?.summary
    ? {
        title: activeSession.title,
        summary: activeSession.summary,
        keyThemes: activeSession.keyThemes ?? [],
        reframeTakeaway: activeSession.reframeTakeaway ?? '',
        nextStep: activeSession.nextStep ?? '',
      }
    : null;

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Sub-header toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-[#E2E7E5] bg-white shrink-0">
        <div className="min-w-0">
          <h1 className="font-editorial text-lg sm:text-xl font-medium text-[#11181C] truncate">
            {activeSession?.title || 'New Reflection Session'}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B6864] mt-0.5">
            <span>{activeModality.label}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {messages.length} {messages.length === 1 ? 'message' : 'messages'}
            </span>
            {!isSignedIn && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onRequestSignIn}
                  className="text-[#1E5648] underline underline-offset-2 hover:text-[#17473B]"
                >
                  Sign in to save history
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {messages.length >= 2 && (
            <button
              type="button"
              onClick={onSaveInsight}
              disabled={isSavingInsight || isStreaming}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#1E5648] bg-[#EEF4F1] border border-[#D4E2DC] rounded-xl hover:bg-[#E3EDE8] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {isSavingInsight ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <BookmarkCheck className="w-3.5 h-3.5" />
              )}
              <span>{sessionSummary ? 'Refresh Insight' : 'Save Session Insight'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main conversation scroll area */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
        <div className="max-w-3xl mx-auto">
          {isLoadingMessages ? (
            <div className="space-y-6 py-6" aria-label="Loading conversation">
              <div className="h-16 bg-[#EAEFEE] rounded-2xl animate-pulse w-3/4" />
              <div className="h-24 bg-white border border-[#E2E7E5] rounded-2xl animate-pulse w-5/6 ml-auto" />
              <div className="h-20 bg-[#EAEFEE] rounded-2xl animate-pulse w-2/3" />
            </div>
          ) : messages.length === 0 ? (
            <div className="space-y-8 py-2">
              {/* Calm Sanctuary Hero */}
              <div className="relative overflow-hidden rounded-2xl border border-[#E2E7E5] bg-[#213630] min-h-[240px] sm:min-h-[270px] flex items-end">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/haven_sanctuary_backdrop_1796892381102.jpg"
                    alt="Sunlit Nordic sanctuary room with pale oak table and eucalyptus"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#213B33] via-[#2D4F45] to-[#1A2D27]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0F1B17]/85 via-[#0F1B17]/40 to-transparent" />

                <div className="relative z-10 p-6 sm:p-8 max-w-2xl">
                  <p className="text-xs font-medium text-[#D6E6DF] tracking-wide mb-2">
                    {activeModality.label} · Private Space · Unhurried Pace
                  </p>
                  <h2 className="font-editorial text-2xl sm:text-3xl font-medium text-white leading-tight">
                    A quiet space to untangle what is on your mind.
                  </h2>
                  <p className="text-sm text-[#E4ECE8] leading-relaxed mt-2.5">
                    Share what you are carrying right now. We can explore patterns with CBT, practice
                    mindful acceptance, or simply sit with a difficult feeling together.
                  </p>
                </div>
              </div>

              {/* Modality Switcher Row */}
              <div>
                <p className="text-xs font-medium text-[#5B6864] mb-3">
                  Choose a therapeutic approach for this session
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {MODALITY_OPTIONS.map((option) => {
                    const selected = option.id === modality;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => onChangeModality(option.id)}
                        className={`text-left p-4 rounded-xl border transition-colors ${
                          selected
                            ? 'bg-[#EEF4F1] border-[#1E5648] text-[#11181C]'
                            : 'bg-white border-[#E2E7E5] text-[#11181C] hover:border-[#C7D1CE]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{option.label}</span>
                          {selected && (
                            <span className="text-xs font-medium text-[#1E5648]">Selected</span>
                          )}
                        </div>
                        <p className="text-xs text-[#5B6864] mt-1 leading-relaxed">
                          {option.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Starter Reflections */}
              <div>
                <p className="text-xs font-medium text-[#5B6864] mb-3">
                  Or begin with a gentle prompt
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => onSendMessage(item.prompt)}
                      className="text-left p-4 rounded-xl bg-white border border-[#E2E7E5] hover:border-[#1E5648] transition-colors group"
                    >
                      <p className="text-sm font-medium text-[#11181C] group-hover:text-[#1E5648] transition-colors">
                        {item.label}
                      </p>
                      <p className="text-xs text-[#5B6864] mt-1 line-clamp-2 leading-relaxed">
                        {item.prompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6 pb-4">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="w-8 h-8 rounded-full overflow-hidden border border-[#E2E7E5] bg-[#EEF4F1] shrink-0 mt-0.5 flex items-center justify-center">
                        {!emblemImgFailed ? (
                          <img
                            src="/src/assets/images/haven_guide_emblem_1796892381625.jpg"
                            alt="Haven guide emblem"
                            referrerPolicy="no-referrer"
                            onError={() => setEmblemImgFailed(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Leaf className="w-4 h-4 text-[#1E5648]" />
                        )}
                      </div>
                    )}

                    <div
                      className={`max-w-[68ch] rounded-2xl px-5 py-4 ${
                        isUser
                          ? 'bg-[#EEF4F1] text-[#11181C] border border-[#D4E2DC]'
                          : 'bg-white text-[#11181C] border border-[#E2E7E5]'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs text-[#5B6864] mb-1.5">
                        <span className="font-medium text-[#3A4744]">
                          {isUser ? 'You' : 'Haven'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatTime(msg.createdAtMs)}
                        </span>
                      </div>
                      <div className="text-[15px] leading-[1.65] whitespace-pre-wrap break-words">
                        {msg.content || (
                          <span className="text-[#5B6864] italic">Reflecting carefully...</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {crisisDetected && (
                <div className="rounded-2xl bg-[#FDF2F2] border border-[#F5D0D0] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="w-5 h-5 text-[#B42318] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-[#7A271A]">
                        You do not have to carry this alone right now
                      </p>
                      <p className="text-xs text-[#912018] mt-1 leading-relaxed">
                        Free, confidential human counselors are available 24/7. Call or text 988
                        (US &amp; Canada), or text HOME to 741741.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenCrisisModal}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#B42318] rounded-xl hover:bg-[#912018] transition-colors whitespace-nowrap shrink-0"
                  >
                    View Crisis Resources
                  </button>
                </div>
              )}

              {sessionSummary && (
                <div className="rounded-2xl bg-white border border-[#D4E2DC] p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF1F0] pb-3">
                    <h3 className="font-editorial text-lg font-medium text-[#11181C]">
                      Session Reflection Summary
                    </h3>
                    {sessionSummary.keyThemes.length > 0 && (
                      <p className="text-xs text-[#5B6864]">
                        {sessionSummary.keyThemes.join(' · ')}
                      </p>
                    )}
                  </div>
                  <p className="text-sm text-[#2D3835] leading-relaxed">{sessionSummary.summary}</p>
                  {sessionSummary.reframeTakeaway && (
                    <div className="pt-2">
                      <p className="text-xs font-semibold text-[#1E5648] mb-1">
                        Grounded Perspective
                      </p>
                      <p className="text-sm text-[#2D3835] leading-relaxed">
                        {sessionSummary.reframeTakeaway}
                      </p>
                    </div>
                  )}
                  {sessionSummary.nextStep && (
                    <div className="pt-2">
                      <p className="text-xs font-semibold text-[#1E5648] mb-1">
                        Gentle Next Step
                      </p>
                      <p className="text-sm text-[#2D3835] leading-relaxed">
                        {sessionSummary.nextStep}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {errorMessage && (
                <div className="rounded-xl bg-[#FDF2F2] border border-[#F5D0D0] px-4 py-3 text-xs text-[#912018]">
                  {errorMessage}
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-[#E2E7E5] bg-white px-4 sm:px-8 py-4 shrink-0">
        <form onSubmit={handleSubmit} className="max-w-3xl mx-auto">
          <div className="flex items-end gap-3 bg-[#F6F8F7] border border-[#DCE2DF] focus-within:border-[#1E5648] rounded-2xl p-2.5 transition-colors">
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              maxLength={4000}
              placeholder="Share what is on your mind, at your own pace..."
              aria-label="Message Haven"
              className="flex-1 bg-transparent resize-none px-2.5 py-1.5 text-sm text-[#11181C] placeholder:text-[#73827D] focus:outline-none max-h-40"
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={onStopStreaming}
                aria-label="Stop response"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-[#11181C] bg-white border border-[#DCE2DF] rounded-xl hover:bg-[#EEF1F0] transition-colors shrink-0"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label="Send message"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-[#1E5648] rounded-xl hover:bg-[#17473B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
              >
                <span>Send</span>
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center justify-between gap-4 mt-2 px-1 text-[11px] text-[#6B7A75]">
            <span>
              Haven offers AI-guided reflection and is not a substitute for licensed clinical care.
            </span>
            <button
              type="button"
              onClick={onOpenCrisisModal}
              className="underline hover:text-[#11181C] whitespace-nowrap shrink-0"
            >
              Crisis resources
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
