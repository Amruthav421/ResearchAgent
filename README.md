# ResearchMind v3 — IBM Watsonx.ai Research Agent

> An AI-powered academic research assistant built with **Python Flask** and **IBM Watsonx.ai Granite models**. Features a full-featured responsive web UI with research chat, literature review generation, hypothesis tracking, project scope management, and a comprehensive agent configuration system.

---

## ✨ Feature Overview

| Feature | Description |
|---|---|
| 🤖 **AI Research Chat** | Multi-turn conversations with IBM Granite models, task-typed prompts |
| 📚 **Literature Reviews** | AI-generated systematic/narrative/scoping reviews with gap analysis |
| 💡 **Hypothesis Tracker** | H₀/H₁ framework management, AI auto-generation, status tracking |
| 📁 **Project Scope** | Research project cards with objectives, keywords, and scope statements |
| 📊 **Research Dashboard** | Live stats, agent config, capability matrix, activity feed, hypothesis chart |
| ⚙️ **Settings Panel** | Tone, citation style, safety rules, capability toggles, output section control |
| 🌙 **Dark / Light Mode** | Persistent theme toggle with smooth transitions |
| 📱 **Mobile Responsive** | Offcanvas sidebar, responsive grid, mobile-optimised input |
| 🔒 **Secure Credentials** | IBM API Key via `.env` — never hardcoded, never committed |
| 🛡️ **Agent Guardrails** | Configurable safety rules injected into every system prompt |
| 📤 **Chat Export** | One-click download of conversation history as `.txt` |

---

## 🗂 Project Structure

```
research-agent/
├── app.py                   ← Flask backend + AGENT_INSTRUCTIONS block
├── requirements.txt
├── .env.example             ← Copy to .env and fill in credentials
├── .gitignore
├── README.md
├── templates/
│   └── index.html           ← Full single-page frontend (Jinja2)
└── static/
    ├── css/
    │   └── style.css        ← Dark/light theme, all UI component styles
    └── js/
        └── app.js           ← Frontend logic, markdown renderer, API calls
```

---

## 🚀 Quick Start

### 1. Clone or Download

```bash
git clone <your-repo-url>
cd research-agent
```

### 2. Create a Python Virtual Environment

```bash
# Windows
python -m venv venv
venv\Scripts\activate

# macOS / Linux
python3 -m venv venv
source venv/bin/activate
```

### 3. Install Dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure IBM Cloud Credentials

```bash
cp .env.example .env
```

Edit `.env` with your real values:

```env
IBM_API_KEY=your_ibm_cloud_api_key_here
IBM_WATSONX_URL=https://us-south.ml.cloud.ibm.com
IBM_PROJECT_ID=your_watsonx_project_id_here
WATSONX_MODEL_ID=ibm/granite-3-8b-instruct
FLASK_SECRET_KEY=a-long-random-secret-key
FLASK_ENV=development
FLASK_DEBUG=True
```

#### Where to Find Your Credentials

| Credential | Location |
|---|---|
| `IBM_API_KEY` | IBM Cloud → Manage → Access (IAM) → API Keys → Create |
| `IBM_WATSONX_URL` | Use region URL: `us-south`, `eu-de`, `jp-tok`, or `au-syd` |
| `IBM_PROJECT_ID` | watsonx.ai → Projects → your project → Manage → General → Project ID |

### 5. Run the Application

```bash
python app.py
```

Open your browser at **http://localhost:5000**

> **Demo Mode**: If credentials are not configured, the app runs in demo mode with rich pre-built responses for all task types. All UI features are fully functional.

---

## 🎛 AGENT_INSTRUCTIONS — Customising the Agent

Everything about the agent's behaviour is controlled by the `AGENT_INSTRUCTIONS` dictionary at the top of [`app.py`](app.py). No other file needs to change.

```python
AGENT_INSTRUCTIONS = {

    # ── Identity ────────────────────────────────────────────────────
    "agent_name":   "ResearchMind",
    "domain":       "General Academic Research",   # ← change your field
    "tagline":      "Your AI-Powered Academic Research Partner",

    # ── Tone & Language ──────────────────────────────────────────────
    "tone":         "formal",     # formal | semi-formal | conversational
    "language":     "English",
    "use_hedging":  True,         # "may suggest", "indicates" etc.

    # ── Scholarly Conventions ────────────────────────────────────────
    "citation_style":  "APA 7th Edition",   # APA | MLA | Chicago | IEEE | Vancouver
    "hypothesis_format": "H₀ / H₁ null-alternative pair with operational definitions",
    "max_references":  15,
    "include_tables":  True,       # Structured comparison tables
    "include_statistics": True,    # Statistical notation, power analysis

    # ── Output Structure ─────────────────────────────────────────────
    "output_sections": {
        "abstract":               True,
        "literature_gaps":        True,
        "methodology":            True,
        "ethical_considerations": True,
        # ... toggle any section on/off
    },

    # ── Safety Rules (injected into every system prompt) ─────────────
    "safety_rules": [
        "Never fabricate citations, DOIs, or author names.",
        "Always recommend IRB/ethics review for human-subjects research.",
        # ... add your institution's specific policies
    ],

    # ── Capabilities (set False to exclude from prompts) ─────────────
    "capabilities": {
        "literature_summary":    True,
        "gap_analysis":          True,
        "hypothesis_generation": True,
        "grant_writing_support": True,
        # ...
    },

    # ── Persona Preamble (injected at start of every prompt) ─────────
    "persona_preamble": "You are ResearchMind v3, an expert AI academic...",
}
```

You can also override key settings via `.env`:

```env
AGENT_DOMAIN=Biomedical Sciences
AGENT_TONE=semi-formal
AGENT_LANGUAGE=English
MAX_TOKENS=2048
TEMPERATURE=0.7
TOP_P=0.95
```

---

## 🌐 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Serve the web application |
| `POST` | `/api/chat` | Send a research query, get AI response |
| `GET` | `/api/agent/info` | Agent configuration and status |
| `GET` | `/api/stats` | Research activity statistics |
| `GET` | `/api/activity` | Recent activity feed |
| `GET/POST` | `/api/hypotheses` | List / create hypotheses |
| `PATCH` | `/api/hypotheses/<id>` | Update hypothesis status or content |
| `DELETE` | `/api/hypotheses/<id>` | Delete a hypothesis |
| `GET/POST` | `/api/projects` | List / create research projects |
| `PATCH` | `/api/projects/<id>` | Update project details |
| `DELETE` | `/api/projects/<id>` | Delete a project |
| `GET` | `/health` | Health check endpoint |

### Chat API Example

```bash
curl -X POST http://localhost:5000/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Summarise literature gaps in clinical NLP for LLMs (2020-2024)",
    "task_type": "literature",
    "history": []
  }'
```

**`task_type` options:** `general` | `literature` | `hypothesis` | `methodology` | `publication`

**Response structure:**
```json
{
  "response":   "## Literature Review: ...",
  "task_type":  "literature",
  "timestamp":  "2024-01-15T10:30:00",
  "model":      "ibm/granite-3-8b-instruct",
  "agent":      "ResearchMind",
  "demo_mode":  false,
  "error":      null
}
```

---

## 🐳 Docker Deployment

Create a `Dockerfile`:

```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 5000
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "2", "--timeout", "120", "app:app"]
```

Build and run:

```bash
docker build -t research-agent .
docker run -p 5000:5000 --env-file .env research-agent
```

---

## ☁️ Cloud Deployment

### IBM Code Engine

```bash
ibmcloud ce project create --name research-agent-project
ibmcloud ce application create \
  --name researchmind \
  --image icr.io/<namespace>/research-agent:latest \
  --port 5000 \
  --env-from-secret research-agent-secrets \
  --min-scale 1
```

### Render

1. Connect your GitHub repo
2. Set **Start Command**: `gunicorn --bind 0.0.0.0:$PORT app:app`
3. Add environment variables from `.env.example` in the Render dashboard
4. Deploy

### Railway

```bash
railway login
railway new
railway add
railway deploy
```
Set environment variables in the Railway dashboard.

### Heroku

```bash
heroku create my-researchmind-agent
heroku config:set \
  IBM_API_KEY=xxx \
  IBM_PROJECT_ID=yyy \
  IBM_WATSONX_URL=https://us-south.ml.cloud.ibm.com \
  FLASK_SECRET_KEY=your-secret \
  WATSONX_MODEL_ID=ibm/granite-3-8b-instruct
git push heroku main
```

### Fly.io

```bash
fly launch
fly secrets set IBM_API_KEY=xxx IBM_PROJECT_ID=yyy
fly deploy
```

---

## 🔒 Security Best Practices

- ✅ **Never commit `.env`** — it is listed in `.gitignore`
- ✅ Use environment variables for ALL secrets
- ✅ Rotate IBM API keys regularly via IAM
- ✅ Set a strong `FLASK_SECRET_KEY` (32+ random characters) in production
- ✅ Set `FLASK_DEBUG=False` in production
- ✅ Run behind HTTPS — use nginx reverse proxy or Cloudflare
- ✅ Replace in-memory stores with a database for production persistence

---

## 🧩 Supported IBM Granite Models

| Model ID | Best For | Speed |
|---|---|---|
| `ibm/granite-3-8b-instruct` | General research, balanced performance | Fast |
| `ibm/granite-13b-chat-v2` | Deep reasoning, complex analysis | Medium |
| `ibm/granite-20b-multilingual` | Multi-language research support | Medium |
| `ibm/granite-3-2b-instruct` | Lightweight, cost-efficient tasks | Fastest |

Change the model by updating `WATSONX_MODEL_ID` in your `.env` file.

---

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| **Backend** | Python 3.11+, Flask 3, Flask-CORS |
| **AI** | IBM Watsonx.ai — Granite Foundation Models |
| **Frontend** | Bootstrap 5.3, Bootstrap Icons, Vanilla JS |
| **Config** | python-dotenv |
| **Production** | Gunicorn |

---

## 📄 License

MIT License — free to use, modify, and deploy.

---

*Built with IBM Watsonx.ai · Granite Foundation Models · Flask*
