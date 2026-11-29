import { Goal, AppLanguage, Habit, JournalEntry, DailyBriefing } from "../types";
import { supabase, isSupabaseConfigured } from "./supabaseClient";

const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');

const getAuthHeaders = async (): Promise<Record<string, string>> => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    if (isSupabaseConfigured) {
      const { data } = await supabase.auth.getSession();
      if (data?.session?.access_token) {
        headers['Authorization'] = `Bearer ${data.session.access_token}`;
      }
    }
  } catch (err) {
    // non-fatal, fallback to anonymous
  }
  return headers;
};

const GET_DAILY_FALLBACK = (_lang: AppLanguage): DailyBriefing => {
  return {
    motivation: "Small, consistent actions each day quietly add up to meaningful change.",
    focus: "Daily Balance",
    tip: "Make your next habit easy to start—even just two minutes builds momentum.",
    journalPrompt: "What is one moment from today you'd like to remember?",
    priorityTask: "Choose one meaningful step today and give it your full attention."
  };
};

const sanitizeJournal = (entries: JournalEntry[], aiConsentGranted: boolean = false) => {
  return (entries || []).slice(0, 5).map(e => ({
    id: e.id,
    date: e.date,
    mood: e.mood,
    category: e.category,
    title: aiConsentGranted ? (e.title || '').slice(0, 50) : '',
    content: aiConsentGranted ? (e.content || '').slice(0, 150) : '',
    activities: aiConsentGranted ? e.activities : []
  }));
};

const sanitizeHabits = (habits: Habit[]) => {
  return (habits || []).map(h => ({
    id: h.id,
    title: h.title,
    trigger: h.trigger || '',
    category: h.category,
    streak: h.streak,
    timeOfDay: h.timeOfDay,
    completedDates: h.completedDates?.slice(-14) || []
  }));
};

const sanitizeGoals = (goals: Goal[]) => {
  return (goals || []).map(g => ({
    id: g.id,
    title: g.title,
    category: g.category,
    progress: g.progress,
    completed: g.completed
  }));
};

export const generateGrowthAudit = async (
    habits: Habit[], 
    goals: Goal[], 
    journal: JournalEntry[], 
    lang: AppLanguage,
    aiConsentGranted: boolean = false
): Promise<{ 
  summary: string, 
  correlation: string, 
  advice: string, 
  trajectory: string,
  happinessTrigger: string,
  mentalThemes: string[],
  identityScores: { subject: string, A: number, fullMark: number }[],
  archetype: string,
  isCalibrating: boolean
}> => {
    try {
        const headers = await getAuthHeaders();
        const res = await fetch(`${API_BASE}/api/gemini/growth-audit`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ 
              habits: sanitizeHabits(habits), 
              goals: sanitizeGoals(goals), 
              journal: sanitizeJournal(journal, aiConsentGranted), 
              lang 
            })
        });
        if (!res.ok) throw new Error(`HTTP error ${res.status}`);
        const data = await res.json();
        return data;
    } catch (e) {
        console.error('Error generating growth audit:', e);
        return { 
            summary: "Your daily patterns are steady.", 
            correlation: "Your daily habits support your bigger intentions.", 
            advice: "Take it one day at a time—consistency builds naturally.", 
            trajectory: "Steady, calm progress.", 
            happinessTrigger: "Your regular routines create a sense of calm.", 
            mentalThemes: ["Consistency", "Balance"], 
            identityScores: [], 
            archetype: "Mindful Explorer", 
            isCalibrating: true 
        };
    }
};

export const generateDailyBriefing = async (
    name: string, 
    goals: Goal[], 
    habits: Habit[], 
    recentJournal: JournalEntry[], 
    lang: AppLanguage,
    growthAudit: any
): Promise<DailyBriefing> => {
  try {
    const headers = await getAuthHeaders();
    const sanitizedAudit = growthAudit ? {
      summary: growthAudit.summary,
      correlation: growthAudit.correlation,
      advice: growthAudit.advice,
      trajectory: growthAudit.trajectory,
      happinessTrigger: growthAudit.happinessTrigger,
      mentalThemes: Array.isArray(growthAudit.mentalThemes) ? growthAudit.mentalThemes.slice(0, 5) : [],
      archetype: growthAudit.archetype,
      isCalibrating: !!growthAudit.isCalibrating,
    } : null;

    const res = await fetch(`${API_BASE}/api/gemini/daily-briefing`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ 
        name, 
        goals: sanitizeGoals(goals), 
        habits: sanitizeHabits(habits), 
        recentJournal: sanitizeJournal(recentJournal), 
        lang,
        growthAudit: sanitizedAudit
      })
    });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = await res.json();
    return {
      motivation: data.motivation || "Small, consistent actions each day quietly add up to meaningful change.",
      focus: data.focus || "Daily Balance",
      tip: data.tip || "Make your next habit easy to start—even just two minutes builds momentum.",
      journalPrompt: data.journalPrompt || data.journal_prompt || "What is one moment from today you'd like to remember?",
      priorityTask: data.priorityTask || "Choose one meaningful step today and give it your full attention."
    };
  } catch (err) {
    console.error('Error generating daily briefing:', err);
    return GET_DAILY_FALLBACK(lang);
  }
};

export const generateWeeklyReview = async (
  name: string,
  habits: Habit[],
  goals: Goal[],
  recentJournal: JournalEntry[],
  weekStats: { completionRate: number; completedCount: number; scheduledCount: number },
  lang: AppLanguage,
  aiConsentGranted: boolean = false
): Promise<{
  summary: string;
  keyWin: string;
  suggestedAdjustment: string;
  upcomingFocus: string;
}> => {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE}/api/gemini/weekly-review`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ 
        name, 
        habits: sanitizeHabits(habits), 
        goals: sanitizeGoals(goals), 
        recentJournal: sanitizeJournal(recentJournal, aiConsentGranted), 
        weekStats, 
        lang 
      })
    });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = await res.json();
    return {
      summary: data.summary || "You showed up with quiet consistency this week. Small actions laid the foundation for steady calm.",
      keyWin: data.keyWin || "Staying committed to your daily routines.",
      suggestedAdjustment: data.suggestedAdjustment || "Pick one habit to keep effortless, and protect 10 minutes of quiet each evening.",
      upcomingFocus: data.upcomingFocus || "Continue building momentum with steady, unhurried steps."
    };
  } catch (err) {
    console.error('Error generating weekly review:', err);
    return {
      summary: "You showed up with quiet consistency this week. Small actions laid the foundation for steady calm.",
      keyWin: "Staying committed to your daily routines.",
      suggestedAdjustment: "Pick one habit to keep effortless, and protect 10 minutes of quiet each evening.",
      upcomingFocus: "Continue building momentum with steady, unhurried steps."
    };
  }
};

export const testApiConnection = async (): Promise<{ success: boolean; message: string }> => {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE}/api/gemini/test-connection`, { headers });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      return { success: false, message: errData.message || `Server returned ${res.status}` };
    }
    const data = await res.json();
    return { success: data.success, message: data.message || "AI Connection verified!" };
  } catch (e: any) { 
    return { success: false, message: e.message || "Network error testing connection" }; 
  }
};

export const suggestAtomicHabit = async (habitTitle: string, lang: AppLanguage): Promise<{ suggestion: string; reason: string }> => {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE}/api/gemini/atomic-habit`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ habitTitle, lang })
    });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    return await res.json();
  } catch (e) { 
    console.error('Error suggesting atomic habit:', e);
    return { suggestion: habitTitle, reason: "Consistency over intensity." }; 
  }
};

export const generateMilestonesForGoal = async (goalTitle: string, lang: AppLanguage): Promise<string[]> => {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE}/api/gemini/goal-milestones`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ goalTitle, lang })
    });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (e) { 
    console.error('Error generating milestones:', e);
    return []; 
  }
};

export const translateContent = async (title: string, content: string, lang: AppLanguage): Promise<{ title: string; content: string }> => {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE}/api/gemini/translate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ title, content, lang })
    });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    return await res.json();
  } catch (e) { 
    console.error('Error translating content:', e);
    return { title, content }; 
  }
};

export const generateEntryInsight = async (
  content: string, 
  mood: string, 
  goalTitle: string | null, 
  habitTitle: string | null, 
  imageData: string | null, 
  lang: AppLanguage
): Promise<string> => {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE}/api/gemini/entry-insight`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ content, mood, goalTitle, habitTitle, imageData: imageData || null, lang })
    });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = await res.json();
    return data.insight || "Your patterns reflect your priorities. Alignment is an ongoing practice.";
  } catch (e) { 
    console.error('Error generating entry insight:', e);
    return "Execution is the best form of reflection."; 
  }
};

/**
 * Helper to stream text content from the server-side Gemini API using SSE
 */
export const streamGeminiContent = async (
  prompt: string,
  onChunk: (text: string) => void,
  onComplete?: () => void,
  onError?: (err: any) => void
): Promise<void> => {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE}/api/gemini/generate-stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ prompt }),
    });

    if (!response.ok || !response.body) {
      throw new Error(`Failed to initiate stream: ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;
        const dataStr = trimmed.slice(5).trim();
        if (dataStr === '[DONE]') {
          onComplete?.();
          return;
        }
        try {
          const parsed = JSON.parse(dataStr);
          if (parsed.text) {
            onChunk(parsed.text);
          } else if (parsed.error) {
            onError?.(new Error(parsed.error));
            return;
          }
        } catch {
          // ignore non-json chunk
        }
      }
    }
    onComplete?.();
  } catch (err) {
    onError?.(err);
  }
};

/**
 * Helper to create a WebSocket connection to the server's Gemini Live API bridge
 */
export const connectGeminiLive = (callbacks: {
  onAudio?: (base64Audio: string) => void;
  onText?: (text: string) => void;
  onInterrupted?: () => void;
  onError?: (err: any) => void;
  onClose?: () => void;
}) => {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${protocol}//${window.location.host}/live`);

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.audio && callbacks.onAudio) callbacks.onAudio(data.audio);
      if (data.text && callbacks.onText) callbacks.onText(data.text);
      if (data.interrupted && callbacks.onInterrupted) callbacks.onInterrupted();
      if (data.error && callbacks.onError) callbacks.onError(new Error(data.error));
    } catch (err) {
      console.error('Failed to parse Live WS message:', err);
    }
  };

  ws.onerror = (err) => {
    callbacks.onError?.(err);
  };

  ws.onclose = () => {
    callbacks.onClose?.();
  };

  return {
    sendAudio: (base64Pcm16k: string) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ audio: base64Pcm16k }));
      }
    },
    sendText: (text: string) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ text }));
      }
    },
    close: () => {
      ws.close();
    },
    getReadyState: () => ws.readyState,
  };
};
