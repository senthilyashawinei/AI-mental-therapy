import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  LogIn,
  LogOut,
  Menu,
  MessageCircle,
  Plus,
  ShieldAlert,
  X,
} from 'lucide-react';
import { CrisisSupportModal } from './components/CrisisSupportModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GuidedExercisesView } from './components/GuidedExercisesView';
import { JournalHistoryView } from './components/JournalHistoryView';
import { MoodCheckInView } from './components/MoodCheckInView';
import { TherapyChatView } from './components/TherapyChatView';
import { auth, googleProvider } from './lib/firebase';
import {
  addSessionMessage,
  createMoodLog,
  createSessionRecord,
  createThoughtRecord,
  deleteMoodLog,
  deleteSessionRecord,
  deleteThoughtRecord,
  ensureUserProfile,
  fetchMoodLogs,
  fetchSessionMessages,
  fetchThoughtRecords,
  fetchUserSessions,
  saveSessionSummaryRecord,
  streamTherapyChat,
  summarizeTherapySession,
  updatePreferredModality,
  updateSessionMeta,
} from './lib/therapyService';
import {
  MODALITY_OPTIONS,
  type ChatMessage,
  type Modality,
  type MoodLogEntry,
  type TherapySessionRecord,
  type ThoughtRecordEntry,
  type WorkspaceTab,
} from './types';

function makeLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildTitleFromPrompt(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= 48) return cleaned;
  return `${cleaned.slice(0, 45).trimEnd()}...`;
}

function HavenWorkspace() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');
  const [modality, setModality] = useState<Modality>('compassionate');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [crisisModalOpen, setCrisisModalOpen] = useState(false);

  // Persisted or guest state
  const [sessions, setSessions] = useState<TherapySessionRecord[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messagesBySession, setMessagesBySession] = useState<Record<string, ChatMessage[]>>({});
  const [moodLogs, setMoodLogs] = useState<MoodLogEntry[]>([]);
  const [thoughtRecords, setThoughtRecords] = useState<ThoughtRecordEntry[]>([]);

  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isSavingInsight, setIsSavingInsight] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [crisisDetectedInChat, setCrisisDetectedInChat] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Load user data when authenticated
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setIsLoadingData(false);
      return;
    }

    let cancelled = false;
    setIsLoadingData(true);

    (async () => {
      try {
        const [savedModality, loadedSessions, loadedMoods, loadedThoughts] = await Promise.all([
          ensureUserProfile(user.uid, user.displayName || 'Haven Member', modality),
          fetchUserSessions(user.uid),
          fetchMoodLogs(user.uid),
          fetchThoughtRecords(user.uid),
        ]);

        if (cancelled) return;
        setModality(savedModality);
        setSessions(loadedSessions);
        setMoodLogs(loadedMoods);
        setThoughtRecords(loadedThoughts);
        setActiveSessionId(null);
      } catch (err) {
        if (!cancelled) {
          setChatError(
            err instanceof Error ? err.message : 'Could not load your saved workspace.'
          );
        }
      } finally {
        if (!cancelled) setIsLoadingData(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Sign-in was cancelled or could not complete.'
      );
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setSessions([]);
      setMessagesBySession({});
      setMoodLogs([]);
      setThoughtRecords([]);
      setActiveSessionId(null);
      setCrisisDetectedInChat(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign out.');
    }
  };

  const handleModalityChange = async (next: Modality) => {
    setModality(next);
    if (user) {
      try {
        await updatePreferredModality(user.uid, next);
      } catch {
        // Non-blocking preference update
      }
    }
  };

  const handleStartNewSession = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setActiveSessionId(null);
    setChatError(null);
    setCrisisDetectedInChat(false);
    setActiveTab('chat');
    setMobileDrawerOpen(false);
  };

  const handleSelectSession = useCallback(
    async (sessionId: string) => {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
      setActiveSessionId(sessionId);
      setActiveTab('chat');
      setChatError(null);
      setCrisisDetectedInChat(false);
      setMobileDrawerOpen(false);

      const sessionObj = sessions.find((s) => s.id === sessionId);
      if (sessionObj) {
        setModality(sessionObj.modality);
      }

      if (user && !messagesBySession[sessionId]) {
        setIsLoadingMessages(true);
        try {
          const loaded = await fetchSessionMessages(user.uid, sessionId);
          setMessagesBySession((prev) => ({ ...prev, [sessionId]: loaded }));
        } catch (err) {
          setChatError(err instanceof Error ? err.message : 'Unable to load session messages.');
        } finally {
          setIsLoadingMessages(false);
        }
      }
    },
    [user, sessions, messagesBySession]
  );

  const handleSendMessage = async (text: string) => {
    setChatError(null);
    const trimmed = text.trim();
    if (!trimmed || isStreaming) return;

    let sessionId = activeSessionId;
    let currentMessages = sessionId ? messagesBySession[sessionId] ?? [] : [];
    const sessionTitle =
      currentMessages.length === 0
        ? buildTitleFromPrompt(trimmed)
        : sessions.find((s) => s.id === sessionId)?.title || 'Reflection Session';

    // Create session if starting fresh
    if (!sessionId) {
      if (user) {
        try {
          sessionId = await createSessionRecord(user.uid, sessionTitle, modality, trimmed);
        } catch (err) {
          setChatError(err instanceof Error ? err.message : 'Unable to start session.');
          return;
        }
      } else {
        sessionId = makeLocalId('guest-session');
      }

      const newSession: TherapySessionRecord = {
        id: sessionId,
        title: sessionTitle,
        modality,
        lastMessagePreview: trimmed.slice(0, 280),
        messageCount: 0,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
      setSessions((prev) => [newSession, ...prev]);
      setActiveSessionId(sessionId);
    }

    const userMsg: ChatMessage = {
      id: makeLocalId('msg-u'),
      role: 'user',
      content: trimmed,
      createdAtMs: Date.now(),
    };
    const assistantMsgId = makeLocalId('msg-a');
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      createdAtMs: Date.now(),
    };

    const historyForApi = [...currentMessages, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessagesBySession((prev) => ({
      ...prev,
      [sessionId!]: [...(prev[sessionId!] ?? []), userMsg, assistantPlaceholder],
    }));

    if (user) {
      addSessionMessage(user.uid, sessionId, 'user', trimmed).catch((err) =>
        console.error('Failed saving user message:', err)
      );
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);

    let fullAssistantText = '';

    try {
      fullAssistantText = await streamTherapyChat({
        modality,
        messages: historyForApi,
        signal: controller.signal,
        onCrisisDetected: () => setCrisisDetectedInChat(true),
        onDelta: (chunk) => {
          setMessagesBySession((prev) => {
            const list = prev[sessionId!] ?? [];
            return {
              ...prev,
              [sessionId!]: list.map((m) =>
                m.id === assistantMsgId ? { ...m, content: m.content + chunk } : m
              ),
            };
          });
        },
      });

      const finalCount = historyForApi.length + 1;
      const preview = (fullAssistantText || trimmed).slice(0, 280);

      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                title: sessionTitle,
                modality,
                lastMessagePreview: preview,
                messageCount: finalCount,
                updatedAtMs: Date.now(),
              }
            : s
        )
      );

      if (user && fullAssistantText.trim()) {
        await Promise.all([
          addSessionMessage(user.uid, sessionId, 'assistant', fullAssistantText),
          updateSessionMeta(user.uid, sessionId, {
            title: sessionTitle,
            modality,
            lastMessagePreview: preview,
            messageCount: finalCount,
          }),
        ]);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        const msg =
          err instanceof Error ? err.message : 'Unable to reach Haven right now.';
        setChatError(msg);
        setMessagesBySession((prev) => {
          const list = prev[sessionId!] ?? [];
          return {
            ...prev,
            [sessionId!]: list.filter((m) => m.id !== assistantMsgId || m.content.length > 0),
          };
        });
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
  };

  const handleSaveInsight = async () => {
    if (!activeSessionId) return;
    const msgs = messagesBySession[activeSessionId] ?? [];
    if (msgs.length < 2) return;

    setIsSavingInsight(true);
    setChatError(null);
    try {
      const summary = await summarizeTherapySession(
        msgs.map((m) => ({ role: m.role, content: m.content }))
      );

      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId
            ? {
                ...s,
                title: summary.title || s.title,
                summary: summary.summary,
                keyThemes: summary.keyThemes,
                reframeTakeaway: summary.reframeTakeaway,
                nextStep: summary.nextStep,
                updatedAtMs: Date.now(),
              }
            : s
        )
      );

      if (user) {
        await saveSessionSummaryRecord(user.uid, activeSessionId, summary);
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to summarize session.');
    } finally {
      setIsSavingInsight(false);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (user) {
      await deleteSessionRecord(user.uid, sessionId);
    }
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    setMessagesBySession((prev) => {
      const copy = { ...prev };
      delete copy[sessionId];
      return copy;
    });
    if (activeSessionId === sessionId) {
      setActiveSessionId(null);
    }
  };

  const handleSaveMood = async (score: number, emotions: string[], note: string) => {
    if (user) {
      const created = await createMoodLog(user.uid, score, emotions, note);
      setMoodLogs((prev) => [created, ...prev]);
    } else {
      const localEntry: MoodLogEntry = {
        id: makeLocalId('mood'),
        score,
        emotions,
        note,
        createdAtMs: Date.now(),
      };
      setMoodLogs((prev) => [localEntry, ...prev]);
    }
  };

  const handleDeleteMood = async (id: string) => {
    if (user) {
      await deleteMoodLog(user.uid, id);
    }
    setMoodLogs((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSaveThoughtRecord = async (
    entry: Omit<ThoughtRecordEntry, 'id' | 'createdAtMs'>
  ) => {
    if (user) {
      const created = await createThoughtRecord(user.uid, entry);
      setThoughtRecords((prev) => [created, ...prev]);
    } else {
      const localEntry: ThoughtRecordEntry = {
        ...entry,
        id: makeLocalId('thought'),
        createdAtMs: Date.now(),
      };
      setThoughtRecords((prev) => [localEntry, ...prev]);
    }
  };

  const handleDeleteThoughtRecord = async (id: string) => {
    if (user) {
      await deleteThoughtRecord(user.uid, id);
    }
    setThoughtRecords((prev) => prev.filter((item) => item.id !== id));
  };

  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? null;
  const activeMessages = activeSessionId ? messagesBySession[activeSessionId] ?? [] : [];

  const navItems: { id: WorkspaceTab; label: string }[] = [
    { id: 'chat', label: 'Therapy Chat' },
    { id: 'mood', label: 'Mood Check-in' },
    { id: 'exercises', label: 'Guided Exercises' },
    { id: 'journal', label: 'Journal History' },
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-[#E2E7E5]">
        <button
          type="button"
          onClick={handleStartNewSession}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1E5648] rounded-xl hover:bg-[#17473B] transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>New Session</span>
        </button>
      </div>

      {/* Approach selector */}
      <div className="p-4 border-b border-[#E2E7E5]">
        <p className="text-xs font-medium text-[#5B6864] mb-2.5">Therapeutic Approach</p>
        <div className="space-y-1">
          {MODALITY_OPTIONS.map((option) => {
            const active = modality === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleModalityChange(option.id)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#EEF4F1] text-[#1E5648]'
                    : 'text-[#3A4744] hover:bg-[#F6F8F7]'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Recent sessions */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        <div className="flex items-center justify-between mb-1">
          <p className="text-xs font-medium text-[#5B6864]">Recent Sessions</p>
          <span className="text-[11px] font-mono tabular-nums text-[#73827D]">
            {sessions.length}
          </span>
        </div>

        {isLoadingData ? (
          <div className="space-y-2">
            <div className="h-10 bg-[#F6F8F7] rounded-lg animate-pulse" />
            <div className="h-10 bg-[#F6F8F7] rounded-lg animate-pulse" />
          </div>
        ) : sessions.length === 0 ? (
          <p className="text-xs text-[#73827D] leading-relaxed py-2">
            Your conversation sessions will appear here.
          </p>
        ) : (
          <div className="space-y-1">
            {sessions.map((session) => {
              const selected = session.id === activeSessionId && activeTab === 'chat';
              return (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => handleSelectSession(session.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors flex items-start gap-2.5 ${
                    selected
                      ? 'bg-[#EEF4F1] text-[#11181C]'
                      : 'text-[#3A4744] hover:bg-[#F6F8F7]'
                  }`}
                >
                  <MessageCircle
                    className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                      selected ? 'text-[#1E5648]' : 'text-[#84928D]'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">{session.title}</p>
                    <p className="text-[11px] text-[#73827D] truncate mt-0.5">
                      {MODALITY_OPTIONS.find((m) => m.id === session.modality)?.shortLabel ??
                        'Session'}{' '}
                      ·{' '}
                      <span className="font-mono tabular-nums">{session.messageCount}</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer crisis link */}
      <div className="p-4 border-t border-[#E2E7E5]">
        <button
          type="button"
          onClick={() => setCrisisModalOpen(true)}
          className="w-full inline-flex items-center gap-2 px-3 py-2.5 text-xs font-medium text-[#7A271A] bg-[#FDF2F2] border border-[#F5D0D0] rounded-xl hover:bg-[#FBE4E4] transition-colors"
        >
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>988 &amp; Crisis Support</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="h-screen flex flex-col bg-[#F6F8F7] text-[#11181C] overflow-hidden">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="h-16 bg-white border-b border-[#E2E7E5] px-4 sm:px-6 flex items-center justify-between gap-8 shrink-0 z-30">
        {/* Zone 1: Brand wordmark (single text element) + mobile drawer trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Open sessions menu"
            className="lg:hidden p-2 -ml-2 rounded-lg text-[#3A4744] hover:bg-[#F6F8F7]"
          >
            <Menu className="w-5 h-5" />
          </button>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('chat');
            }}
            className="font-editorial text-2xl font-medium tracking-tight text-[#11181C] whitespace-nowrap shrink-0"
          >
            Haven
          </a>
        </div>

        {/* Zone 2: 4 clean single-line text nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#1E5648] text-[#11181C]'
                    : 'border-transparent text-[#5B6864] hover:text-[#11181C]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {!authReady ? (
            <div className="h-9 w-28 bg-[#EAEFEE] rounded-xl animate-pulse" />
          ) : user ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#11181C] bg-[#F6F8F7] border border-[#DCE2DF] rounded-xl hover:bg-[#EAEFEE] transition-colors whitespace-nowrap shrink-0"
            >
              <span className="max-w-[110px] truncate">
                {user.displayName?.split(' ')[0] || 'Account'}
              </span>
              <LogOut className="w-3.5 h-3.5 text-[#5B6864]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E5648] rounded-xl hover:bg-[#17473B] transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in with Google</span>
            </button>
          )}
        </div>
      </header>

      {authError && (
        <div className="bg-[#FDF2F2] border-b border-[#F5D0D0] px-6 py-2 text-xs text-[#912018] flex items-center justify-between gap-4 shrink-0">
          <span>{authError}</span>
          <button
            type="button"
            onClick={() => setAuthError(null)}
            aria-label="Dismiss sign-in notice"
            className="text-[#912018] hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Workspace Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-[272px] shrink-0 flex-col bg-white border-r border-[#E2E7E5]">
          {renderSidebarContent()}
        </aside>

        {/* Mobile Slide-Over Drawer */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-[#11181C]/35"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <div className="relative z-10 w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-[#E2E7E5]">
              <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E7E5]">
                <span className="font-editorial text-lg font-medium text-[#11181C]">
                  Haven
                </span>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close menu"
                  className="p-2 rounded-lg text-[#5B6864] hover:bg-[#F6F8F7]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="px-4 py-3 border-b border-[#E2E7E5] space-y-1 md:hidden">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileDrawerOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium ${
                      activeTab === item.id
                        ? 'bg-[#EEF4F1] text-[#1E5648]'
                        : 'text-[#3A4744] hover:bg-[#F6F8F7]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="flex-1 min-h-0">{renderSidebarContent()}</div>
            </div>
          </div>
        )}

        {/* Active Viewport */}
        <main className="flex-1 min-w-0 min-h-0 bg-[#F6F8F7]">
          {activeTab === 'chat' && (
            <TherapyChatView
              modality={modality}
              onChangeModality={handleModalityChange}
              activeSession={activeSession}
              messages={activeMessages}
              isLoadingMessages={isLoadingMessages}
              isStreaming={isStreaming}
              errorMessage={chatError}
              crisisDetected={crisisDetectedInChat}
              isSignedIn={Boolean(user)}
              onSendMessage={handleSendMessage}
              onStopStreaming={handleStopStreaming}
              onSaveInsight={handleSaveInsight}
              isSavingInsight={isSavingInsight}
              onOpenCrisisModal={() => setCrisisModalOpen(true)}
              onRequestSignIn={handleSignIn}
            />
          )}

          {activeTab === 'mood' && (
            <MoodCheckInView
              logs={moodLogs}
              isLoading={isLoadingData}
              isSignedIn={Boolean(user)}
              onSaveMood={handleSaveMood}
              onDeleteMood={handleDeleteMood}
              onRequestSignIn={handleSignIn}
            />
          )}

          {activeTab === 'exercises' && (
            <GuidedExercisesView
              isSignedIn={Boolean(user)}
              onSaveThoughtRecord={handleSaveThoughtRecord}
              onRequestSignIn={handleSignIn}
            />
          )}

          {activeTab === 'journal' && (
            <JournalHistoryView
              sessions={sessions}
              thoughtRecords={thoughtRecords}
              isLoading={isLoadingData}
              isSignedIn={Boolean(user)}
              onOpenSession={handleSelectSession}
              onDeleteSession={handleDeleteSession}
              onDeleteThoughtRecord={handleDeleteThoughtRecord}
              onStartNewSession={handleStartNewSession}
              onRequestSignIn={handleSignIn}
            />
          )}
        </main>
      </div>

      <CrisisSupportModal
        open={crisisModalOpen}
        onClose={() => setCrisisModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HavenWorkspace />
    </ErrorBoundary>
  );
}
