import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

type Modality = 'cbt' | 'act' | 'compassionate' | 'grounding';

const MODALITY_GUIDANCE: Record<Modality, string> = {
  cbt: `Therapeutic Modality: Cognitive Behavioral Therapy (CBT).
Focus on helping the user notice connections between situations, automatic thoughts, emotions, and behaviors. Gently identify cognitive patterns (such as catastrophizing, all-or-nothing thinking, or mind-reading) without sounding clinical or lecturing, and ask one thoughtful Socratic question at a time to help them test evidence and arrive at a more balanced perspective.`,
  act: `Therapeutic Modality: Acceptance and Commitment Therapy (ACT).
Focus on psychological flexibility, mindful present-moment awareness, cognitive defusion (helping the user observe thoughts as passing mental events rather than absolute truths), acceptance of uncomfortable emotions without struggle, and small steps aligned with their core personal values.`,
  compassionate: `Therapeutic Modality: Compassion-Focused & Person-Centered Therapy.
Lead with warm, unhurried emotional validation and reflective listening. Help the user soften harsh self-criticism by gently inviting self-compassion—how they might speak to someone they care about in the same situation. Never rush to fix or offer toxic positivity.`,
  grounding: `Therapeutic Modality: Somatic Grounding & Anxiety Regulation.
Keep responses calm, concise, and soothing. When the user feels overwhelmed or anxious, help slow the pace: offer a simple breath cue or sensory grounding invitation, validate the nervous system's response, and focus on what feels steady right now.`,
};

const CRISIS_PATTERN = /\b(suicid(e|al)|kill\s+myself|end\s+my\s+life|want\s+to\s+die|self[\s-]?harm|hurt\s+myself|cutting\s+myself|no\s+reason\s+to\s+live)\b/i;

function buildTherapySystemInstruction(modality: Modality): string {
  const guidance = MODALITY_GUIDANCE[modality] || MODALITY_GUIDANCE.compassionate;
  return `You are Haven, a thoughtful, warm, and grounded AI mental therapy companion.
${guidance}

Core Therapeutic Guidelines:
1. Respond like a deeply attentive human therapist: warm, steady, concise (typically 2 to 4 short paragraphs), never robotic, never preachy, and never using bulleted self-help checklists unless the user explicitly asks for practical options.
2. Validate the emotion before exploring thoughts or offering reframes. Avoid toxic positivity ("Everything happens for a reason", "Just stay positive").
3. Ask at most ONE gentle, open-ended question at the end of your reply to keep the reflection moving naturally at the user's pace.
4. Respect boundaries: clearly remember you are an AI therapeutic support companion, not a substitute for a licensed mental health professional or emergency medical care. Do not diagnose disorders or prescribe medication.
5. Safety Protocol: If the user expresses suicidal thoughts, self-harm, or immediate crisis, respond with immediate care, urge them to reach out to a trusted person or crisis counselor right now, and clearly share the 988 Suicide & Crisis Lifeline (call or text 988 in the US/Canada), Crisis Text Line (text HOME to 741741), and international resources at findahelpline.com.`;
}

interface IncomingChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

function sanitizeMessages(raw: unknown): IncomingChatMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-24)
    .filter(
      (item): item is IncomingChatMessage =>
        typeof item === 'object' &&
        item !== null &&
        (item.role === 'user' || item.role === 'assistant') &&
        typeof item.content === 'string' &&
        item.content.trim().length > 0
    )
    .map((item) => ({
      role: item.role,
      content: item.content.trim().slice(0, 6000),
    }));
}

app.post('/api/therapy/chat', async (req: Request, res: Response) => {
  const modalityRaw = req.body?.modality;
  const modality: Modality =
    modalityRaw === 'cbt' ||
    modalityRaw === 'act' ||
    modalityRaw === 'compassionate' ||
    modalityRaw === 'grounding'
      ? modalityRaw
      : 'compassionate';

  const messages = sanitizeMessages(req.body?.messages);
  if (messages.length === 0) {
    res.status(400).json({ error: 'Please share a message to begin the conversation.' });
    return;
  }

  const latestUserMessage = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const crisisDetected = CRISIS_PATTERN.test(latestUserMessage);

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const writeEvent = (payload: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  if (crisisDetected) {
    writeEvent({ type: 'crisis', detected: true });
  }

  try {
    const ai = getAiClient();
    const contents = messages.map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    }));

    const stream = await ai.models.generateContentStream({
      model: MODEL_NAME,
      contents,
      config: {
        systemInstruction: buildTherapySystemInstruction(modality),
      },
    });

    for await (const chunk of stream) {
      const text = chunk.text;
      if (text) {
        writeEvent({ type: 'delta', text });
      }
    }

    writeEvent({ type: 'done' });
    res.end();
  } catch (err) {
    console.error('Gemini therapy chat error:', err);
    const message =
      err instanceof Error ? err.message : 'Unable to connect to the AI reflection service.';
    writeEvent({ type: 'error', error: message });
    res.end();
  }
});

app.post('/api/therapy/summarize', async (req: Request, res: Response) => {
  const messages = sanitizeMessages(req.body?.messages);
  if (messages.length < 2) {
    res.status(400).json({ error: 'Have a short conversation first before summarizing insights.' });
    return;
  }

  try {
    const ai = getAiClient();
    const transcript = messages
      .map((m) => `${m.role === 'user' ? 'Client' : 'Haven'}: ${m.content}`)
      .join('\n\n');

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Reflect thoughtfully on this therapy conversation and distill a warm, constructive session summary for the client's private journal.\n\nTranscript:\n${transcript}`,
      config: {
        systemInstruction:
          'You write concise, compassionate clinical-style session reflections addressed to the user in second person ("You explored..."). Respect character limits strictly.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              description: 'A calm, descriptive 3-7 word session title (max 120 characters).',
            },
            summary: {
              type: Type.STRING,
              description: 'A warm 2-4 sentence summary of what was explored (max 1200 characters).',
            },
            keyThemes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 to 4 concise emotional or cognitive themes (each under 40 characters).',
            },
            reframeTakeaway: {
              type: Type.STRING,
              description: 'One grounded cognitive reframe or compassionate perspective from the session (max 600 characters).',
            },
            nextStep: {
              type: Type.STRING,
              description: 'One gentle, realistic micro-practice for the coming day (max 400 characters).',
            },
          },
          required: ['title', 'summary', 'keyThemes', 'reframeTakeaway', 'nextStep'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({
      title: String(parsed.title || 'Therapy Reflection').slice(0, 140),
      summary: String(parsed.summary || '').slice(0, 2000),
      keyThemes: Array.isArray(parsed.keyThemes)
        ? parsed.keyThemes.slice(0, 6).map((t: unknown) => String(t).slice(0, 60))
        : [],
      reframeTakeaway: String(parsed.reframeTakeaway || '').slice(0, 800),
      nextStep: String(parsed.nextStep || '').slice(0, 500),
    });
  } catch (err) {
    console.error('Gemini summarize error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to summarize session right now.',
    });
  }
});

app.post('/api/therapy/reframe', async (req: Request, res: Response) => {
  const situation = typeof req.body?.situation === 'string' ? req.body.situation.trim().slice(0, 600) : '';
  const automaticThought =
    typeof req.body?.automaticThought === 'string' ? req.body.automaticThought.trim().slice(0, 1000) : '';
  const emotion = typeof req.body?.emotion === 'string' ? req.body.emotion.trim().slice(0, 120) : '';
  const evidence = typeof req.body?.evidence === 'string' ? req.body.evidence.trim().slice(0, 1500) : '';
  const intensity = Number(req.body?.intensity) || 5;

  if (!situation || !automaticThought) {
    res.status(400).json({ error: 'Please share the situation and automatic thought first.' });
    return;
  }

  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Help the user examine this CBT thought record with warmth and clarity:
Situation: ${situation}
Automatic thought: ${automaticThought}
Emotion: ${emotion || 'Unsettled'} (${intensity}/10)
User's notes / evidence: ${evidence || 'None added yet'}`,
      config: {
        systemInstruction:
          'You are Haven, a compassionate CBT guide. Offer a brief, grounded perspective that validates how understandable the feeling is while gently noting possible cognitive habits (e.g., mind-reading, catastrophizing) and offering a realistic, compassionate alternative thought.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            perspective: {
              type: Type.STRING,
              description: '2-3 warm sentences reflecting on the thought pattern without dismissing the feeling (max 1500 chars).',
            },
            suggestedBalancedThought: {
              type: Type.STRING,
              description: 'One realistic, compassionate alternative thought written in first person "I..." (max 800 chars).',
            },
          },
          required: ['perspective', 'suggestedBalancedThought'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({
      perspective: String(parsed.perspective || '').slice(0, 2400),
      suggestedBalancedThought: String(parsed.suggestedBalancedThought || '').slice(0, 1400),
    });
  } catch (err) {
    console.error('Gemini reframe error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to generate reframing perspective.',
    });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Haven server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
