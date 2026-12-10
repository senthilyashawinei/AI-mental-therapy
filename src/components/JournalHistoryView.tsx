import { useMemo, useState } from 'react';
import { ArrowRight, Search, Trash2 } from 'lucide-react';
import { MODALITY_OPTIONS } from '../types';
import type { TherapySessionRecord, ThoughtRecordEntry } from '../types';

interface JournalHistoryViewProps {
  sessions: TherapySessionRecord[];
  thoughtRecords: ThoughtRecordEntry[];
  isLoading: boolean;
  isSignedIn: boolean;
  onOpenSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onDeleteThoughtRecord: (recordId: string) => Promise<void>;
  onStartNewSession: () => void;
  onRequestSignIn: () => void;
}

type HistoryFilter = 'all' | 'sessions' | 'thoughts';

function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function JournalHistoryView({
  sessions,
  thoughtRecords,
  isLoading,
  isSignedIn,
  onOpenSession,
  onDeleteSession,
  onDeleteThoughtRecord,
  onStartNewSession,
  onRequestSignIn,
}: JournalHistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const q = searchQuery.trim().toLowerCase();

  const filteredSessions = useMemo(() => {
    if (filter === 'thoughts') return [];
    return sessions.filter((s) => {
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        (s.summary?.toLowerCase().includes(q) ?? false) ||
        s.lastMessagePreview.toLowerCase().includes(q) ||
        (s.keyThemes?.some((t) => t.toLowerCase().includes(q)) ?? false)
      );
    });
  }, [sessions, filter, q]);

  const filteredThoughts = useMemo(() => {
    if (filter === 'sessions') return [];
    return thoughtRecords.filter((r) => {
      if (!q) return true;
      return (
        r.situation.toLowerCase().includes(q) ||
        r.automaticThought.toLowerCase().includes(q) ||
        r.balancedThought.toLowerCase().includes(q) ||
        r.emotion.toLowerCase().includes(q)
      );
    });
  }, [thoughtRecords, filter, q]);

  const hasAnyEntries = filteredSessions.length > 0 || filteredThoughts.length > 0;

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#5B6864] mb-1">
              Private Archive · Reflections &amp; Reframes
            </p>
            <h1 className="font-editorial text-2xl sm:text-3xl font-medium text-[#11181C]">
              Journal &amp; Session History
            </h1>
          </div>

          {!isSignedIn && (
            <button
              type="button"
              onClick={onRequestSignIn}
              className="px-4 py-2 text-xs font-medium text-[#1E5648] bg-[#EEF4F1] border border-[#D4E2DC] rounded-xl hover:bg-[#E3EDE8] transition-colors whitespace-nowrap shrink-0"
            >
              Sign in to keep entries across devices
            </button>
          )}
        </div>

        {/* Search + Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#73827D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sessions, themes, or reframes..."
              aria-label="Search journal history"
              className="w-full rounded-xl bg-white border border-[#DCE2DF] pl-10 pr-4 py-2.5 text-sm text-[#11181C] placeholder:text-[#73827D] focus:outline-none focus:border-[#1E5648]"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#EAEFEE] rounded-xl self-start">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                filter === 'all'
                  ? 'bg-white text-[#11181C] shadow-xs'
                  : 'text-[#5B6864] hover:text-[#11181C]'
              }`}
            >
              All Entries
            </button>
            <button
              type="button"
              onClick={() => setFilter('sessions')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                filter === 'sessions'
                  ? 'bg-white text-[#11181C] shadow-xs'
                  : 'text-[#5B6864] hover:text-[#11181C]'
              }`}
            >
              Therapy Sessions
            </button>
            <button
              type="button"
              onClick={() => setFilter('thoughts')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                filter === 'thoughts'
                  ? 'bg-white text-[#11181C] shadow-xs'
                  : 'text-[#5B6864] hover:text-[#11181C]'
              }`}
            >
              CBT Thought Records
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-4">
            <div className="h-32 bg-white border border-[#E2E7E5] rounded-2xl animate-pulse" />
            <div className="h-32 bg-white border border-[#E2E7E5] rounded-2xl animate-pulse" />
          </div>
        ) : !hasAnyEntries ? (
          <div className="bg-white border border-[#E2E7E5] rounded-2xl p-12 text-center space-y-3">
            <h2 className="font-editorial text-xl font-medium text-[#11181C]">
              {searchQuery ? 'No matching reflections found' : 'Your reflection archive is clear'}
            </h2>
            <p className="text-sm text-[#5B6864] max-w-md mx-auto">
              {searchQuery
                ? 'Try a different keyword or switch filters to see all saved reflections.'
                : 'Start a conversation in Therapy Chat or complete a CBT Thought Record to build your private archive.'}
            </p>
            {!searchQuery && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onStartNewSession}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-[#1E5648] rounded-xl hover:bg-[#17473B] transition-colors"
                >
                  Begin a Reflection
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-8">
            {filteredSessions.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-editorial text-lg font-medium text-[#11181C]">
                    Therapy Sessions
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-[#5B6864]">
                    {filteredSessions.length} sessions
                  </span>
                </div>

                <div className="space-y-3">
                  {filteredSessions.map((session) => {
                    const modalityLabel =
                      MODALITY_OPTIONS.find((m) => m.id === session.modality)?.shortLabel ??
                      'Reflection';
                    return (
                      <article
                        key={session.id}
                        className="bg-white border border-[#E2E7E5] rounded-2xl p-6 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B6864] mb-1">
                              <span>{modalityLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {formatDate(session.updatedAtMs)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {session.messageCount} messages
                              </span>
                            </div>
                            <h3 className="font-editorial text-lg font-medium text-[#11181C]">
                              {session.title}
                            </h3>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenSession(session.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1E5648] bg-[#EEF4F1] rounded-xl hover:bg-[#E3EDE8] transition-colors whitespace-nowrap"
                            >
                              <span>Reopen</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSession(session.id)}
                              aria-label="Delete session"
                              className="p-2 rounded-lg text-[#73827D] hover:text-[#B42318] hover:bg-[#FDF2F2] transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {session.summary ? (
                          <div className="space-y-2 pt-1">
                            <p className="text-sm text-[#3A4744] leading-relaxed">
                              {session.summary}
                            </p>
                            {session.reframeTakeaway && (
                              <p className="text-xs text-[#2D3835] leading-relaxed">
                                <span className="font-semibold text-[#1E5648]">
                                  Takeaway:{' '}
                                </span>
                                {session.reframeTakeaway}
                              </p>
                            )}
                            {session.keyThemes && session.keyThemes.length > 0 && (
                              <p className="text-xs text-[#5B6864]">
                                Themes: {session.keyThemes.join(' · ')}
                              </p>
                            )}
                          </div>
                        ) : (
                          session.lastMessagePreview && (
                            <p className="text-sm text-[#5B6864] line-clamp-2">
                              {session.lastMessagePreview}
                            </p>
                          )
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {filteredThoughts.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-editorial text-lg font-medium text-[#11181C]">
                    CBT Thought Records
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-[#5B6864]">
                    {filteredThoughts.length} records
                  </span>
                </div>

                <div className="space-y-3">
                  {filteredThoughts.map((record) => (
                    <article
                      key={record.id}
                      className="bg-white border border-[#E2E7E5] rounded-2xl p-6 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B6864]">
                          <span className="font-semibold text-[#11181C]">
                            {record.emotion}
                          </span>
                          <span className="font-mono tabular-nums text-[#1E5648]">
                            ({record.intensity}/10)
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatDate(record.createdAtMs)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteThoughtRecord(record.id)}
                          aria-label="Delete thought record"
                          className="p-2 rounded-lg text-[#73827D] hover:text-[#B42318] hover:bg-[#FDF2F2] transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                        <div>
                          <p className="text-xs font-medium text-[#5B6864] mb-1">
                            Situation &amp; Automatic Thought
                          </p>
                          <p className="text-[#11181C] leading-relaxed">{record.situation}</p>
                          <p className="text-[#5B6864] mt-1 italic leading-relaxed">
                            "{record.automaticThought}"
                          </p>
                        </div>
                        <div>
                          <p className="text-xs font-medium text-[#1E5648] mb-1">
                            Balanced Perspective
                          </p>
                          <p className="text-[#11181C] leading-relaxed">
                            {record.balancedThought || record.aiPerspective || 'Recorded for reflection.'}
                          </p>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
