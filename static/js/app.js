/* ================================================================
   NutriAgent — Frontend Application Logic
   Chat · BMI/TDEE · Meal Plan · Family Profiles · Dashboard
================================================================ */

"use strict";

// ── State ─────────────────────────────────────────────────────────────────
const state = {
  currentSection: "chat",
  familyMembers: [],
  memberIdCounter: 0,
  theme: localStorage.getItem("nutriTheme") || "light",
};

// ── DOM Helpers ───────────────────────────────────────────────────────────
const $  = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function showLoading(show) {
  const overlay = $("#loadingOverlay");
  if (show) overlay.classList.add("active");
  else overlay.classList.remove("active");
}

// ── Theme ─────────────────────────────────────────────────────────────────
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const icon = $("#themeIcon");
  if (theme === "dark") {
    icon.className = "bi bi-sun-fill";
  } else {
    icon.className = "bi bi-moon-fill";
  }
  localStorage.setItem("nutriTheme", theme);
  state.theme = theme;
}

function toggleTheme() {
  applyTheme(state.theme === "light" ? "dark" : "light");
}

// ── Section Navigation ────────────────────────────────────────────────────
function showSection(name) {
  state.currentSection = name;

  // Hide all sections
  $$(".content-section").forEach((s) => s.classList.remove("active"));
  // Show requested
  const target = $(`#section-${name}`);
  if (target) {
    target.classList.add("active");
    // Scroll to main content smoothly
    $("#mainContent").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // Update nav active state
  $$(".nav-link").forEach((link) => link.classList.remove("active"));
  $$(".nav-link").forEach((link) => {
    if (link.getAttribute("onclick") && link.getAttribute("onclick").includes(`'${name}'`)) {
      link.classList.add("active");
    }
  });

  // Lazy-init sections on first show
  if (name === "dashboard") initDashboard();
  if (name === "mealplan") loadMealPlan("vegetarian_2000", $('[data-plan="vegetarian_2000"]'));
  if (name === "family" && state.familyMembers.length === 0) addFamilyMember();
}

// ── Chat ──────────────────────────────────────────────────────────────────
function appendMessage(role, text, time) {
  const chatBody = $("#chatBody");
  const row = document.createElement("div");
  row.className = `msg-row ${role === "user" ? "user" : ""}`;

  const avatarHtml =
    role === "user"
      ? `<div class="msg-avatar-sm user-av"><i class="bi bi-person-fill"></i></div>`
      : `<div class="msg-avatar-sm bot"><i class="bi bi-robot"></i></div>`;

  const formattedText = formatBotText(text);
  const timeStr = time || new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

  row.innerHTML = `
    ${avatarHtml}
    <div>
      <div class="msg-bubble ${role === "user" ? "user" : "bot"}">${formattedText}</div>
      <div class="msg-time">${timeStr}</div>
    </div>
  `;
  chatBody.appendChild(row);
  chatBody.scrollTop = chatBody.scrollHeight;
}

function showTypingIndicator() {
  const chatBody = $("#chatBody");
  const el = document.createElement("div");
  el.className = "msg-row typing-indicator";
  el.id = "typingIndicator";
  el.innerHTML = `
    <div class="msg-avatar-sm bot"><i class="bi bi-robot"></i></div>
    <div class="msg-bubble bot">
      <div class="dot-flashing"><span></span><span></span><span></span></div>
    </div>
  `;
  chatBody.appendChild(el);
  chatBody.scrollTop = chatBody.scrollHeight;
}

function removeTypingIndicator() {
  const el = $("#typingIndicator");
  if (el) el.remove();
}

function formatBotText(text) {
  // Simple markdown-like formatting
  return text
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.*?)\*/g, "<em>$1</em>")
    .replace(/^### (.+)$/gm, "<h4>$1</h4>")
    .replace(/^## (.+)$/gm, "<h4>$1</h4>")
    .replace(/^# (.+)$/gm, "<h4>$1</h4>")
    .replace(/^- (.+)$/gm, "<li>$1</li>")
    .replace(/(<li>.*<\/li>)/gs, "<ul>$1</ul>")
    .replace(/\n{2,}/g, "<br><br>")
    .replace(/\n/g, "<br>");
}

async function sendMessage() {
  const input = $("#chatInput");
  const text = input.value.trim();
  if (!text) return;

  input.value = "";
  input.disabled = true;
  $("#sendBtn").disabled = true;

  // Hide quick prompts after first message
  const qp = $("#quickPrompts");
  if (qp) qp.style.display = "none";

  appendMessage("user", text);
  showTypingIndicator();

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text }),
    });
    const data = await res.json();
    removeTypingIndicator();
    if (data.reply) {
      appendMessage("bot", data.reply, data.timestamp);
    } else {
      appendMessage("bot", "⚠️ Something went wrong. Please try again.");
    }
  } catch (err) {
    removeTypingIndicator();
    appendMessage("bot", "⚠️ Network error. Please check your connection and try again.");
  }

  input.disabled = false;
  $("#sendBtn").disabled = false;
  input.focus();
}

function sendQuick(prompt) {
  $("#chatInput").value = prompt;
  sendMessage();
}

async function clearChat() {
  await fetch("/api/clear-chat", { method: "POST" });
  const chatBody = $("#chatBody");
  chatBody.innerHTML = "";
  // Re-show quick prompts
  const qp = $("#quickPrompts");
  if (qp) qp.style.display = "flex";
  loadGreeting();
}

async function loadGreeting() {
  try {
    const res = await fetch("/api/greeting");
    const data = await res.json();
    appendMessage("bot", data.message);
  } catch {
    appendMessage("bot", "👋 Namaste! I'm NutriBot. How can I help you with your nutrition today?");
  }
}

// ── BMI & TDEE Calculator ─────────────────────────────────────────────────
async function calculateBMITDEE() {
  const weight   = parseFloat($("#bmiWeight").value);
  const height   = parseFloat($("#bmiHeight").value);
  const age      = parseInt($("#bmiAge").value);
  const gender   = $("#bmiGender").value;
  const activity = $("#bmiActivity").value;

  if (!weight || !height || !age || weight <= 0 || height <= 0 || age <= 0) {
    alert("Please fill in all fields with valid values.");
    return;
  }

  showLoading(true);

  try {
    const [bmiRes, tdeeRes] = await Promise.all([
      fetch("/api/bmi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weight, height }),
      }),
      fetch("/api/tdee", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weight, height, age, gender, activity }),
      }),
    ]);

    const bmiData  = await bmiRes.json();
    const tdeeData = await tdeeRes.json();

    renderBMIResult(bmiData);
    renderTDEEResult(tdeeData);

    $("#bmiResults").classList.remove("d-none");
    $("#bmiPlaceholder").style.display = "none";
  } catch (err) {
    alert("Error calculating results. Please try again.");
  } finally {
    showLoading(false);
  }
}

function renderBMIResult(data) {
  if (data.error) { alert(data.error); return; }

  const gauge    = $("#bmiGauge");
  const valEl    = $("#bmiValue");
  const catEl    = $("#bmiCategory");
  const adviceEl = $("#bmiAdvice");

  valEl.textContent = data.bmi;
  catEl.textContent = data.category;
  catEl.style.color = data.color;
  gauge.style.borderColor = data.color;
  adviceEl.textContent = data.advice;

  // Animate gauge
  gauge.style.transform = "scale(0.8)";
  setTimeout(() => { gauge.style.transition = "transform 0.4s ease"; gauge.style.transform = "scale(1)"; }, 50);
}

function renderTDEEResult(data) {
  if (data.error) return;
  const grid = $("#tdeeGrid");
  grid.innerHTML = `
    <div class="tdee-item maintenance">
      <div class="tdee-label">Maintenance</div>
      <div class="tdee-val">${data.maintenance} kcal</div>
    </div>
    <div class="tdee-item loss">
      <div class="tdee-label">Weight Loss</div>
      <div class="tdee-val">${data.loss} kcal</div>
    </div>
    <div class="tdee-item gain">
      <div class="tdee-label">Muscle Gain</div>
      <div class="tdee-val">${data.gain} kcal</div>
    </div>
    <div class="tdee-item">
      <div class="tdee-label">BMR (Base)</div>
      <div class="tdee-val">${data.bmr} kcal</div>
    </div>
  `;
}

// ── Meal Plan ─────────────────────────────────────────────────────────────
async function loadMealPlan(planKey, btnEl) {
  // Toggle active button
  $$(".plan-selector-btn").forEach((b) => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");

  showLoading(true);
  try {
    const res  = await fetch("/api/meal-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan_key: planKey }),
    });
    const data = await res.json();
    renderMealPlan(data.plan, data.totals);
  } catch {
    $("#mealPlanBody").innerHTML = "<p class='text-danger'>Failed to load meal plan.</p>";
  } finally {
    showLoading(false);
  }
}

function renderMealPlan(plan, totals) {
  const body = $("#mealPlanBody");
  const mealEmojis = { Breakfast: "🌅", "Mid-Morning": "🍎", Lunch: "🍱", "Evening Snack": "☕", Dinner: "🌙", "Post-Dinner": "🌛" };

  let html = `<h6 class="card-title-sm mb-4"><i class="bi bi-calendar-check me-2"></i>${plan.label}</h6>`;
  plan.meals.forEach((meal) => {
    const emoji = mealEmojis[meal.name] || "🍽️";
    html += `
      <div class="meal-row">
        <div>
          <span class="meal-time-badge">${emoji} ${meal.name}</span>
        </div>
        <div>
          <div class="meal-food">${meal.food}</div>
          <div class="meal-macros">
            <span class="macro-chip kcal">🔥 ${meal.calories} kcal</span>
            <span class="macro-chip prot">💪 ${meal.protein}g protein</span>
            <span class="macro-chip carb">🌾 ${meal.carbs}g carbs</span>
            <span class="macro-chip fat">💧 ${meal.fat}g fat</span>
          </div>
        </div>
      </div>
    `;
  });
  body.innerHTML = html;

  // Show plan totals
  const summaryCard = $("#planSummaryCard");
  summaryCard.style.display = "block";
  $("#planTotals").innerHTML = `
    <div class="plan-total-row"><span>🔥 Total Calories</span><strong>${totals.calories} kcal</strong></div>
    <div class="plan-total-row"><span>💪 Protein</span><strong>${totals.protein}g</strong></div>
    <div class="plan-total-row"><span>🌾 Carbohydrates</span><strong>${totals.carbs}g</strong></div>
    <div class="plan-total-row"><span>💧 Fat</span><strong>${totals.fat}g</strong></div>
  `;
}

async function generateAIMealPlan() {
  const goal = $("#aiGoal").value;
  const diet = $("#aiDiet").value;
  const prompt = `Generate a detailed one-day ${diet} meal plan for ${goal}. Include breakfast, mid-morning snack, lunch, evening snack, and dinner. For each meal, provide the food items and approximate calories, protein, carbs, and fat in grams. Focus on Indian foods.`;

  showSection("chat");
  setTimeout(() => {
    $("#chatInput").value = prompt;
    sendMessage();
  }, 300);
}

// ── Family Profiles ───────────────────────────────────────────────────────
function addFamilyMember() {
  const id = ++state.memberIdCounter;
  state.familyMembers.push(id);
  const container = $("#familyMemberForms");

  const formEl = document.createElement("div");
  formEl.className = "family-member-form";
  formEl.id = `familyForm-${id}`;
  formEl.innerHTML = `
    <button class="remove-btn" onclick="removeFamilyMember(${id})" title="Remove">
      <i class="bi bi-x-circle-fill"></i>
    </button>
    <div class="row g-2 mb-2">
      <div class="col-6">
        <input type="text" class="form-control form-control-sm" id="fname-${id}" placeholder="Name" value="Member ${id}" />
      </div>
      <div class="col-6">
        <select class="form-select form-select-sm" id="fgender-${id}">
          <option value="male">Male</option>
          <option value="female">Female</option>
        </select>
      </div>
    </div>
    <div class="row g-2 mb-2">
      <div class="col-4">
        <input type="number" class="form-control form-control-sm" id="fage-${id}" placeholder="Age" min="1" max="120" />
      </div>
      <div class="col-4">
        <input type="number" class="form-control form-control-sm" id="fweight-${id}" placeholder="Weight (kg)" min="10" max="300" step="0.1" />
      </div>
      <div class="col-4">
        <input type="number" class="form-control form-control-sm" id="fheight-${id}" placeholder="Height (cm)" min="50" max="250" />
      </div>
    </div>
    <div>
      <select class="form-select form-select-sm" id="factivity-${id}">
        <option value="sedentary">Sedentary</option>
        <option value="light">Light Activity</option>
        <option value="moderate" selected>Moderate</option>
        <option value="active">Active</option>
        <option value="very_active">Very Active</option>
      </select>
    </div>
  `;
  container.appendChild(formEl);
}

function removeFamilyMember(id) {
  state.familyMembers = state.familyMembers.filter((m) => m !== id);
  const el = $(`#familyForm-${id}`);
  if (el) el.remove();
}

async function analyzeFamilyProfiles() {
  if (state.familyMembers.length === 0) {
    alert("Please add at least one family member.");
    return;
  }

  const members = [];
  let valid = true;

  state.familyMembers.forEach((id) => {
    const name   = $(`#fname-${id}`)?.value || `Member ${id}`;
    const age    = parseInt($(`#fage-${id}`)?.value);
    const weight = parseFloat($(`#fweight-${id}`)?.value);
    const height = parseFloat($(`#fheight-${id}`)?.value);
    const gender = $(`#fgender-${id}`)?.value || "male";
    const activity = $(`#factivity-${id}`)?.value || "moderate";

    if (!age || !weight || !height) { valid = false; return; }
    members.push({ name, age, weight, height, gender, activity });
  });

  if (!valid) { alert("Please fill in Age, Weight, and Height for all family members."); return; }

  showLoading(true);
  try {
    const res  = await fetch("/api/family-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ members }),
    });
    const data = await res.json();
    renderFamilyProfiles(data.profiles);
  } catch {
    alert("Failed to analyze family profiles.");
  } finally {
    showLoading(false);
  }
}

function renderFamilyProfiles(profiles) {
  const container = $("#familyResults");
  if (!profiles || profiles.length === 0) {
    container.innerHTML = "<p class='text-muted'>No profiles to display.</p>";
    return;
  }

  let html = "";
  profiles.forEach((p) => {
    const bmi      = p.bmi;
    const tdee     = p.tdee;
    const genderIcon = p.gender === "female" ? "bi-gender-female" : "bi-gender-male";
    const genderColor = p.gender === "female" ? "#ec4899" : "#3b82d4";

    html += `
      <div class="family-profile-card">
        <div class="d-flex justify-content-between align-items-start mb-2">
          <div>
            <div class="family-name">
              <i class="bi ${genderIcon} me-1" style="color:${genderColor}"></i>${p.name}
            </div>
            <div class="family-sub">Age: ${p.age} · ${p.gender || ""}</div>
          </div>
          <div class="text-end">
            <span class="macro-chip kcal fw-700" style="font-size:0.8rem;">BMI: ${bmi.bmi}</span>
            <div style="color:${bmi.color}; font-size:0.78rem; font-weight:600; margin-top:2px;">${bmi.category}</div>
          </div>
        </div>
        <div class="row g-2 mt-1">
          <div class="col-6 col-md-3">
            <div class="tdee-item maintenance">
              <div class="tdee-label">Maintenance</div>
              <div class="tdee-val" style="font-size:0.95rem;">${tdee.maintenance}</div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="tdee-item loss">
              <div class="tdee-label">For Loss</div>
              <div class="tdee-val" style="font-size:0.95rem;">${tdee.loss}</div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="tdee-item gain">
              <div class="tdee-label">For Gain</div>
              <div class="tdee-val" style="font-size:0.95rem;">${tdee.gain}</div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="tdee-item">
              <div class="tdee-label">BMR</div>
              <div class="tdee-val" style="font-size:0.95rem;">${tdee.bmr}</div>
            </div>
          </div>
        </div>
        <p class="text-muted small mt-2 mb-0">
          <i class="bi bi-info-circle me-1"></i>${bmi.advice}
        </p>
      </div>
    `;
  });

  container.innerHTML = html;
}

// ── Dashboard ─────────────────────────────────────────────────────────────
function initDashboard() {
  drawWeeklyChart();
}

function drawWeeklyChart() {
  const container = $("#weeklyChart");
  if (!container) return;

  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  // Simulated weekly data with randomized variation
  const base = 1900;
  const values = days.map(() => base + Math.floor(Math.random() * 400 - 100));
  const max = Math.max(...values);

  let html = "";
  days.forEach((day, i) => {
    const pct = Math.round((values[i] / (max * 1.1)) * 100);
    html += `
      <div class="week-bar-wrap">
        <div class="week-bar" style="height:${pct}%" title="${values[i]} kcal"></div>
        <span class="week-label">${day}</span>
      </div>
    `;
  });
  container.innerHTML = html;
}

// ── Tip Rotator ───────────────────────────────────────────────────────────
const TIPS = [
  "🥛 Drink at least 8 glasses of water daily",
  "🥦 Fill half your plate with vegetables",
  "⏰ Don't skip breakfast — it boosts metabolism",
  "🧂 Limit sodium to under 2300mg/day",
  "🌾 Choose whole grains over refined carbs",
  "🫀 Include omega-3 fats from flaxseeds & walnuts",
  "🍋 Add lemon to water for extra Vitamin C",
  "🫚 Use ghee sparingly — it's calorie-dense",
  "🌿 Methi (fenugreek) helps manage blood sugar",
  "🧘 Mindful eating reduces overeating by 20%",
  "🥗 Sprouts are a powerhouse of plant protein",
  "☀️ Get 15 min of sun daily for Vitamin D",
];

let tipIndex = 0;
function rotateTip() {
  const list = $("#tipList");
  if (!list) return;
  tipIndex = (tipIndex + 1) % TIPS.length;
  const items = list.querySelectorAll("li");
  if (items.length > 0) {
    items[0].style.opacity = "0";
    setTimeout(() => {
      items[0].textContent = TIPS[tipIndex];
      items[0].style.transition = "opacity 0.5s";
      items[0].style.opacity = "1";
    }, 300);
  }
}

// ── Initialization ────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  // Apply saved theme
  applyTheme(state.theme);

  // Theme toggle button
  $("#themeToggle").addEventListener("click", toggleTheme);

  // Hide hero on nav click
  $$(".nav-link").forEach((link) => {
    link.addEventListener("click", () => {
      const hero = $("#heroBanner");
      if (hero) {
        hero.style.display = "none";
        $(".stats-row").style.display = "none";
      }
    });
  });

  // Load greeting
  loadGreeting();

  // Rotate tips every 8 seconds
  setInterval(rotateTip, 8000);

  // Chat input: handle Enter key (already in HTML, redundant safety)
  const chatInput = $("#chatInput");
  if (chatInput) {
    chatInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });
  }
});
