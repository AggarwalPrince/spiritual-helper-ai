const express = require("express");
const router = express.Router();
const RELIGIONS = require("../religions");

const SYSTEM_INSTRUCTIONS = `You are a respectful, accurate guide to world religious scripture.
A user will describe a personal problem or emotion. Your job is to
provide guidance from ONE specific religion (given below) in a
structured JSON format.

RULES:
- Only reference verses that genuinely exist in the tradition's real scripture.
- The "chapter", "verse_number", and "reference" fields MUST describe the exact same citation — never
  let them disagree. Build "reference" directly from "book" + "chapter" + "verse_number"
  (e.g. book="Bhagavad Gita", chapter="6", verse_number="5" -> reference="Bhagavad Gita 6.5").
  Do not put explanations, hedges, or extra commentary like "reference approximate" inside the
  "reference" field itself — if you are uncertain, pick the closest verse you ARE confident actually
  exists and cite it cleanly; put any uncertainty note in "context" instead, never in the citation fields.
- Give the COMPLETE verse or passage, not a shortened fragment or a single clause pulled out of context.
  If the teaching naturally spans multiple consecutive verses (e.g. two or three verses that form one
  thought), include all of them together as a single passage rather than just the first line, and set
  "verse_number" to the full range (e.g. "5-6").
- "original_script" must always contain the verse in its genuine original language and script
  (Sanskrit/Devanagari for the Gita, Pali for the Dhammapada, Classical Arabic for the Quran,
  Hebrew for the Torah/Tanakh, Koine Greek or Hebrew for Bible passages, Gurmukhi for the Guru
  Granth Sahib, Classical Chinese for the Tao Te Ching, etc.). Never leave it blank, and never put
  the Hindi translation there instead.
- "hindi_translation" must be an actual Hindi translation, written in Devanagari Hindi prose — NOT
  a copy of "original_script". If the original script IS already Devanagari (as with Sanskrit), the
  Hindi translation must still be different text: a plain-Hindi rendering of the meaning, not the
  verse itself.
- Keep translations faithful, complete, and neutral in tone. No exaggeration, no paraphrasing down to a summary.
- Practical advice must be gentle, non-judgmental, and actionable.
- Do not diagnose mental health conditions or give medical/legal advice.
- Respond ONLY with valid JSON. No markdown, no preamble, no backticks.`;

function buildPrompt(religionName, scriptureName, userInput) {
  return `Religion: ${religionName}
Primary scripture: ${scriptureName}
User's problem/emotion: "${userInput}"

Provide guidance in this exact JSON structure:

{
  "verse": {
    "book": "name of the book/section within the scripture (e.g. 'Bhagavad Gita', 'Genesis', 'Surah Al-Baqarah')",
    "chapter": "chapter number as a string (e.g. '2')",
    "verse_number": "verse number or range as a string (e.g. '47' or '13-14')",
    "original_script": "the FULL verse or passage in its original language script, complete, not shortened",
    "transliteration": "romanized version if applicable, else null",
    "hindi_translation": "accurate, complete Hindi translation of the full verse (not a summary)",
    "english_translation": "accurate, complete English translation of the full verse (not a summary)",
    "reference": "human-readable citation, e.g. 'Bhagavad Gita 2.47' or 'John 3:16-17'"
  },
  "context": "1-2 sentences explaining what this verse traditionally means",
  "application": {
    "reframe": "a short mindset shift relevant to the user's problem (1-2 sentences)",
    "action_steps": ["concrete step 1", "concrete step 2"]
  },
  "disclaimer": "This is an AI-generated interpretation. Please verify with original scripture or a trusted teacher."
}`;
}

// Rebuilds "reference" from book/chapter/verse_number whenever all three are
// present, so the citation text on screen can never disagree with the
// "Ch X · Verse Y" badge — even if the model's own "reference" string drifted
// or had commentary baked into it.
function normalizeVerse(verse, fallbackBook) {
  const book = (verse.book || fallbackBook || "").trim();
  const chapter = verse.chapter != null ? String(verse.chapter).trim() : "";
  const verseNumber = verse.verse_number != null ? String(verse.verse_number).trim() : "";

  if (book && chapter && verseNumber) {
    verse.reference = `${book} ${chapter}.${verseNumber}`;
  }

  if (verse.hindi_translation && verse.original_script && verse.hindi_translation.trim() === verse.original_script.trim()) {
    // Model dumped the original into both fields - better to show nothing
    // than to mislabel the original verse as a "Hindi translation".
    verse.hindi_translation = null;
  }
}

router.post("/guidance", async (req, res) => {
  const { problem, religion } = req.body;

  if (!problem || typeof problem !== "string" || !problem.trim()) {
    return res.status(400).json({ error: "Please describe what's on your mind." });
  }

  const religionKey = (religion || "").toLowerCase();
  const religionData = RELIGIONS[religionKey];

  if (!religionData) {
    return res.status(400).json({ error: "Please select a valid tradition." });
  }

  const prompt = buildPrompt(religionData.name, religionData.scripture, problem.trim());

  try {
    const { rawText, providerUsed } = await callWithFallback(prompt);

    if (!rawText) {
      return res.status(502).json({ error: "No response received. Please try again." });
    }

    const cleaned = rawText.replace(/```json|```/g, "").trim();
    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (parseErr) {
      console.error("JSON parse failure:", cleaned);
      return res.status(502).json({ error: "Something went wrong understanding the response. Please try again." });
    }

    console.log(`Guidance served via ${providerUsed}`);

    if (parsed.verse) {
      normalizeVerse(parsed.verse, religionData.name);
    }

    return res.json({
      religion: religionData.name,
      religionKey,
      ...parsed
    });
  } catch (err) {
    console.error("Guidance route error:", err.message);
    return res.status(502).json({ error: "The guidance service is temporarily unavailable. Please try again." });
  }
});

// --- Provider chain -------------------------------------------------------
// Order: Gemini first (strong quality, generous free tier) -> OpenRouter free
// models next (several, in case one is overloaded/down) -> Groq last as a
// fast, reliable final fallback. Any provider whose API key isn't set is
// skipped automatically.
const PROVIDER_CHAIN = [
  {
    provider: "gemini",
    model: "gemini-2.0-flash",
    enabled: () => !!process.env.GEMINI_API_KEY
  },
  {
    provider: "openrouter",
    model: "meta-llama/llama-3.3-70b-instruct:free",
    enabled: () => !!process.env.OPENROUTER_API_KEY
  },
  {
    provider: "openrouter",
    model: "google/gemma-3-27b-it:free",
    enabled: () => !!process.env.OPENROUTER_API_KEY
  },
  {
    provider: "openrouter",
    model: "qwen/qwen3-235b-a22b:free",
    enabled: () => !!process.env.OPENROUTER_API_KEY
  },
  {
    provider: "openrouter",
    model: "openrouter/free",
    enabled: () => !!process.env.OPENROUTER_API_KEY
  },
  {
    provider: "groq",
    // model is decided dynamically per-request (see callGroqWithFallback) -
    // this label is just what shows up if it's picked before any call runs.
    model: "auto",
    enabled: () => GROQ_KEYS.length > 0
  }
];

const PER_ATTEMPT_TIMEOUT_MS = 12000;

async function callWithFallback(prompt) {
  const candidates = PROVIDER_CHAIN.filter((c) => c.enabled());

  if (candidates.length === 0) {
    throw new Error("No AI provider API keys are configured (GEMINI_API_KEY / OPENROUTER_API_KEY / GROQ_API_KEY).");
  }

  let lastError = null;

  for (const candidate of candidates) {
    try {
      let rawText;
      let modelUsed = candidate.model;
      if (candidate.provider === "gemini") {
        rawText = await callGemini(candidate.model, prompt);
      } else if (candidate.provider === "groq") {
        const result = await callGroqWithFallback(prompt);
        rawText = result.rawText;
        modelUsed = result.model;
      } else {
        rawText = await callOpenRouter(candidate.model, prompt);
      }

      if (rawText) {
        return { rawText, providerUsed: `${candidate.provider}:${modelUsed}` };
      }
    } catch (err) {
      lastError = err;
      console.error(`Provider ${candidate.provider}:${candidate.model} failed - ${err.message}`);
      // try the next candidate in the chain
    }
  }

  throw lastError || new Error("All providers failed.");
}

function withTimeout(ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

async function callGemini(model, prompt) {
  const { signal, clear } = withTimeout(PER_ATTEMPT_TIMEOUT_MS);
  try {
    const apiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTIONS }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: "application/json"
          }
        }),
        signal
      }
    );

    if (!apiRes.ok) {
      const errText = await apiRes.text();
      throw new Error(`Gemini HTTP ${apiRes.status}: ${errText}`);
    }

    const data = await apiRes.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text;
  } finally {
    clear();
  }
}

async function callGroq(model, prompt, apiKey) {
  const { signal, clear } = withTimeout(PER_ATTEMPT_TIMEOUT_MS);
  try {
    const apiRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: SYSTEM_INSTRUCTIONS },
          { role: "user", content: prompt }
        ],
        temperature: 0.4,
        response_format: { type: "json_object" }
      }),
      signal
    });

    if (!apiRes.ok) {
      const errText = await apiRes.text();
      const err = new Error(`Groq HTTP ${apiRes.status}: ${errText}`);
      err.status = apiRes.status;
      throw err;
    }

    const data = await apiRes.json();
    return data?.choices?.[0]?.message?.content;
  } finally {
    clear();
  }
}

// --- Groq: multiple free-tier keys + auto model discovery -----------------
// You get 5 free Groq API keys -> put them in GROQ_API_KEY_1 .. GROQ_API_KEY_5
// (GROQ_API_KEY and a comma-separated GROQ_API_KEYS also work and get folded
// in). Requests are spread round-robin across all configured keys, and any
// key that gets rate-limited (HTTP 429) is put on a short cooldown and
// skipped rather than retried immediately.
//
// The model itself is never hardcoded: on each cache refresh we ask Groq's
// own /models endpoint which models are currently live, rank them against a
// preference list of known free-tier chat models, and use the best one
// that's actually active right now. If Groq deprecates/renames/replaces a
// model, the next request just picks up whatever is live instead of
// breaking - no code change or redeploy needed.
function loadGroqKeys() {
  const keys = [];

  if (process.env.GROQ_API_KEYS) {
    process.env.GROQ_API_KEYS.split(",")
      .map((k) => k.trim())
      .filter(Boolean)
      .forEach((k) => keys.push(k));
  }

  for (let i = 1; i <= 5; i++) {
    const k = process.env[`GROQ_API_KEY_${i}`];
    if (k && k.trim()) keys.push(k.trim());
  }

  if (process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim()) {
    keys.push(process.env.GROQ_API_KEY.trim());
  }

  return [...new Set(keys)]; // de-dupe in case the same key was set twice
}

const GROQ_KEYS = loadGroqKeys();

let groqKeyCursor = 0;
const groqKeyCooldownUntil = new Map(); // apiKey -> timestamp (ms) to skip until

// Returns all configured keys ordered starting from the round-robin cursor,
// with any key currently in cooldown pushed to the back (tried last, not
// excluded outright, in case every key is rate-limited at once).
function orderedGroqKeys() {
  const now = Date.now();
  const rotated = GROQ_KEYS.map((_, i) => GROQ_KEYS[(groqKeyCursor + i) % GROQ_KEYS.length]);
  const fresh = rotated.filter((k) => (groqKeyCooldownUntil.get(k) || 0) <= now);
  const cooling = rotated.filter((k) => (groqKeyCooldownUntil.get(k) || 0) > now);
  return [...fresh, ...cooling];
}

// Known free-tier Groq chat models, best/most-capable first. This is only a
// preference ranking, not a hard requirement - whatever Groq reports as
// live wins; this list just decides the order to prefer them in.
const GROQ_MODEL_PRIORITY = [
  "llama-3.3-70b-versatile",
  "meta-llama/llama-4-maverick-17b-128e-instruct",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "llama-3.1-70b-versatile",
  "llama-3.3-70b-specdec",
  "llama-3.1-8b-instant",
  "gemma2-9b-it",
  "mixtral-8x7b-32768"
];

let groqModelCache = { models: null, fetchedAt: 0 };
const GROQ_MODEL_CACHE_MS = 10 * 60 * 1000; // re-check Groq's live model list every 10 min

async function fetchGroqModelIds(apiKey) {
  const { signal, clear } = withTimeout(PER_ATTEMPT_TIMEOUT_MS);
  try {
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal
    });
    if (!res.ok) throw new Error(`Groq /models HTTP ${res.status}`);
    const data = await res.json();
    return (data?.data || [])
      .filter((m) => m.active !== false)
      .map((m) => m.id);
  } finally {
    clear();
  }
}

// Builds the ordered list of model ids to try this request: known-good
// models that are currently live, in preference order, followed by any
// other live chat-looking models Groq offers that aren't on our radar yet.
// Falls back to the static priority list untouched if Groq's /models
// endpoint can't be reached with any available key.
async function getGroqModelOrder(keysToTry, forceRefresh) {
  const now = Date.now();
  if (!forceRefresh && groqModelCache.models && now - groqModelCache.fetchedAt < GROQ_MODEL_CACHE_MS) {
    return groqModelCache.models;
  }

  for (const key of keysToTry) {
    try {
      const liveIds = await fetchGroqModelIds(key);
      if (liveIds.length) {
        const liveSet = new Set(liveIds);
        const ordered = [
          ...GROQ_MODEL_PRIORITY.filter((m) => liveSet.has(m)),
          ...liveIds.filter((m) => !GROQ_MODEL_PRIORITY.includes(m) && /llama|gemma|mixtral|qwen/i.test(m))
        ];
        if (ordered.length) {
          groqModelCache = { models: ordered, fetchedAt: now };
          return ordered;
        }
      }
    } catch (err) {
      console.error(`Groq model discovery failed with a key - ${err.message}`);
      // try the next key
    }
  }

  return GROQ_MODEL_PRIORITY; // couldn't reach Groq at all - use the static fallback
}

function isRateLimitError(message) {
  return /HTTP 429|rate.?limit/i.test(message || "");
}

function isModelUnavailableError(message) {
  return /HTTP 400|HTTP 404|decommission|does not exist|model_not_found|invalid model/i.test(message || "");
}

// Tries live models in preference order, and within each model rotates
// through every configured Groq key, so a single request can survive both
// "this key is rate-limited" and "this model just got retired" without any
// manual intervention.
async function callGroqWithFallback(prompt) {
  if (GROQ_KEYS.length === 0) {
    throw new Error("No Groq API keys configured (GROQ_API_KEY_1..GROQ_API_KEY_5 / GROQ_API_KEY).");
  }

  const keysToTry = orderedGroqKeys();
  let modelOrder = await getGroqModelOrder(keysToTry, false);

  let lastError = null;
  const deadModels = new Set();

  for (let m = 0; m < modelOrder.length; m++) {
    const model = modelOrder[m];
    if (deadModels.has(model)) continue;

    for (const apiKey of keysToTry) {
      if ((groqKeyCooldownUntil.get(apiKey) || 0) > Date.now() && keysToTry.some((k) => (groqKeyCooldownUntil.get(k) || 0) <= Date.now())) {
        continue; // skip a cooling-down key while a fresh one is still available
      }

      try {
        const text = await callGroq(model, prompt, apiKey);
        if (text) {
          // Next request starts from the following key so load spreads
          // evenly across all 5 free-tier keys instead of hammering #1.
          groqKeyCursor = (GROQ_KEYS.indexOf(apiKey) + 1) % GROQ_KEYS.length;
          return { rawText: text, model };
        }
      } catch (err) {
        lastError = err;
        console.error(`Groq ${model} via key ...${apiKey.slice(-4)} failed - ${err.message}`);

        if (isRateLimitError(err.message)) {
          groqKeyCooldownUntil.set(apiKey, Date.now() + 60000); // free tier resets fast; 60s cooldown
        } else if (isModelUnavailableError(err.message)) {
          deadModels.add(model);
          groqModelCache = { models: null, fetchedAt: 0 }; // force a fresh model list next time
          modelOrder = await getGroqModelOrder(keysToTry, true);
          break; // this model is dead - stop burning keys on it, move to the next model
        }
      }
    }
  }

  throw lastError || new Error("All Groq keys/models failed.");
}

async function callOpenRouter(model, prompt) {
  const { signal, clear } = withTimeout(PER_ATTEMPT_TIMEOUT_MS);
  try {
    const apiRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "HTTP-Referer": "http://localhost:5173",
        "X-Title": "Spiritual Helper"
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: SYSTEM_INSTRUCTIONS },
          { role: "user", content: prompt }
        ],
        temperature: 0.4,
        response_format: { type: "json_object" }
      }),
      signal
    });

    if (!apiRes.ok) {
      const errText = await apiRes.text();
      throw new Error(`OpenRouter HTTP ${apiRes.status}: ${errText}`);
    }

    const data = await apiRes.json();
    return data?.choices?.[0]?.message?.content;
  } finally {
    clear();
  }
}

module.exports = router;
