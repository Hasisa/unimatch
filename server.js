const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");

function loadDotEnv() {
  const envPath = path.join(__dirname, ".env");

  if (!fs.existsSync(envPath)) {
    return;
  }

  const raw = fs.readFileSync(envPath, "utf8");

  raw.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      return;
    }

    const separatorIndex = trimmed.indexOf("=");

    if (separatorIndex === -1) {
      return;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim().replace(/^['"]|['"]$/g, "");

    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  });
}

loadDotEnv();

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";
const ROOT = __dirname;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_MODEL =
  process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";

    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 1_000_000) {
        reject(new Error("Request body too large"));
        req.destroy();
      }
    });

    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function buildDemoEvaluation(application) {
  const essayText = application.essay || "";
  const academicsText = application.academics || "";
  const extracurricularsText = application.extracurriculars || "";
  const combined = `${essayText} ${academicsText} ${extracurricularsText}`.toLowerCase();
  const gpaText = String(application.gpa || "").trim();
  const gpaMatch = gpaText.match(/(\d+(?:\.\d+)?)/);
  const gpaValue = gpaMatch ? Number(gpaMatch[1]) : null;

  const leadershipBoost = /(captain|founder|organized|lead|president)/.test(combined)
    ? 4
    : 0;
  const serviceBoost = /(mentor|volunteer|community|service)/.test(combined)
    ? 3
    : 0;
  const rigorBoost = /(ib|ap|physics|math|research|science|computer)/.test(combined)
    ? 4
    : 0;
  const gpaBoost =
    gpaValue === null
      ? 0
      : gpaValue >= 3.9
        ? 8
        : gpaValue >= 3.7
          ? 6
          : gpaValue >= 3.5
            ? 4
            : gpaValue >= 3.2
              ? 2
              : -2;

  const academicScore = Math.max(70, Math.min(98, 78 + rigorBoost + gpaBoost));
  const essayScore = Math.min(97, 84 + serviceBoost + (essayText.length > 180 ? 3 : 0));
  const extracurricularScore = Math.min(95, 80 + leadershipBoost + serviceBoost);
  const overallScore = Math.round(
    academicScore * 0.4 + essayScore * 0.3 + extracurricularScore * 0.3
  );
  const intendedMajor = application.intendedMajor || "Undeclared";
  const studentName = application.studentName || "Applicant";
  const hasResearch = /(research|lab|science fair|internship)/.test(combined);
  const hasLeadership = /(captain|founder|organized|lead|president)/.test(combined);
  const hasService = /(mentor|volunteer|community|service|workshop)/.test(combined);
  const hasInternationalContext = /(ib|international|equivalency|curriculum)/.test(
    combined
  );

  const confidence = calculateConfidence({
    academic: academicScore,
    essay: essayScore,
    extracurricular: extracurricularScore,
    overall: overallScore,
  });

  const summary = [
    `Academic profile for ${studentName} shows ${academicScore >= 90 ? "excellent" : academicScore >= 84 ? "strong" : "developing"} readiness for ${intendedMajor}${gpaValue !== null ? `, supported by a reported GPA of ${gpaText}` : ""}.`,
    hasResearch
      ? "Application materials show evidence of research or hands-on project exposure."
      : hasLeadership
        ? "Application materials show meaningful initiative and leadership outside the classroom."
        : "Application materials show steady engagement beyond core academics.",
    hasService
      ? "Essay and activities suggest mission alignment through community-facing impact."
      : "Essay and activities suggest a thoughtful fit with institutional values and student potential.",
  ];

  const flags = [
    hasInternationalContext
      ? "Officer should confirm curriculum equivalency and grading context."
      : gpaValue !== null && gpaValue < 3.5
        ? "Officer should review transcript trend and course rigor alongside the reported GPA."
        : "Officer should confirm school-specific grading rigor and transcript context.",
    extracurricularScore >= 86
      ? "Validate depth and duration of the strongest extracurricular commitments."
      : "Review extracurricular consistency alongside academic trajectory before final committee discussion.",
  ];

  return {
    mode: "demo",
    studentName,
    intendedMajor,
    decision: overallScore >= 88 ? "Recommend interview" : "Committee review",
    confidence,
    fairness: {
      status: "No high-risk fairness flags",
      detail:
        "Context signals were used for holistic review support and not as exclusionary factors.",
    },
    scores: {
      academic: academicScore,
      essay: essayScore,
      extracurricular: extracurricularScore,
      overall: overallScore,
    },
    summary,
    flags,
  };
}

function calculateConfidence(scores) {
  const average =
    (scores.academic + scores.essay + scores.extracurricular + scores.overall) / 4;
  const spread =
    Math.max(scores.academic, scores.essay, scores.extracurricular) -
    Math.min(scores.academic, scores.essay, scores.extracurricular);
  const normalized = 0.55 + (average - 70) / 80 - spread / 200;

  return Number(Math.max(0.5, Math.min(0.98, normalized)).toFixed(2));
}

function normalizeConfidence(value, scores) {
  if (typeof value === "number" && Number.isFinite(value)) {
    if (value > 1) {
      return Number(Math.max(0.5, Math.min(0.98, value / 100)).toFixed(2));
    }

    if (value >= 0 && value <= 1) {
      return Number(value.toFixed(2));
    }
  }

  return calculateConfidence(scores);
}

function buildPrompt(application) {
  return `
You are an AI admissions assistant for universities.
Analyze the following student application and return JSON only.

Required JSON shape:
{
  "studentName": string,
  "intendedMajor": string,
  "decision": string,
  "confidence": number,
  "fairness": {
    "status": string,
    "detail": string
  },
  "scores": {
    "academic": number,
    "essay": number,
    "extracurricular": number,
    "overall": number
  },
  "summary": string[],
  "flags": string[]
}

Rules:
- Scores must be integers from 0 to 100.
- "summary" should contain exactly 3 bullets.
- "flags" should contain 2 short officer-review bullets.
- Keep the tone professional and decision-support oriented.
- The system supports officers and must not claim final admission authority.

Application:
Student name: ${application.studentName}
Intended major: ${application.intendedMajor}
GPA: ${application.gpa}
Language: ${application.language}
Academic record: ${application.academics}
Essay summary: ${application.essay}
Extracurricular activities: ${application.extracurriculars}
`.trim();
}

async function evaluateWithOpenRouter(application) {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "http://localhost:3000",
      "X-Title": "UniMatch MVP",
    },
    body: JSON.stringify({
      model: OPENROUTER_MODEL,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You produce structured, concise admissions decision-support JSON.",
        },
        {
          role: "user",
          content: buildPrompt(application),
        },
      ],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`OpenRouter error ${response.status}: ${text}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("OpenRouter response did not contain message content");
  }

  const parsed = JSON.parse(content);
  const normalizedScores = {
    academic: Number(parsed.scores?.academic),
    essay: Number(parsed.scores?.essay),
    extracurricular: Number(parsed.scores?.extracurricular),
    overall: Number(parsed.scores?.overall),
  };

  return {
    mode: "live",
    studentName: parsed.studentName || application.studentName,
    intendedMajor: parsed.intendedMajor || application.intendedMajor,
    decision: parsed.decision,
    confidence: normalizeConfidence(parsed.confidence, normalizedScores),
    fairness: parsed.fairness,
    scores: normalizedScores,
    summary: parsed.summary,
    flags: parsed.flags,
  };
}

function serveStaticFile(req, res, pathname) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.join(ROOT, path.normalize(safePath));

  if (!filePath.startsWith(ROOT)) {
    sendJson(res, 403, { error: "Forbidden" });
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      sendJson(res, 404, { error: "Not found" });
      return;
    }

    const ext = path.extname(filePath);
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === "POST" && url.pathname === "/api/evaluate") {
    try {
      const rawBody = await readRequestBody(req);
      const application = JSON.parse(rawBody);

      if (
        !application.studentName ||
        !application.intendedMajor ||
        !application.academics ||
        !application.essay ||
        !application.extracurriculars
      ) {
        sendJson(res, 400, { error: "Missing required application fields" });
        return;
      }

      const result = OPENROUTER_API_KEY
        ? await evaluateWithOpenRouter(application)
        : buildDemoEvaluation(application);

      sendJson(res, 200, result);
    } catch (error) {
      sendJson(res, 500, {
        error: "Evaluation failed",
        detail: error.message,
      });
    }
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      liveModeConfigured: Boolean(OPENROUTER_API_KEY),
      model: OPENROUTER_MODEL,
    });
    return;
  }

  if (req.method === "GET") {
    serveStaticFile(req, res, url.pathname);
    return;
  }

  sendJson(res, 405, { error: "Method not allowed" });
});

server.listen(PORT, HOST, () => {
  console.log(`UniMatch server running at http://${HOST}:${PORT}`);
});
