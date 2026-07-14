# NutriAgent 🥗🤖

> **AI-powered Nutrition Assistant** built with Python Flask + IBM Watsonx.ai (Granite model).
> Features a full-stack chat UI, nutrition dashboard, meal planner, BMI/TDEE calculator, and family profile management.

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| 🤖 **AI Chat** | Conversational nutrition assistant powered by IBM Granite |
| 📊 **Dashboard** | Daily macro tracking, pie chart, weekly calorie trend |
| 🍱 **Meal Planner** | 3 preset Indian meal plan templates + AI-generated custom plans |
| 📐 **BMI & TDEE** | Mifflin-St Jeor formula with 5-level activity support |
| 👨‍👩‍👧 **Family Profiles** | Multi-member nutrition analysis in one view |
| 🌙 **Dark Mode** | Full light/dark theme with persistent preference |
| 📱 **Responsive** | Mobile-first Bootstrap 5 design |
| 🇮🇳 **Indian Food Focus** | Prioritizes Indian foods, spices, and traditional recipes |

---

## 🚀 Quick Start

### 1 · Prerequisites

- Python 3.10+  
- IBM Cloud account with **Watsonx.ai** service enabled  
- Your **IBM API Key** and **Watsonx Project ID**

### 2 · Clone & Install

```bash
# Clone the repo
git clone https://github.com/yourname/Nutri_agent.git
cd Nutri_agent

# Create and activate virtual environment
python -m venv venv

# Windows
venv\Scripts\activate

# Linux / macOS
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 3 · Configure Environment

```bash
# Copy the example file
cp .env.example .env
```

Open `.env` and fill in your credentials:

```env
IBM_API_KEY=your_ibm_cloud_api_key_here
WATSONX_PROJECT_ID=your_watsonx_project_id_here
WATSONX_URL=https://us-south.ml.cloud.ibm.com
FLASK_SECRET_KEY=replace_with_a_long_random_string
```

> 🔑 **How to get IBM credentials:**
> 1. Go to [IBM Cloud](https://cloud.ibm.com) → **Manage → Access (IAM) → API keys**
> 2. Create a new API key and copy it
> 3. Open [Watsonx.ai](https://dataplatform.cloud.ibm.com) → your project → **Manage → General → Project ID**

### 4 · Run the App

```bash
python app.py
```

Open your browser at **http://localhost:5000**

---

## 🧠 Customizing the Agent

All agent behavior is controlled by the `AGENT_INSTRUCTIONS` dictionary at the top of [`app.py`](app.py):

```python
AGENT_INSTRUCTIONS = {
    "tone": "friendly",               # friendly | professional | motivational | clinical
    "diet_specialization": "balanced",# balanced | vegetarian | vegan | keto | ayurvedic
    "indian_food_preference": True,   # True = suggest Indian foods
    "language_style": "simple",       # simple | detailed | scientific
    "max_calories_suggestion": 2500,  # Hard ceiling for daily calorie plans
    "safety_rules": [...],            # List of non-negotiable rules
    "persona_name": "NutriBot",       # Bot display name
    "indian_staples": [...],          # Preferred Indian ingredients
    "avoid_ingredients": [],          # Ingredients the agent should never suggest
}
```

**Examples of customization:**

| Use Case | Change |
|----------|--------|
| Clinical dietitian app | `"tone": "clinical"`, `"language_style": "scientific"` |
| Kids nutrition | Add `"Never recommend below 1400 kcal for children"` to `safety_rules` |
| Keto focus | `"diet_specialization": "keto"` |
| Vegan only | `"diet_specialization": "vegan"`, add `"ghee", "paneer"` to `avoid_ingredients` |
| South Indian focus | Update `indian_staples` with idli, dosa, sambar, rasam |

---

## 📁 Project Structure

```
Nutri_agent/
├── app.py                  # Flask backend + Watsonx.ai + AGENT_INSTRUCTIONS
├── requirements.txt        # Python dependencies
├── .env            # Environment variable template
├── .gitignore
├── templates/
│   └── index.html          # Main SPA HTML (Bootstrap 5)
└── static/
    ├── css/
    │   └── style.css       # Custom styles, dark mode, animations
    └── js/
        └── app.js          # Frontend logic (chat, BMI, meal plan, family)
```

---

## 🌐 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET`  | `/` | Main application |
| `POST` | `/api/chat` | Send chat message to AI |
| `GET`  | `/api/greeting` | Get bot greeting message |
| `POST` | `/api/clear-chat` | Clear session chat history |
| `POST` | `/api/bmi` | Calculate BMI (`weight`, `height`) |
| `POST` | `/api/tdee` | Calculate TDEE (`weight`, `height`, `age`, `gender`, `activity`) |
| `POST` | `/api/meal-plan` | Get preset meal plan (`plan_key`) |
| `POST` | `/api/family-profile` | Analyze family nutrition profiles |

---

## ☁️ Deployment

### Option A — Gunicorn (Linux/Mac)

```bash
gunicorn -w 2 -b 0.0.0.0:5000 app:app
```

### Option B — Docker

```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY . .
RUN pip install --no-cache-dir -r requirements.txt
EXPOSE 5000
CMD ["gunicorn", "-w", "2", "-b", "0.0.0.0:5000", "app:app"]
```

```bash
docker build -t Nutri-agent .
docker run -p 5000:5000 --env-file .env Nutri-agent
```

### Option C — IBM Code Engine / Cloud Foundry

```bash
# Push to IBM Cloud Code Engine
ibmcloud ce app create \
  --name Nutri-agent \
  --image icr.io/yournamespace/Nutri-agent:latest \
  --env-from-secret Nutri-agent-secrets
```

### Option D — Railway / Render

1. Push to GitHub
2. Connect repo on [Railway](https://railway.app) or [Render](https://render.com)
3. Add environment variables from `.env.example`
4. Deploy — both detect Python/Flask automatically

---

## 🔒 Security Notes

- Never commit your real `.env` file — it is listed in `.gitignore`
- Rotate your IBM API key if accidentally exposed
- Set a strong `FLASK_SECRET_KEY` in production (32+ random characters)
- Set `FLASK_DEBUG=false` in production

---

## 📦 Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| Flask | 3.0.3 | Web framework |
| python-dotenv | 1.0.1 | Environment variable loading |
| ibm-watsonx-ai | 1.1.2 | IBM Granite model inference |
| requests | 2.32.3 | HTTP client |
| gunicorn | 22.0.0 | Production WSGI server |

---

## 🤝 Contributing

1. Fork the repo
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Commit: `git commit -m "feat: add my feature"`
4. Push & open a PR

---

## ⚠️ Disclaimer

NutriAgent provides **general nutritional information only** and is not a substitute for professional medical or dietary advice. Always consult a qualified healthcare professional before making significant dietary changes.

---

*Built with ❤️ using IBM Watsonx.ai · Granite · Flask · Bootstrap 5*
