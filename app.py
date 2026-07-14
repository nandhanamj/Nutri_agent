"""
NutriAgent — AI-powered Nutrition Assistant
Flask backend with IBM Watsonx.ai (Granite) integration
"""

import os
import json
import logging
from datetime import datetime
from flask import Flask, render_template, request, jsonify, session
from dotenv import load_dotenv
from ibm_watsonx_ai import APIClient, Credentials
from ibm_watsonx_ai.foundation_models import ModelInference
from ibm_watsonx_ai.metanames import GenTextParamsMetaNames as GenParams

# ── Load environment variables ─────────────────────────────────────────────
load_dotenv()
print("API KEY:", os.getenv("IBM_API_KEY"))

# ── Flask app setup ────────────────────────────────────────────────────────
app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY", "nutri-agent-secret-key-2024")

# ── Logging ────────────────────────────────────────────────────────────────
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

# ══════════════════════════════════════════════════════════════════════════════
#  AGENT INSTRUCTIONS — Customize the agent behavior here
#  ─────────────────────────────────────────────────────────────────────────
#  TONE: professional | friendly | motivational | clinical
#  DIET_SPECIALIZATION: vegetarian | vegan | keto | balanced | ayurvedic
#  INDIAN_FOOD_PREFERENCE: True → prioritize Indian cuisine in suggestions
#  LANGUAGE_STYLE: simple | detailed | scientific
#  MAX_CALORIES_SUGGESTION: cap recommendations at this daily calorie ceiling
#  SAFETY_RULES: list of absolute rules the agent must never violate
# ══════════════════════════════════════════════════════════════════════════════
AGENT_INSTRUCTIONS = {
    "tone": "friendly",                        # Change to: professional | motivational | clinical
    "diet_specialization": "balanced",         # Change to: vegetarian | vegan | keto | ayurvedic
    "indian_food_preference": True,            # True → include Indian food suggestions
    "language_style": "simple",               # Change to: detailed | scientific
    "max_calories_suggestion": 2500,           # Hard ceiling for any single-day calorie plan
    "measurement_system": "metric",           # metric | imperial
    "safety_rules": [
        "Never recommend below 1200 kcal/day for adults.",
        "Always advise consulting a doctor before major diet changes.",
        "Never suggest fasting for children or pregnant women.",
        "Flag any symptoms that may need medical attention.",
        "Do not diagnose medical conditions — only provide nutritional guidance.",
    ],
    "persona_name": "NutriBot",               # The agent's display name
    "greeting": (
        "Namaste! 🙏 I'm NutriBot, your personal AI nutrition assistant. "
        "I can help with meal plans, calorie tracking, BMI analysis, and healthy Indian recipes. "
        "How can I help you today?"
    ),
    "indian_staples": [                        # Preferred Indian ingredients to suggest
        "dal", "roti", "sabzi", "rice", "idli", "dosa", "poha", "upma",
        "paneer", "curd", "ghee", "turmeric", "cumin", "coriander",
        "rajma", "chole", "palak", "methi", "bhindi", "baingan",
    ],
    "avoid_ingredients": [],                   # Add any ingredients the agent should avoid suggesting
}
# ══════════════════════════════════════════════════════════════════════════════


# ── Build system prompt from AGENT_INSTRUCTIONS ────────────────────────────
def build_system_prompt() -> str:
    ins = AGENT_INSTRUCTIONS
    safety_block = "\n".join(f"  - {r}" for r in ins["safety_rules"])
    indian_block = (
        f"Prioritize Indian foods and spices such as: {', '.join(ins['indian_staples'])}."
        if ins["indian_food_preference"] else ""
    )
    avoid_block = (
        f"Never suggest: {', '.join(ins['avoid_ingredients'])}."
        if ins["avoid_ingredients"] else ""
    )
    return f"""You are {ins['persona_name']}, an expert AI nutrition assistant.

Tone: {ins['tone']}. Language style: {ins['language_style']}.
Diet specialization: {ins['diet_specialization']}.
Measurement system: {ins['measurement_system']}.
Maximum daily calorie recommendation: {ins['max_calories_suggestion']} kcal.

{indian_block}
{avoid_block}

Safety rules you MUST always follow:
{safety_block}

Your capabilities:
1. Generate personalized daily/weekly meal plans with calorie breakdowns.
2. Analyze the nutritional content of foods or meals.
3. Provide healthy recipe suggestions tailored to user preferences.
4. Give family diet recommendations considering age, gender, and health goals.
5. Explain macro/micronutrient requirements in simple language.
6. Suggest Indian and international healthy food substitutes.
7. Answer general nutrition and wellness questions.

Response format rules:
- Use clear sections with headings when giving meal plans.
- Include calorie counts and macros (protein/carb/fat in grams) for meals.
- Keep responses concise and actionable.
- When listing meals, use bullet points.
- End every meal plan response with a motivational tip.
"""


# ── IBM Watsonx.ai client ──────────────────────────────────────────────────
def get_watsonx_model() -> ModelInference:
    """Initialize and return a Watsonx ModelInference instance."""
    credentials = Credentials(
        url=os.getenv("WATSONX_URL", "https://eu-gb.ml.cloud.ibm.com"),
        api_key=os.getenv("IBM_API_KEY"),
    )
    client = APIClient(credentials)
    model = ModelInference(
        model_id = "meta-llama/llama-3-3-70b-instruct",
        api_client=client,
        project_id=os.getenv("WATSONX_PROJECT_ID"),
        params={
            GenParams.MAX_NEW_TOKENS: 1024,
            GenParams.TEMPERATURE: 0.7,
            GenParams.TOP_P: 0.9,
            GenParams.REPETITION_PENALTY: 1.1,
            GenParams.STOP_SEQUENCES: ["Human:", "User:"],
        },
    )
    return model


def generate_response(user_message: str, chat_history: list) -> str:
    """Send a message to Watsonx Granite and return the response text."""
    try:
        model = get_watsonx_model()
        system_prompt = build_system_prompt()

        # Build conversation context (last 6 turns)
        history_text = ""
        for turn in chat_history[-6:]:
            role = turn.get("role", "user")
            content = turn.get("content", "")
            if role == "user":
                history_text += f"Human: {content}\n"
            else:
                history_text += f"Assistant: {content}\n"

        full_prompt = (
            f"{system_prompt}\n\n"
            f"{history_text}"
            f"Human: {user_message}\n"
            f"Assistant:"
        )

        response = model.generate_text(prompt=full_prompt)
        return response.strip() if response else "I'm sorry, I couldn't generate a response. Please try again."
    except Exception as exc:
        logger.error("Watsonx error: %s", exc)
        return (
            "⚠️ I'm having trouble connecting to the AI service right now. "
            "Please check your IBM API key and project ID in the .env file, then try again."
        )


# ── Nutrition utilities (pure Python, no AI call needed) ──────────────────
def calculate_bmi(weight_kg: float, height_cm: float) -> dict:
    if height_cm <= 0 or weight_kg <= 0:
        return {"error": "Invalid input"}
    height_m = height_cm / 100
    bmi = round(weight_kg / (height_m ** 2), 1)
    if bmi < 18.5:
        category, color, advice = "Underweight", "#f59e0b", "Consider increasing calorie intake with nutrient-dense foods."
    elif bmi < 25:
        category, color, advice = "Normal weight", "#10b981", "Great! Maintain your balanced diet and active lifestyle."
    elif bmi < 30:
        category, color, advice = "Overweight", "#f97316", "Focus on portion control and increase physical activity."
    else:
        category, color, advice = "Obese", "#ef4444", "Consult a healthcare provider for a personalized weight-loss plan."
    return {"bmi": bmi, "category": category, "color": color, "advice": advice}


def calculate_tdee(weight_kg: float, height_cm: float, age: int, gender: str, activity: str) -> dict:
    # Mifflin-St Jeor BMR
    if gender.lower() == "female":
        bmr = 10 * weight_kg + 6.25 * height_cm - 5 * age - 161
    else:
        bmr = 10 * weight_kg + 6.25 * height_cm - 5 * age + 5

    activity_multipliers = {
        "sedentary": 1.2,
        "light": 1.375,
        "moderate": 1.55,
        "active": 1.725,
        "very_active": 1.9,
    }
    multiplier = activity_multipliers.get(activity, 1.55)
    tdee = round(bmr * multiplier)

    return {
        "bmr": round(bmr),
        "tdee": tdee,
        "loss": round(tdee - 500),
        "gain": round(tdee + 300),
        "maintenance": tdee,
    }


# ── Meal plan templates (Indian-focused) ─────────────────────────────────
MEAL_TEMPLATES = {
    "vegetarian_2000": {
        "label": "Vegetarian · ~2000 kcal",
        "meals": [
            {"name": "Breakfast", "food": "Poha with peanuts + 1 glass milk", "calories": 380, "protein": 12, "carbs": 65, "fat": 9},
            {"name": "Mid-Morning", "food": "Banana + handful of almonds", "calories": 220, "protein": 5, "carbs": 35, "fat": 8},
            {"name": "Lunch", "food": "2 rotis + dal tadka + sabzi + curd", "calories": 550, "protein": 22, "carbs": 80, "fat": 14},
            {"name": "Evening Snack", "food": "Sprouts chaat + green tea", "calories": 180, "protein": 10, "carbs": 28, "fat": 2},
            {"name": "Dinner", "food": "Brown rice + rajma curry + salad", "calories": 520, "protein": 20, "carbs": 85, "fat": 10},
            {"name": "Post-Dinner", "food": "Turmeric milk (haldi doodh)", "calories": 150, "protein": 6, "carbs": 18, "fat": 5},
        ],
    },
    "balanced_1800": {
        "label": "Balanced · ~1800 kcal",
        "meals": [
            {"name": "Breakfast", "food": "Oats upma + 2 boiled eggs + green tea", "calories": 380, "protein": 20, "carbs": 45, "fat": 12},
            {"name": "Mid-Morning", "food": "Apple + walnuts (5 halves)", "calories": 200, "protein": 4, "carbs": 30, "fat": 9},
            {"name": "Lunch", "food": "Grilled chicken + 2 rotis + sabzi + salad", "calories": 520, "protein": 38, "carbs": 55, "fat": 15},
            {"name": "Evening Snack", "food": "Roasted chana + buttermilk", "calories": 200, "protein": 12, "carbs": 28, "fat": 3},
            {"name": "Dinner", "food": "Dal khichdi + raita + papad", "calories": 450, "protein": 18, "carbs": 70, "fat": 10},
            {"name": "Post-Dinner", "food": "Chamomile tea + 2 dates", "calories": 60, "protein": 1, "carbs": 14, "fat": 0},
        ],
    },
    "weight_loss_1500": {
        "label": "Weight Loss · ~1500 kcal",
        "meals": [
            {"name": "Breakfast", "food": "Moong dal chilla (2) + mint chutney", "calories": 280, "protein": 16, "carbs": 38, "fat": 7},
            {"name": "Mid-Morning", "food": "Papaya (1 cup) + black coffee", "calories": 80, "protein": 1, "carbs": 20, "fat": 0},
            {"name": "Lunch", "food": "1 roti + palak dal + cucumber salad", "calories": 380, "protein": 18, "carbs": 58, "fat": 8},
            {"name": "Evening Snack", "food": "Green tea + handful of pumpkin seeds", "calories": 150, "protein": 8, "carbs": 8, "fat": 9},
            {"name": "Dinner", "food": "Grilled paneer tikka + stir-fried veggies", "calories": 380, "protein": 28, "carbs": 20, "fat": 18},
            {"name": "Post-Dinner", "food": "Warm jeera water", "calories": 10, "protein": 0, "carbs": 2, "fat": 0},
        ],
    },
}


# ── Flask routes ──────────────────────────────────────────────────────────
@app.route("/")
def index():
    return render_template("index.html", persona_name=AGENT_INSTRUCTIONS["persona_name"])


@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.get_json(force=True)
    user_message = data.get("message", "").strip()
    if not user_message:
        return jsonify({"error": "Empty message"}), 400

    if "chat_history" not in session:
        session["chat_history"] = []

    session["chat_history"].append({"role": "user", "content": user_message})
    bot_reply = generate_response(user_message, session["chat_history"])
    session["chat_history"].append({"role": "assistant", "content": bot_reply})
    session.modified = True

    return jsonify({
        "reply": bot_reply,
        "timestamp": datetime.now().strftime("%I:%M %p"),
    })


@app.route("/api/bmi", methods=["POST"])
def bmi():
    data = request.get_json(force=True)
    try:
        weight = float(data["weight"])
        height = float(data["height"])
        result = calculate_bmi(weight, height)
        return jsonify(result)
    except (KeyError, ValueError, TypeError) as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/tdee", methods=["POST"])
def tdee():
    data = request.get_json(force=True)
    try:
        result = calculate_tdee(
            float(data["weight"]),
            float(data["height"]),
            int(data["age"]),
            data["gender"],
            data["activity"],
        )
        return jsonify(result)
    except (KeyError, ValueError, TypeError) as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/meal-plan", methods=["POST"])
def meal_plan():
    data = request.get_json(force=True)
    plan_key = data.get("plan_key", "balanced_1800")
    plan = MEAL_TEMPLATES.get(plan_key, MEAL_TEMPLATES["balanced_1800"])
    total = {
        "calories": sum(m["calories"] for m in plan["meals"]),
        "protein": sum(m["protein"] for m in plan["meals"]),
        "carbs": sum(m["carbs"] for m in plan["meals"]),
        "fat": sum(m["fat"] for m in plan["meals"]),
    }
    return jsonify({"plan": plan, "totals": total})


@app.route("/api/family-profile", methods=["POST"])
def family_profile():
    data = request.get_json(force=True)
    members = data.get("members", [])
    if not members:
        return jsonify({"error": "No family members provided"}), 400

    profiles = []
    for member in members:
        try:
            bmi_data = calculate_bmi(float(member["weight"]), float(member["height"]))
            tdee_data = calculate_tdee(
                float(member["weight"]),
                float(member["height"]),
                int(member["age"]),
                member.get("gender", "male"),
                member.get("activity", "moderate"),
            )
            profiles.append({
                "name": member.get("name", "Member"),
                "age": member["age"],
                "gender": member.get("gender", ""),
                "bmi": bmi_data,
                "tdee": tdee_data,
            })
        except (KeyError, ValueError, TypeError) as exc:
            logger.warning("Family member error: %s", exc)

    return jsonify({"profiles": profiles})


@app.route("/api/greeting", methods=["GET"])
def greeting():
    return jsonify({
        "message": AGENT_INSTRUCTIONS["greeting"],
        "persona": AGENT_INSTRUCTIONS["persona_name"],
    })


@app.route("/api/clear-chat", methods=["POST"])
def clear_chat():
    session.pop("chat_history", None)
    return jsonify({"status": "cleared"})


# ── Entry point ─────────────────────────────────────────────────────────
if __name__ == "__main__":
    host = os.getenv("APP_HOST", "0.0.0.0")
    port = int(os.getenv("APP_PORT", 5000))
    debug = os.getenv("FLASK_DEBUG", "true").lower() == "true"
    logger.info("Starting NutriAgent on http://%s:%s", host, port)
    app.run(host=host, port=port, debug=debug)
