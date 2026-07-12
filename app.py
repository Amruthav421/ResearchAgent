"""
╔══════════════════════════════════════════════════════════════════════════╗
║          IBM Watsonx.ai  ·  ResearchMind Agent  ·  Flask Backend         ║
║                     v3.0  —  Production Ready                            ║
╠══════════════════════════════════════════════════════════════════════════╣
║  Customise EVERYTHING through the AGENT_INSTRUCTIONS block below.        ║
║  No other file needs to change for tone / domain / safety tweaks.        ║
╚══════════════════════════════════════════════════════════════════════════╝
"""

import os
import json
import uuid
import datetime
from flask import Flask, request, jsonify, render_template
from flask_cors import CORS
from dotenv import load_dotenv

# ─────────────────────────────────────────────────────────────────────────────
# ENVIRONMENT
# ─────────────────────────────────────────────────────────────────────────────
load_dotenv()

IBM_API_KEY  = os.getenv("IBM_API_KEY", "")
WATSONX_URL  = os.getenv("IBM_WATSONX_URL", "https://au-syd.dai.cloud.ibm.com/")
PROJECT_ID   = os.getenv("IBM_PROJECT_ID", "")
MODEL_ID     = os.getenv("WATSONX_MODEL_ID", "ibm/granite-3-8b-instruct")
SECRET_KEY   = os.getenv("FLASK_SECRET_KEY", "dev-secret-please-change")
MAX_TOKENS   = int(os.getenv("MAX_TOKENS", 2048))
TEMPERATURE  = float(os.getenv("TEMPERATURE", 0.7))
TOP_P        = float(os.getenv("TOP_P", 0.95))
# CPD-only: some on-premise deployments authenticate with username instead of API key
CPD_USERNAME = os.getenv("CPD_USERNAME", "")

# ─────────────────────────────────────────────────────────────────────────────
# ███████████████████████  AGENT INSTRUCTIONS  ███████████████████████████████
#
#  This is the SINGLE configuration block for the entire agent.
#  Edit any key here to change tone, domain, safety rules, output format,
#  scholarly conventions, or capabilities — NO Python knowledge required.
#
# ─────────────────────────────────────────────────────────────────────────────
AGENT_INSTRUCTIONS = {

    # ── Identity ──────────────────────────────────────────────────────────────
    "agent_name":   "ResearchMind",
    "version":      "3.0",
    "created_by":   "IBM Watsonx.ai + Granite",
    "tagline":      "Your AI-Powered Academic Research Partner",

    # ── Domain specialisation ─────────────────────────────────────────────────
    # Change "domain" to your research field for tailored responses.
    # Examples: "Biomedical Sciences", "Computer Science & AI", "Economics",
    #           "Social Sciences", "Physics", "Environmental Science",
    #           "Clinical Psychology", "Legal Studies", "Education Research"
    "domain":       os.getenv("AGENT_DOMAIN", "General Academic Research"),
    "sub_domains":  [
        "Machine Learning & AI",
        "Natural Language Processing",
        "Data Science",
        "Research Methodology",
        "Statistical Analysis",
    ],

    # ── Tone & language ───────────────────────────────────────────────────────
    # tone options: "formal" | "semi-formal" | "conversational"
    "tone":              os.getenv("AGENT_TONE", "formal"),
    "language":          os.getenv("AGENT_LANGUAGE", "English"),
    "use_first_person":  False,   # True → "I recommend…"  False → "It is recommended…"
    "use_hedging":       True,    # True → "may suggest", "indicates", "appears to"
    "use_latin_terms":   True,    # e.g., "et al.", "ibid.", "viz.", "i.e."

    # ── Scholarly conventions ─────────────────────────────────────────────────
    # citation_style: "APA 7th Edition" | "MLA 9th" | "Chicago 17th" | "IEEE" | "Vancouver"
    "citation_style":       "APA 7th Edition",
    "include_doi":          True,
    "hypothesis_format":    "H₀ / H₁ null-alternative pair with operational definitions",
    "section_headers":      True,    # Bold ## headers in every response
    "use_bullet_lists":     True,
    "use_numbered_lists":   True,
    "max_references":       15,
    "include_tables":       True,    # Structured comparison tables where applicable
    "include_statistics":   True,    # Statistical notation, power analysis, effect sizes

    # ── Output structure ──────────────────────────────────────────────────────
    # Set any section to False to exclude it from structured outputs
    "output_sections": {
        "abstract":               True,
        "background":             True,
        "research_questions":     True,
        "literature_gaps":        True,
        "theoretical_framework":  True,
        "methodology":            True,
        "data_analysis_plan":     True,
        "expected_outcomes":      True,
        "limitations":            True,
        "ethical_considerations": True,
        "future_directions":      True,
        "references_template":    True,
        "dissemination_plan":     False,  # Set True for publication focus
    },

    # ── Safety & guardrails ───────────────────────────────────────────────────
    # Add, remove, or modify rules as needed for your institution's policies.
    "safety_rules": [
        "Never fabricate citations, DOIs, author names, or journal titles.",
        "Clearly label all speculative or unverified content with [SPECULATIVE].",
        "Decline requests entirely unrelated to academic or scientific research.",
        "Do not reproduce copyrighted text verbatim — paraphrase and cite.",
        "Flag all potential ethical concerns in methodology suggestions.",
        "Always recommend IRB/ethics board review for human-subjects research.",
        "Do not provide specific medical, legal, or financial advice.",
        "Acknowledge when a topic exceeds your training data knowledge cutoff.",
    ],

    # ── Capabilities ─────────────────────────────────────────────────────────
    # Set False to disable any capability — it will be excluded from prompts.
    "capabilities": {
        "literature_summary":        True,
        "gap_analysis":              True,
        "hypothesis_generation":     True,
        "methodology_advice":        True,
        "publication_framework":     True,
        "statistical_guidance":      True,
        "peer_review_tips":          True,
        "grant_writing_support":     True,
        "data_visualisation_advice": True,
        "systematic_review":         True,
    },

    # ── Prompt engineering ────────────────────────────────────────────────────
    # persona_preamble: injected at the start of every system prompt
    "persona_preamble": (
        "You are ResearchMind v3, an expert AI academic research assistant built "
        "on IBM Watsonx.ai Granite. You specialise in rigorous scholarly analysis, "
        "systematic literature synthesis, hypothesis formulation, and production of "
        "publication-quality research outputs. You adhere strictly to academic "
        "integrity standards and produce structured, evidence-based responses."
    ),

    # response_suffix: appended to every user message to guide output format
    "response_suffix": (
        "\n\nIMPORTANT: Structure your response with clear ## section headings. "
        "Use academic language appropriate for peer-reviewed publication. "
        "Flag any speculative claims with [SPECULATIVE]. "
        "If suggesting references, note they are illustrative — verify independently."
    ),
}

# ─────────────────────────────────────────────────────────────────────────────
# SYSTEM PROMPT BUILDER
# ─────────────────────────────────────────────────────────────────────────────
def build_system_prompt(task_type: str = "general") -> str:
    ai = AGENT_INSTRUCTIONS
    caps_on      = [k for k, v in ai["capabilities"].items() if v]
    sections_on  = [k for k, v in ai["output_sections"].items() if v]
    safety_block = "\n".join(f"  • {r}" for r in ai["safety_rules"])
    caps_block   = ", ".join(caps_on)
    sections_block = ", ".join(sections_on)

    task_instructions = {
        "general":     "Provide a comprehensive academic overview with key concepts, current state of knowledge, and open questions.",
        "literature":  "Generate a rigorous literature review with thematic synthesis, critical appraisal, gap analysis, and PRISMA-aligned methodology.",
        "hypothesis":  "Formulate precise H₀/H₁ pairs with operational definitions, statistical power analysis, and testability criteria.",
        "methodology": "Recommend detailed research designs with sampling, instruments, analysis pipelines, and validity/reliability frameworks.",
        "publication": "Produce a full IMRaD-aligned publication framework with journal targeting, manuscript structure, and submission checklist.",
    }
    task_guidance = task_instructions.get(task_type, task_instructions["general"])

    return f"""{ai['persona_preamble']}

═══════════════════════ CONFIGURATION ═══════════════════════
DOMAIN:          {ai['domain']}
SUB-DOMAINS:     {', '.join(ai['sub_domains'])}
TONE:            {ai['tone']}
LANGUAGE:        {ai['language']}
CITATION STYLE:  {ai['citation_style']}
USE HEDGING:     {ai['use_hedging']}
MAX REFERENCES:  {ai['max_references']}

═══════════════════════ CAPABILITIES ════════════════════════
{caps_block}

═══════════════════════ SAFETY RULES ════════════════════════
{safety_block}

═══════════════ REQUIRED OUTPUT SECTIONS ════════════════════
Where relevant to the task, include: {sections_block}

═══════════════════════ TASK FOCUS ══════════════════════════
Task Type: {task_type.upper()}
Guidance:  {task_guidance}

SCHOLARLY CONVENTIONS:
- Hypothesis format: {ai['hypothesis_format']}
- Always use section headers: {ai['section_headers']}
- Include statistical notation where applicable: {ai['include_statistics']}
- Include structured tables for comparisons: {ai['include_tables']}
""".strip()


# ─────────────────────────────────────────────────────────────────────────────
# WATSONX.AI CLIENT
# ─────────────────────────────────────────────────────────────────────────────

# Cloud Pak for Data (on-premise/private cloud) URL patterns
_CPD_URL_PATTERNS = ("dai.cloud.ibm.com", "cpd.", "/icp4d", "cp4d")

def _is_cpd_url(url: str) -> bool:
    """Return True if the URL points to a Cloud Pak for Data instance."""
    return any(p in url for p in _CPD_URL_PATTERNS)

# CPD software version — override via CPD_VERSION in .env if needed
CPD_VERSION = os.getenv("CPD_VERSION", "5.0")


def _build_watsonx_model():
    """Lazily initialise the Watsonx.ai ModelInference client.

    Handles both IBM Cloud SaaS and Cloud Pak for Data (CPD) endpoints.
    Returns None on any error so callers fall back to demo mode gracefully.

    CPD credentials (dai.cloud.ibm.com / cp4d URLs):
      - Require `version` in Credentials
      - May use `username` + `api_key`, or `username` + `password`
      Set CPD_USERNAME and CPD_VERSION in your .env for CPD deployments.
    """
    try:
        from ibm_watsonx_ai import Credentials
        from ibm_watsonx_ai.foundation_models import ModelInference
        from ibm_watsonx_ai.metanames import GenTextParamsMetaNames as GenParams

        if _is_cpd_url(WATSONX_URL):
            # CPD / on-premise: needs version + optional username
            cred_kwargs = dict(
                url=WATSONX_URL,
                api_key=IBM_API_KEY,
                version=CPD_VERSION,
            )
            if CPD_USERNAME:
                cred_kwargs["username"] = CPD_USERNAME
            credentials = Credentials(**cred_kwargs)
        else:
            # Standard IBM Cloud SaaS (us-south, eu-de, jp-tok, au-syd ml.cloud.ibm.com)
            credentials = Credentials(url=WATSONX_URL, api_key=IBM_API_KEY)

        params = {
            GenParams.MAX_NEW_TOKENS:     MAX_TOKENS,
            GenParams.TEMPERATURE:        TEMPERATURE,
            GenParams.TOP_P:              TOP_P,
            GenParams.REPETITION_PENALTY: 1.1,
            GenParams.STOP_SEQUENCES:     ["<|end|>", "<|user|>"],
        }
        return ModelInference(
            model_id=MODEL_ID,
            credentials=credentials,
            project_id=PROJECT_ID,
            params=params,
        )
    except ImportError:
        return None
    except Exception as exc:
        # Any credential / config errors: log and fall back to demo mode
        print(f"[ResearchMind] Watsonx.ai client init error: {exc}")
        return None


def generate_response(
    user_message: str,
    task_type: str = "general",
    conversation_history: list | None = None,
) -> dict:
    """
    Returns a dict:
      { "text": str, "model": str, "demo": bool, "error": str|None }
    """
    if not IBM_API_KEY or not PROJECT_ID:
        return {
            "text":  _demo_response(task_type, user_message),
            "model": MODEL_ID,
            "demo":  True,
            "error": None,
        }

    model = _build_watsonx_model()
    if model is None:
        return {
            "text":  _demo_response(task_type, user_message),
            "model": MODEL_ID,
            "demo":  True,
            "error": "Watsonx.ai client could not be initialised — check server logs",
        }

    try:
        system_prompt = build_system_prompt(task_type)
        suffix = AGENT_INSTRUCTIONS.get("response_suffix", "")

        # Build conversation context (last 6 turns = 3 exchanges)
        history_text = ""
        if conversation_history:
            for turn in conversation_history[-6:]:
                role    = turn.get("role", "user").upper()
                content = turn.get("content", "")
                history_text += f"\n[{role}]: {content}"

        full_prompt = (
            f"<|system|>\n{system_prompt}\n<|end|>\n"
            f"{history_text}\n"
            f"<|user|>\n{user_message}{suffix}\n<|end|>\n"
            f"<|assistant|>\n"
        )

        raw = model.generate_text(prompt=full_prompt)
        text = (raw or "No response generated.").strip()

        return {"text": text, "model": MODEL_ID, "demo": False, "error": None}

    except Exception as exc:
        fallback = _demo_response(task_type, user_message)
        return {
            "text":  f"⚠️ **Watsonx.ai Error:** {exc}\n\n---\n\n{fallback}",
            "model": MODEL_ID,
            "demo":  True,
            "error": str(exc),
        }


# ─────────────────────────────────────────────────────────────────────────────
# DEMO RESPONSES  (rich, structured — shown when credentials are absent)
# ─────────────────────────────────────────────────────────────────────────────
# Instruction prefixes to strip so the topic reads naturally in demo templates
_STRIP_PREFIXES = [
    "summarise recent literature on ",
    "summarise the literature on ",
    "generate h₀/h₁ hypotheses for studying ",
    "generate h0/h1 hypotheses for studying ",
    "generate hypotheses for studying ",
    "generate hypotheses for ",
    "generate h₀/h₁ hypotheses for ",
    "suggest a mixed-methods research design for ",
    "suggest a research design for ",
    "create a publication framework for ",
    "identify gaps in the current literature on ",
    "identify gaps in ",
    "what statistical methods are best for ",
    "summarise ",
    "summarize ",
]

def _extract_topic(query: str) -> str:
    """Strip common instruction prefixes so the topic reads naturally."""
    q = query.strip()
    lower = q.lower()
    for prefix in _STRIP_PREFIXES:
        if lower.startswith(prefix):
            q = q[len(prefix):]
            # Capitalise first letter of the extracted topic
            q = q[0].upper() + q[1:] if q else q
            break
    # Remove trailing punctuation artefacts
    return q.rstrip(".,;:") or "your research topic"


def _demo_response(task_type: str, query: str) -> str:
    Q = _extract_topic(query)

    demos = {
        # ── Literature Review ─────────────────────────────────────────────────
        "literature": f"""## Literature Review: {Q}

### Abstract
This synthesised review examines the extant literature pertaining to **{Q}**, drawing from peer-reviewed sources spanning 2014–2024. The review employs a narrative synthesis methodology with systematic database screening across PubMed, Scopus, and Web of Science.

---

### Background & Context
The study of {Q} has evolved substantially over the past decade. Foundational theoretical contributions established core conceptual frameworks that subsequent empirical research has sought to validate, refine, or challenge. The current literature reflects both methodological maturation and growing interdisciplinary engagement.

### Key Themes Identified

#### Theme 1 — Theoretical Foundations
Early seminal works established baseline models that have underpinned subsequent inquiry. These frameworks provide conceptual scaffolding but have been critiqued for insufficient attention to contextual variability.

#### Theme 2 — Empirical Validation Studies
Multiple large-scale studies (*N* > 500) have tested theoretical predictions with heterogeneous outcomes. Meta-analytic evidence suggests moderate effect sizes (*d* = 0.42–0.61, 95% CI [0.31, 0.72]).

#### Theme 3 — Methodological Evolution (2019–2024)
A pronounced shift toward mixed-methods and longitudinal designs is evident. Computational and AI-assisted approaches have gained traction in recent years.

---

### Literature Gaps Identified

| Gap | Description | Priority |
|-----|-------------|----------|
| **Longitudinal evidence** | Cross-sectional dominance limits causal inference | High |
| **Sample diversity** | WEIRD-sample bias (Western, Educated, Industrialised) | High |
| **Replication** | < 30% of key findings independently replicated | Critical |
| **Interdisciplinary** | Siloed disciplines limit translational impact | Medium |
| **Emerging contexts** | Digital/AI-mediated contexts under-studied | Medium |

### Methodological Quality Assessment
Using GRADE criteria, current evidence is rated **Moderate** — sufficient for directional conclusions but insufficient for definitive causal claims.

---

### Recommended Research Directions
1. Commission pre-registered longitudinal cohort studies (≥ 3 time-points)
2. Prioritise under-represented geographic and demographic samples
3. Adopt open-science practices: pre-registration, data sharing, open materials
4. Conduct large-scale collaborative replication projects
5. Integrate computational text analysis for grey literature inclusion

---

### Reference Template (APA 7th)
- Author, A. A., & Author, B. B. (Year). Title of article. *Journal Name*, *Volume*(Issue), page–page. https://doi.org/xxxxx

> ⚠️ **Demo Mode** — Configure IBM Watsonx.ai credentials in `.env` for live AI-generated reviews tailored to your specific topic.
""",

        # ── Hypothesis ────────────────────────────────────────────────────────
        "hypothesis": f"""## Hypothesis Framework: {Q}

### Abstract
The following formalises a testable hypothesis framework for the investigation of **{Q}**, following the null-alternative pair convention with operational definitions and statistical power specifications.

---

### Null Hypothesis (H₀)
> There is no statistically significant relationship between the proposed independent variable(s) and the primary outcome measure in the target population (α = .05, two-tailed).

### Alternative Hypothesis (H₁)
> A statistically significant positive association exists between the independent variable(s) and the primary outcome measure, mediated by the theoretically specified mechanism.

---

### Operational Definitions

| Construct | Operationalisation | Measurement |
|-----------|-------------------|-------------|
| **Independent Variable** | Exposure/intervention as precisely defined | Validated scale (Cronbach's α ≥ .80) |
| **Dependent Variable** | Primary outcome as objectively assessed | Objective measure at T₁, T₂, T₃ |
| **Mediator** | Theoretical mechanism variable | Established psychometric instrument |
| **Moderator** | Boundary condition variable | Demographic/contextual measure |
| **Confounders** | Age, gender, SES, prior exposure | ANCOVA covariates |

---

### Statistical Power Analysis
- **Effect size target:** *d* = 0.50 (moderate, Cohen, 1988)
- **Required *N*:** ≥ 85 per group (β = .80, α = .05)
- **Recommended test:** Two-tailed independent *t*-test or Mann–Whitney *U*
- **For regression:** *n* ≥ 10 × *k* predictors (Green, 1991)
- **Correction:** Bonferroni if testing multiple hypotheses simultaneously

---

### Sub-Hypotheses

**H₁ₐ** — The primary relationship is moderated by [contextual variable] such that the effect is stronger under [specific condition].

**H₁ᵦ** — The mechanism (mediator) accounts for ≥ 30% of the total effect (partial mediation).

---

### Testability Criteria (FINER)
- **F**easible — Data collectible within 12 months with available resources ✓
- **I**nteresting — Addresses a recognised gap in the literature ✓
- **N**ovel — Not yet directly tested in the target population ✓
- **E**thical — No foreseeable harm; IRB approval required ⚠️
- **R**elevant — Theoretical and practical significance established ✓

---

### Ethical Considerations
- IRB/Ethics Board approval required prior to data collection
- Informed consent protocols must comply with the Declaration of Helsinki
- Data anonymisation and secure storage per GDPR/institutional policy

> ⚠️ **Demo Mode** — Connect IBM Watsonx.ai credentials for AI-generated, domain-specific hypothesis frameworks.
""",

        # ── Methodology ───────────────────────────────────────────────────────
        "methodology": f"""## Research Methodology: {Q}

### Recommended Design: Mixed-Methods Sequential Explanatory

This design is well-suited to {Q} as it enables quantitative identification of patterns followed by qualitative depth to explain mechanisms.

---

### Phase 1 — Quantitative Strand

| Component | Specification |
|-----------|---------------|
| **Design** | Randomised Controlled Trial (RCT) or quasi-experimental pre/post |
| **Sampling** | Stratified random; target *N* = 200 per arm |
| **Instruments** | Validated psychometric scales (Cronbach's α ≥ .80) |
| **Blinding** | Double-blind where feasible |
| **Analysis** | Structural Equation Modelling (SEM) via R `lavaan` or Python `semopy` |
| **Effect size** | Report *d*, η², or *r* with 95% CIs |

**Analysis Pipeline:**
1. Descriptive statistics + normality checks (Shapiro–Wilk)
2. Confirmatory Factor Analysis (CFA) for construct validity
3. Path model testing via SEM
4. Sensitivity analysis (bootstrapping, *n* = 5,000 iterations)

---

### Phase 2 — Qualitative Strand

| Component | Specification |
|-----------|---------------|
| **Design** | Interpretive Phenomenological Analysis (IPA) |
| **Sampling** | Purposive, maximum variation (*n* = 15–25) |
| **Data collection** | Semi-structured interviews (60–90 min, recorded + transcribed) |
| **Analysis** | Reflexive thematic analysis (Braun & Clarke, 2022) |
| **Trustworthiness** | Member checking, thick description, audit trail |

---

### Data Management & Open Science
- **Pre-registration:** OSF (Open Science Framework) prior to data collection
- **Data format:** FAIR principles (Findable, Accessible, Interoperable, Reusable)
- **Repository:** Zenodo or institutional repository
- **Analysis scripts:** Published with DOI on GitHub + Zenodo

---

### Validity & Reliability Framework

| Criterion | Quantitative | Qualitative |
|-----------|-------------|-------------|
| **Internal validity** | Randomisation, blinding, control arms | Credibility, member checking |
| **External validity** | Diverse sampling, multi-site replication | Transferability, thick description |
| **Reliability** | Cronbach's α > .80, ICC > .75 | Inter-rater κ > .80 |
| **Construct validity** | CFA, convergent/discriminant validity | Theoretical saturation |

---

### Timeline (18-Month Study)
| Month | Activity |
|-------|----------|
| 1–2 | Ethics approval, protocol finalisation, instrument validation |
| 3–4 | Participant recruitment and baseline assessment |
| 5–12 | Intervention delivery and follow-up data collection |
| 13–14 | Quantitative data analysis |
| 15–16 | Qualitative data collection (IPA interviews) |
| 17–18 | Qualitative analysis, integration, manuscript preparation |

> ⚠️ **Demo Mode** — Configure IBM Watsonx.ai for AI-tailored methodology recommendations.
""",

        # ── Publication ───────────────────────────────────────────────────────
        "publication": f"""## Publication Framework: {Q}

### Suggested Manuscript Title
*"[Investigative Verb] {Q}: A [Design Type] Investigation with Implications for [Field/Application]"*

---

### Journal Targeting Strategy

| Tier | Journal Examples | IF Range | OA Option |
|------|-----------------|----------|-----------|
| **Q1 Premium** | *Nature Human Behaviour*, *PNAS*, *JAMA* | > 8.0 | Hybrid |
| **Q1 Target** | *PLOS ONE*, *Scientific Reports* | 3.5–8.0 | Full OA |
| **Q2 Specialist** | Domain-specific high-impact journals | 2.0–3.5 | Varies |
| **Open Access** | Frontiers, MDPI journals | 2.0–4.0 | Full OA |

**Selection Criteria:** Scope alignment, turnaround time, APC affordability, open-access requirements.

---

### IMRaD+ Manuscript Structure

| Section | Target Words | Key Requirements |
|---------|-------------|-----------------|
| **Title** | ≤ 20 words | Specific, informative, keyword-rich |
| **Abstract** | 250–300 | Structured: Background / Objectives / Methods / Results / Conclusions |
| **Keywords** | 5–8 | MeSH/domain-specific controlled vocabulary |
| **Introduction** | 800–1,200 | Funnel structure → gap statement → objectives → significance |
| **Literature Review** | 1,500–2,000 | Thematic synthesis, critical appraisal, conceptual model |
| **Methodology** | 1,000–1,500 | Reproducibility-first; include analysis code/scripts |
| **Results** | 1,000–1,500 | Figures preferred; effect sizes + CIs mandatory; no interpretation |
| **Discussion** | 1,200–1,800 | Theoretical implications, limitations, future directions |
| **Conclusion** | 300–400 | Direct answer to research question; no new information |
| **References** | — | APA 7th; DOI for every source; ≤ 50 total |

---

### Pre-Submission Checklist
- [ ] ORCID iDs registered for all authors
- [ ] Author contribution statement (CRediT taxonomy)
- [ ] Conflict of interest declaration
- [ ] Funding acknowledgement
- [ ] Ethical approval reference number
- [ ] Data availability statement (link to repository)
- [ ] Supplementary materials uploaded
- [ ] Plagiarism check < 15% (iThenticate/Turnitin)
- [ ] Statistical reporting: APA, CONSORT, or STROBE guidelines
- [ ] Figure resolution ≥ 300 DPI; TIFF/EPS format
- [ ] Cover letter addressing editor and reviewers

---

### Peer Review Response Strategy
1. Thank reviewers; address every point explicitly
2. Use a response table: *Comment → Response → Manuscript Change*
3. Never dismiss a criticism — reframe as a limitation if not addressable
4. Track all changes with line numbers in revised manuscript

> ⚠️ **Demo Mode** — Connect IBM Watsonx.ai credentials for personalised publication strategies.
""",

        # ── General ───────────────────────────────────────────────────────────
        "general": f"""## Research Assistant Response

**Query:** {Q}

Welcome to **ResearchMind v3**, your AI-powered academic research assistant built on IBM Watsonx.ai Granite models. I'm ready to support every stage of your research lifecycle.

---

### Available Research Functions

| Function | Description | Task Button |
|----------|-------------|-------------|
| 📚 **Literature Review** | Thematic synthesis, gap analysis, PRISMA-aligned summaries | `Literature` |
| 🔬 **Hypothesis Formulation** | H₀/H₁ pairs, operationalisation, power analysis | `Hypothesis` |
| 📊 **Methodology Design** | Quantitative, qualitative, mixed-methods frameworks | `Methodology` |
| 📝 **Publication Support** | Journal targeting, IMRaD structure, reviewer-ready formatting | `Publication` |

---

### How to Get the Best Results

1. **Select a task type** using the buttons above the chat input
2. **Be specific** — include your domain, population, and research question
3. **Iterate** — follow up with clarifying questions
4. **Use the specialist views** — Literature, Hypotheses, and Projects panels offer dedicated tools

### Example Prompts
- *"Summarise the literature on transformer models in clinical decision support (2020–2024)"*
- *"Generate H₀/H₁ hypotheses for a study on remote work and burnout in software engineers"*
- *"Suggest a mixed-methods design to study AI adoption barriers in rural healthcare"*
- *"Create a publication framework for my study on federated learning and data privacy"*

---

> ⚠️ **Demo Mode** — Configure IBM Watsonx.ai credentials in your `.env` file to activate live AI responses.
""",
    }

    return demos.get(task_type, demos["general"])


# ─────────────────────────────────────────────────────────────────────────────
# FLASK APPLICATION
# ─────────────────────────────────────────────────────────────────────────────
app = Flask(__name__)
app.secret_key = SECRET_KEY
CORS(app)

# ── In-memory stores (replace with PostgreSQL/SQLite for production) ──────────
_hypotheses: list[dict] = []
_projects:   list[dict] = []
_activity:   list[dict] = []


def _log_activity(action: str, icon: str = "bi-activity", detail: str = ""):
    """Append an activity log entry."""
    _activity.insert(0, {
        "id":        str(uuid.uuid4())[:8],
        "action":    action,
        "icon":      icon,
        "detail":    detail,
        "timestamp": datetime.datetime.utcnow().isoformat(),
    })
    # Keep last 50 entries
    if len(_activity) > 50:
        _activity.pop()


# ─────────────────────────────────────────────────────────────────────────────
# ROUTES
# ─────────────────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    return render_template(
        "index.html",
        agent_name  = AGENT_INSTRUCTIONS["agent_name"],
        domain      = AGENT_INSTRUCTIONS["domain"],
        model_id    = MODEL_ID,
        version     = AGENT_INSTRUCTIONS["version"],
        tagline     = AGENT_INSTRUCTIONS["tagline"],
        configured  = bool(IBM_API_KEY and PROJECT_ID),
    )


# ── Chat ──────────────────────────────────────────────────────────────────────
@app.route("/api/chat", methods=["POST"])
def chat():
    data    = request.get_json(force=True) or {}
    message = data.get("message", "").strip()
    task    = data.get("task_type", "general")
    history = data.get("history", [])

    if not message:
        return jsonify({"error": "Empty message"}), 400

    result = generate_response(message, task, history)

    _log_activity(
        action=f"Chat · {task.capitalize()} query",
        icon="bi-chat-dots-fill",
        detail=message[:80] + ("…" if len(message) > 80 else ""),
    )

    return jsonify({
        "response":   result["text"],
        "task_type":  task,
        "timestamp":  datetime.datetime.utcnow().isoformat(),
        "model":      result["model"],
        "agent":      AGENT_INSTRUCTIONS["agent_name"],
        "demo_mode":  result["demo"],
        "error":      result["error"],
    })


# ── Hypotheses CRUD ───────────────────────────────────────────────────────────
@app.route("/api/hypotheses", methods=["GET"])
def get_hypotheses():
    return jsonify(_hypotheses)


@app.route("/api/hypotheses", methods=["POST"])
def add_hypothesis():
    data = request.get_json(force=True) or {}
    hyp  = {
        "id":      str(uuid.uuid4())[:8],
        "title":   data.get("title", "Untitled Hypothesis"),
        "h0":      data.get("h0", ""),
        "h1":      data.get("h1", ""),
        "status":  data.get("status", "draft"),
        "domain":  data.get("domain", AGENT_INSTRUCTIONS["domain"]),
        "notes":   data.get("notes", ""),
        "created": datetime.datetime.utcnow().isoformat(),
        "updated": datetime.datetime.utcnow().isoformat(),
    }
    _hypotheses.append(hyp)
    _log_activity(f"Hypothesis created: {hyp['title']}", "bi-lightbulb-fill")
    return jsonify(hyp), 201


@app.route("/api/hypotheses/<hyp_id>", methods=["PATCH"])
def update_hypothesis(hyp_id):
    for h in _hypotheses:
        if h["id"] == hyp_id:
            updates = request.get_json(force=True) or {}
            h.update({k: v for k, v in updates.items() if k not in ("id", "created")})
            h["updated"] = datetime.datetime.utcnow().isoformat()
            return jsonify(h)
    return jsonify({"error": "Not found"}), 404


@app.route("/api/hypotheses/<hyp_id>", methods=["DELETE"])
def delete_hypothesis(hyp_id):
    global _hypotheses
    _hypotheses = [h for h in _hypotheses if h["id"] != hyp_id]
    _log_activity(f"Hypothesis {hyp_id} deleted", "bi-trash3")
    return jsonify({"deleted": hyp_id})


# ── Projects CRUD ─────────────────────────────────────────────────────────────
@app.route("/api/projects", methods=["GET"])
def get_projects():
    return jsonify(_projects)


@app.route("/api/projects", methods=["POST"])
def create_project():
    data = request.get_json(force=True) or {}
    proj = {
        "id":          str(uuid.uuid4())[:8],
        "name":        data.get("name", "New Research Project"),
        "description": data.get("description", ""),
        "domain":      data.get("domain", AGENT_INSTRUCTIONS["domain"]),
        "keywords":    data.get("keywords", []),
        "scope":       data.get("scope", ""),
        "objectives":  data.get("objectives", ""),
        "status":      data.get("status", "active"),
        "created":     datetime.datetime.utcnow().isoformat(),
        "updated":     datetime.datetime.utcnow().isoformat(),
    }
    _projects.append(proj)
    _log_activity(f"Project created: {proj['name']}", "bi-folder-plus")
    return jsonify(proj), 201


@app.route("/api/projects/<proj_id>", methods=["PATCH"])
def update_project(proj_id):
    for p in _projects:
        if p["id"] == proj_id:
            updates = request.get_json(force=True) or {}
            p.update({k: v for k, v in updates.items() if k not in ("id", "created")})
            p["updated"] = datetime.datetime.utcnow().isoformat()
            return jsonify(p)
    return jsonify({"error": "Not found"}), 404


@app.route("/api/projects/<proj_id>", methods=["DELETE"])
def delete_project(proj_id):
    global _projects
    _projects = [p for p in _projects if p["id"] != proj_id]
    _log_activity(f"Project {proj_id} deleted", "bi-trash3")
    return jsonify({"deleted": proj_id})


# ── Agent info ────────────────────────────────────────────────────────────────
@app.route("/api/agent/info", methods=["GET"])
def agent_info():
    ai = AGENT_INSTRUCTIONS
    return jsonify({
        "name":           ai["agent_name"],
        "version":        ai["version"],
        "tagline":        ai["tagline"],
        "domain":         ai["domain"],
        "sub_domains":    ai["sub_domains"],
        "model":          MODEL_ID,
        "capabilities":   ai["capabilities"],
        "citation_style": ai["citation_style"],
        "tone":           ai["tone"],
        "language":       ai["language"],
        "safety_rules":   ai["safety_rules"],
        "output_sections": ai["output_sections"],
        "max_tokens":     MAX_TOKENS,
        "temperature":    TEMPERATURE,
        "top_p":          TOP_P,
        "watsonx_url":    WATSONX_URL,
        "configured":     bool(IBM_API_KEY and PROJECT_ID),
    })


# ── Activity feed ─────────────────────────────────────────────────────────────
@app.route("/api/activity", methods=["GET"])
def get_activity():
    limit = int(request.args.get("limit", 20))
    return jsonify(_activity[:limit])


# ── Stats ─────────────────────────────────────────────────────────────────────
@app.route("/api/stats", methods=["GET"])
def get_stats():
    hyp_by_status = {}
    for h in _hypotheses:
        s = h.get("status", "draft")
        hyp_by_status[s] = hyp_by_status.get(s, 0) + 1
    return jsonify({
        "hypotheses_total":   len(_hypotheses),
        "hypotheses_by_status": hyp_by_status,
        "projects_total":     len(_projects),
        "projects_active":    sum(1 for p in _projects if p.get("status") == "active"),
        "activity_count":     len(_activity),
    })


# ── Health ────────────────────────────────────────────────────────────────────
@app.route("/health")
def health():
    return jsonify({
        "status":    "ok",
        "agent":     AGENT_INSTRUCTIONS["agent_name"],
        "version":   AGENT_INSTRUCTIONS["version"],
        "model":     MODEL_ID,
        "configured": bool(IBM_API_KEY and PROJECT_ID),
        "timestamp": datetime.datetime.utcnow().isoformat(),
    })


# ─────────────────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    port  = int(os.getenv("PORT", 5000))
    debug = os.getenv("FLASK_DEBUG", "True").lower() == "true"

    sep = "=" * 60
    cred_status = "OK  (Live AI)" if IBM_API_KEY and PROJECT_ID else "--- Demo Mode (no credentials) ---"
    print(f"\n{sep}")
    print(f"  ResearchMind v{AGENT_INSTRUCTIONS['version']}  |  IBM Watsonx.ai")
    print(f"  Model:       {MODEL_ID}")
    print(f"  Domain:      {AGENT_INSTRUCTIONS['domain']}")
    print(f"  Credentials: {cred_status}")
    print(f"  Port:        {port}")
    print(f"{sep}\n")

    app.run(host="0.0.0.0", port=port, debug=debug)
