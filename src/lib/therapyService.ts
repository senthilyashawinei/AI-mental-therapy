import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type {
  ChatMessage,
  Modality,
  MoodLogEntry,
  SessionSummary,
  TherapySessionRecord,
  ThoughtRecordEntry,
} from '../types';

function createSafeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) {
    return val.toMillis();
  }
  if (typeof val === 'number') {
    return val;
  }
  return Date.now();
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  preferredModality: Modality = 'compassionate'
): Promise<Modality> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        displayName: (displayName || 'Haven Member').trim().slice(0, 100),
        preferredModality,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return preferredModality;
    }
    const data = snap.data();
    const savedModality = data?.preferredModality;
    if (
      savedModality === 'cbt' ||
      savedModality === 'act' ||
      savedModality === 'compassionate' ||
      savedModality === 'grounding'
    ) {
      return savedModality;
    }
    return preferredModality;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updatePreferredModality(uid: string, modality: Modality): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      preferredModality: modality,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchUserSessions(uid: string): Promise<TherapySessionRecord[]> {
  const path = `users/${uid}/sessions`;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || 'Untitled Reflection'),
          modality: (data.modality as Modality) || 'compassionate',
          lastMessagePreview: String(data.lastMessagePreview || ''),
          messageCount: Number(data.messageCount || 0),
          summary: typeof data.summary === 'string' ? data.summary : undefined,
          keyThemes: Array.isArray(data.keyThemes) ? data.keyThemes.map(String) : undefined,
          reframeTakeaway:
            typeof data.reframeTakeaway === 'string' ? data.reframeTakeaway : undefined,
          nextStep: typeof data.nextStep === 'string' ? data.nextStep : undefined,
          createdAtMs: timestampToMs(data.createdAt),
          updatedAtMs: timestampToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createSessionRecord(
  uid: string,
  title: string,
  modality: Modality,
  preview: string
): Promise<string> {
  const sessionId = createSafeId();
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'sessions', sessionId), {
      userId: uid,
      title: (title || 'New Reflection').trim().slice(0, 140),
      modality,
      lastMessagePreview: preview.trim().slice(0, 280),
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return sessionId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateSessionMeta(
  uid: string,
  sessionId: string,
  fields: {
    title: string;
    modality: Modality;
    lastMessagePreview: string;
    messageCount: number;
  }
): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'sessions', sessionId), {
      title: fields.title.trim().slice(0, 140),
      modality: fields.modality,
      lastMessagePreview: fields.lastMessagePreview.trim().slice(0, 280),
      messageCount: Math.max(0, Math.min(500, Math.round(fields.messageCount))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveSessionSummaryRecord(
  uid: string,
  sessionId: string,
  summary: SessionSummary
): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'sessions', sessionId), {
      summary: summary.summary.trim().slice(0, 2000),
      keyThemes: summary.keyThemes.slice(0, 6).map((t) => t.trim().slice(0, 60)),
      reframeTakeaway: summary.reframeTakeaway.trim().slice(0, 800),
      nextStep: summary.nextStep.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSessionRecord(uid: string, sessionId: string): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'sessions', sessionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchSessionMessages(
  uid: string,
  sessionId: string
): Promise<ChatMessage[]> {
  const path = `users/${uid}/sessions/${sessionId}/messages`;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      where('sessionId', '==', sessionId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d): ChatMessage => {
        const data = d.data();
        return {
          id: d.id,
          role: data.role === 'assistant' ? 'assistant' : 'user',
          content: String(data.content || ''),
          createdAtMs: timestampToMs(data.createdAt),
        };
      })
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addSessionMessage(
  uid: string,
  sessionId: string,
  role: 'user' | 'assistant',
  content: string
): Promise<string> {
  const messageId = createSafeId();
  const path = `users/${uid}/sessions/${sessionId}/messages/${messageId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'sessions', sessionId, 'messages', messageId), {
      userId: uid,
      sessionId,
      role,
      content: content.trim().slice(0, 8000),
      createdAt: serverTimestamp(),
    });
    return messageId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchMoodLogs(uid: string): Promise<MoodLogEntry[]> {
  const path = `users/${uid}/moodLogs`;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          score: Number(data.score || 3),
          emotions: Array.isArray(data.emotions) ? data.emotions.map(String) : ['Reflective'],
          note: String(data.note || ''),
          createdAtMs: timestampToMs(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createMoodLog(
  uid: string,
  score: number,
  emotions: string[],
  note: string
): Promise<MoodLogEntry> {
  const logId = createSafeId();
  const path = `users/${uid}/moodLogs/${logId}`;
  const cleanEmotions = emotions
    .map((e) => e.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 5);
  const finalEmotions = cleanEmotions.length > 0 ? cleanEmotions : ['Reflective'];
  const cleanScore = Math.max(1, Math.min(5, Math.round(score)));
  const cleanNote = note.trim().slice(0, 1000);

  try {
    await setDoc(doc(db, 'users', uid, 'moodLogs', logId), {
      userId: uid,
      score: cleanScore,
      emotions: finalEmotions,
      note: cleanNote,
      createdAt: serverTimestamp(),
    });
    return {
      id: logId,
      score: cleanScore,
      emotions: finalEmotions,
      note: cleanNote,
      createdAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteMoodLog(uid: string, logId: string): Promise<void> {
  const path = `users/${uid}/moodLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'moodLogs', logId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchThoughtRecords(uid: string): Promise<ThoughtRecordEntry[]> {
  const path = `users/${uid}/thoughtRecords`;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          situation: String(data.situation || ''),
          automaticThought: String(data.automaticThought || ''),
          emotion: String(data.emotion || ''),
          intensity: Number(data.intensity || 5),
          evidence: String(data.evidence || ''),
          balancedThought: String(data.balancedThought || ''),
          aiPerspective:
            typeof data.aiPerspective === 'string' ? data.aiPerspective : undefined,
          createdAtMs: timestampToMs(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createThoughtRecord(
  uid: string,
  entry: Omit<ThoughtRecordEntry, 'id' | 'createdAtMs'>
): Promise<ThoughtRecordEntry> {
  const recordId = createSafeId();
  const path = `users/${uid}/thoughtRecords/${recordId}`;
  const payload: Record<string, unknown> = {
    userId: uid,
    situation: entry.situation.trim().slice(0, 600),
    automaticThought: entry.automaticThought.trim().slice(0, 1000),
    emotion: entry.emotion.trim().slice(0, 120) || 'Anxious',
    intensity: Math.max(1, Math.min(10, Math.round(entry.intensity))),
    evidence: entry.evidence.trim().slice(0, 1500),
    balancedThought: entry.balancedThought.trim().slice(0, 1500),
    createdAt: serverTimestamp(),
  };
  if (entry.aiPerspective && entry.aiPerspective.trim().length > 0) {
    payload.aiPerspective = entry.aiPerspective.trim().slice(0, 2500);
  }

  try {
    await setDoc(doc(db, 'users', uid, 'thoughtRecords', recordId), payload);
    return {
      id: recordId,
      situation: String(payload.situation),
      automaticThought: String(payload.automaticThought),
      emotion: String(payload.emotion),
      intensity: Number(payload.intensity),
      evidence: String(payload.evidence),
      balancedThought: String(payload.balancedThought),
      aiPerspective:
        typeof payload.aiPerspective === 'string' ? payload.aiPerspective : undefined,
      createdAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteThoughtRecord(uid: string, recordId: string): Promise<void> {
  const path = `users/${uid}/thoughtRecords/${recordId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'thoughtRecords', recordId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function streamTherapyChat(params: {
  modality: Modality;
  messages: { role: 'user' | 'assistant'; content: string }[];
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
  onCrisisDetected: () => void;
}): Promise<string> {
  const response = await fetch('/api/therapy/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      modality: params.modality,
      messages: params.messages,
    }),
    signal: params.signal,
  });

  if (!response.ok) {
    let message = 'Unable to connect to Haven right now.';
    try {
      const errData = await response.json();
      if (errData?.error) message = errData.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Streaming response unavailable.');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n\n');
    buffer = lines.pop() ?? '';

    for (const block of lines) {
      const trimmed = block.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonText = trimmed.slice(5).trim();
      if (!jsonText) continue;
      const parsed = JSON.parse(jsonText);
      if (parsed.type === 'crisis' && parsed.detected) {
        params.onCrisisDetected();
      } else if (parsed.type === 'delta' && typeof parsed.text === 'string') {
        fullText += parsed.text;
        params.onDelta(parsed.text);
      } else if (parsed.type === 'error') {
        throw new Error(parsed.error || 'AI service returned an error.');
      }
    }
  }

  return fullText;
}

export async function summarizeTherapySession(
  messages: { role: 'user' | 'assistant'; content: string }[]
): Promise<SessionSummary> {
  const response = await fetch('/api/therapy/summarize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || 'Could not summarize session.');
  }
  return data as SessionSummary;
}

export async function generateCbtReframe(payload: {
  situation: string;
  automaticThought: string;
  emotion: string;
  intensity: number;
  evidence: string;
}): Promise<{ perspective: string; suggestedBalancedThought: string }> {
  const response = await fetch('/api/therapy/reframe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || 'Could not generate reframing perspective.');
  }
  return data;
}

export function getCurrentUid(): string | null {
  return auth.currentUser?.uid ?? null;
}
