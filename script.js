const themeToggle = document.querySelector(".theme-toggle");
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)");
const savedTheme = window.localStorage.getItem("unimatch-theme");

function applyTheme(theme) {
  if (theme === "dark") {
    document.body.setAttribute("data-theme", "dark");
    themeToggle?.setAttribute("aria-pressed", "true");
  } else {
    document.body.removeAttribute("data-theme");
    themeToggle?.setAttribute("aria-pressed", "false");
  }
}

applyTheme(savedTheme || (prefersDark.matches ? "dark" : "light"));

themeToggle?.addEventListener("click", () => {
  const isDark = document.body.getAttribute("data-theme") === "dark";
  const nextTheme = isDark ? "light" : "dark";
  window.localStorage.setItem("unimatch-theme", nextTheme);
  applyTheme(nextTheme);
});

prefersDark.addEventListener("change", (event) => {
  if (!window.localStorage.getItem("unimatch-theme")) {
    applyTheme(event.matches ? "dark" : "light");
  }
});

const revealItems = document.querySelectorAll(".reveal");

const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  },
  {
    threshold: 0.2,
    rootMargin: "0px 0px -40px 0px",
  }
);

revealItems.forEach((item) => observer.observe(item));

const evaluationForm = document.querySelector("#evaluation-form");
const demoFillButton = document.querySelector("#demo-fill");

const demoApplications = [
  {
    studentName: "Mateo Silva",
    intendedMajor: "Public Policy",
    gpa: "3.74/4.0",
    language: "English",
    academics:
      "Advanced coursework in economics, history, and statistics. Student senate representative and lead researcher in civic engagement capstone.",
    essay:
      "Essay focuses on translating lived community challenges into policy design, combining debate experience with direct volunteer work in municipal youth programs.",
    extracurriculars:
      "Debate captain, youth council member, community legal aid volunteer, student newspaper editor.",
  },
  {
    studentName: "Lina Chen",
    intendedMajor: "Biomedical Engineering",
    gpa: "3.95/4.0",
    language: "English",
    academics:
      "Top marks in AP Biology, Chemistry, Calculus BC, and Physics. Independent lab internship and science fair finalist.",
    essay:
      "Essay connects family healthcare experiences with an interest in medical device design and interdisciplinary research.",
    extracurriculars:
      "Hospital volunteer, robotics systems lead, lab assistant, founded a peer science workshop for rural students.",
  },
];

function buildClientFallbackEvaluation(payload) {
  const combined =
    `${payload.academics || ""} ${payload.essay || ""} ${payload.extracurriculars || ""}`.toLowerCase();
  const gpaText = String(payload.gpa || "").trim();
  const gpaMatch = gpaText.match(/(\d+(?:\.\d+)?)/);
  const gpaValue = gpaMatch ? Number(gpaMatch[1]) : null;
  const hasLeadership = /(captain|founder|organized|lead|president)/.test(combined);
  const hasService = /(mentor|volunteer|community|service|workshop)/.test(combined);
  const hasResearch = /(research|lab|science fair|internship)/.test(combined);
  const intendedMajor = payload.intendedMajor || "the selected program";
  const studentName = payload.studentName || "Applicant";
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

  const academicBase = /(ib|ap|physics|math|science|computer|calculus)/.test(combined)
    ? 82
    : 78;
  const academic = Math.max(70, Math.min(98, academicBase + gpaBoost));
  const essay = (payload.essay || "").length > 140 ? 89 : 84;
  const extracurricular = hasLeadership ? 87 : hasService ? 84 : 80;
  const overall = Math.round(academic * 0.4 + essay * 0.3 + extracurricular * 0.3);
  const confidence = Number(
    Math.max(0.5, Math.min(0.98, 0.55 + (overall - 70) / 80 - Math.abs(academic - essay) / 200)).toFixed(2)
  );

  return {
    mode: "demo",
    studentName,
    decision: overall >= 88 ? "Recommend interview" : "Committee review",
    confidence,
    fairness: {
      status: "Fallback demo result",
      detail:
        "The live endpoint was unavailable, so a local heuristic result was generated from the submitted application content.",
    },
    scores: {
      academic,
      essay,
      extracurricular,
      overall,
    },
    summary: [
      `${studentName} appears ${overall >= 88 ? "well positioned" : "reasonably prepared"} for ${intendedMajor}${gpaValue !== null ? ` with a reported GPA of ${gpaText}` : ""}.`,
      hasResearch
        ? "The profile includes evidence of research or practical project work."
        : hasLeadership
          ? "The profile includes visible leadership and initiative beyond academics."
          : "The profile shows a balanced mix of academics and extracurricular activity.",
      hasService
        ? "Community-facing work strengthens the broader admissions narrative."
        : "The written materials provide useful context for a holistic officer review.",
    ],
    flags: [
      gpaValue !== null && gpaValue < 3.5
        ? "Confirm transcript trend and course rigor relative to the reported GPA."
        : "Confirm transcript context and grading rigor during officer review.",
      hasLeadership
        ? "Validate the scope and duration of leadership commitments."
        : "Check extracurricular depth against institutional expectations.",
    ],
  };
}

function renderEvaluation(result) {
  document.querySelector("#result-student").textContent = result.studentName;
  document.querySelector("#result-mode").textContent =
    result.mode === "live" ? "Live AI" : "Demo mode";
  document.querySelector("#score-academic").textContent = result.scores.academic;
  document.querySelector("#score-essay").textContent = result.scores.essay;
  document.querySelector("#score-extra").textContent =
    result.scores.extracurricular;
  document.querySelector("#score-overall").textContent = result.scores.overall;
  document.querySelector("#result-decision").textContent = result.decision;
  document.querySelector("#result-confidence").textContent = `Confidence: ${result.confidence}`;
  document.querySelector("#result-fairness").textContent = result.fairness.status;
  document.querySelector("#result-fairness-detail").textContent =
    result.fairness.detail;

  const summaryList = document.querySelector("#result-summary");
  const flagsList = document.querySelector("#result-flags");

  summaryList.innerHTML = "";
  flagsList.innerHTML = "";

  result.summary.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    summaryList.appendChild(li);
  });

  result.flags.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    flagsList.appendChild(li);
  });
}

function pickRandomDemo() {
  return demoApplications[Math.floor(Math.random() * demoApplications.length)];
}

demoFillButton?.addEventListener("click", () => {
  const demo = pickRandomDemo();
  Object.entries(demo).forEach(([key, value]) => {
    const field = evaluationForm?.elements.namedItem(key);
    if (field) {
      field.value = value;
    }
  });
});

evaluationForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const submitButton = evaluationForm.querySelector('button[type="submit"]');
  const formData = new FormData(evaluationForm);
  const payload = Object.fromEntries(formData.entries());

  submitButton.disabled = true;
  submitButton.textContent = "Evaluating...";

  try {
    const response = await fetch("/api/evaluate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error("Evaluation request failed");
    }

    const result = await response.json();
    renderEvaluation(result);
  } catch (error) {
    renderEvaluation(buildClientFallbackEvaluation(payload));
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Run AI Evaluation";
  }
});
