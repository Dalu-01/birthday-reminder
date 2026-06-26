// src/app.js - Dashboard Hub and Graphics Generator Controller
// Powered by Unified DB Layer + Canvas Rendering System

import {
  initDatabase,
  subscribeToMembers,
  subscribeToResponses,
  getAdminPassword,
  setAdminPassword,
  addMember,
  updateMember,
  deleteMember,
  deleteResponse,
  deleteAllResponses,
  markAllResponsesRead,
  getFirebaseConfig,
  saveFirebaseConfig,
  isFirebaseActive
} from "./db.js";

// Global Application State
let adminPassword = "media2026";
let allMembers = [];
let allResponses = [];
let settings = {
  remind5Days: true,
  remind3Days: true,
  remind1Day: true
};

// State for Card Graphics Generator
let activeCardMember = null;
let cardPhotoImg = null; // Caches loaded Image object to avoid redownloading
let cardLogoImg = null;  // Caches loaded YCM Logo
let cardGeneratorParams = {
  template: "royal-gold",
  scale: 1.0,
  xOffset: 0,
  yOffset: 0,
  textOffset: 0,
  title: "Happy Birthday!"
};

// ===================================================
// Initialization
// ===================================================
document.addEventListener("DOMContentLoaded", async () => {
  // Load local settings
  loadSettings();
  
  // Set date in header
  updateHeaderDate();

  // Try to connect to Database
  const connected = await initDatabase();
  updateFirebaseStatusIndicator(connected);

  // Load the current admin password from DB
  adminPassword = await getAdminPassword();

  // Setup core page click events
  setupEventListeners();

  // Restore dashboard session if active
  if (sessionStorage.getItem("ycmLoggedIn") === "true") {
    showDashboard();
  }
});

function loadSettings() {
  const saved = localStorage.getItem("ycm_settings");
  if (saved) {
    settings = JSON.parse(saved);
  }
  document.getElementById("set-remind-5").checked = settings.remind5Days;
  document.getElementById("set-remind-3").checked = settings.remind3Days;
  document.getElementById("set-remind-1").checked = settings.remind1Day;

  // Restore Firebase settings values in form
  const fbConfig = getFirebaseConfig();
  if (fbConfig) {
    document.getElementById("set-fb-apikey").value = fbConfig.apiKey || "";
    document.getElementById("set-fb-projectid").value = fbConfig.projectId || "";
    document.getElementById("set-fb-authdomain").value = fbConfig.authDomain || "";
    document.getElementById("set-fb-storagebucket").value = fbConfig.storageBucket || "";
  }
}

function saveSettings() {
  localStorage.setItem("ycm_settings", JSON.stringify(settings));
}

function updateHeaderDate() {
  const now = new Date();
  document.getElementById("header-current-date").textContent = now.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  });
}

function updateFirebaseStatusIndicator(connected) {
  const indicator = document.getElementById("fb-connection-status");
  if (connected && isFirebaseActive()) {
    indicator.innerHTML = `<i class="fas fa-circle-check" style="color:var(--success);"></i> Cloud Database (Firestore Active)`;
    indicator.style.color = "var(--success)";
  } else {
    indicator.innerHTML = `<i class="fas fa-circle-xmark" style="color:var(--text-muted);"></i> Local Database (Offline Mode)`;
    indicator.style.color = "var(--text-secondary)";
  }
}

// ===================================================
// Authentication Logic
// ===================================================
function handleLogin() {
  const passwordInput = document.getElementById("login-password");
  const errorMsg = document.getElementById("login-error-msg");
  const loginCard = document.querySelector(".login-card");

  if (passwordInput.value === adminPassword) {
    sessionStorage.setItem("ycmLoggedIn", "true");
    passwordInput.value = "";
    errorMsg.style.display = "none";
    
    // Login Confetti
    if (typeof confetti === "function") {
      confetti({ particleCount: 120, spread: 60, origin: { y: 0.6 } });
    }
    
    showDashboard();
  } else {
    errorMsg.textContent = "Access denied. Incorrect credentials.";
    errorMsg.style.display = "block";
    passwordInput.value = "";
    
    // Shake Animation
    loginCard.classList.remove("login-shake");
    void loginCard.offsetWidth; // Trigger reflow
    loginCard.classList.add("login-shake");
  }
}

function handleLogout() {
  sessionStorage.removeItem("ycmLoggedIn");
  document.getElementById("login-screen").classList.add("active");
  document.getElementById("dashboard-screen").classList.remove("active");
}

function showDashboard() {
  document.getElementById("login-screen").classList.remove("active");
  document.getElementById("dashboard-screen").classList.add("active");
  
  // Subscribe to DB collections
  subscribeToMembers((members) => {
    allMembers = members;
    calculateStats();
    renderReminders();
    renderMembersList();
    populateCardGeneratorDropdown();
  });
  
  subscribeToResponses((responses) => {
    allResponses = responses;
    renderNotifications();
  });
}

// ===================================================
// Core Event Binds
// ===================================================
function setupEventListeners() {
  // Login Triggers
  document.getElementById("login-btn").addEventListener("click", handleLogin);
  document.getElementById("login-password").addEventListener("keypress", (e) => {
    if (e.key === "Enter") handleLogin();
  });
  document.getElementById("logout-btn").addEventListener("click", handleLogout);

  // Tab switching
  const tabs = [
    { btn: "nav-btn-upcoming", section: "section-upcoming" },
    { btn: "nav-btn-graphics", section: "section-graphics" },
    { btn: "nav-btn-members", section: "section-members" },
    { btn: "nav-btn-notifications", section: "section-notifications" },
    { btn: "nav-btn-settings", section: "section-settings" }
  ];
  tabs.forEach(tab => {
    document.getElementById(tab.btn).addEventListener("click", () => switchTab(tab.btn, tab.section));
  });

  // Upcoming reminders refresh
  document.getElementById("btn-refresh-reminders").addEventListener("click", renderReminders);

  // Search & sorting directory
  document.getElementById("member-search-input").addEventListener("input", renderMembersList);
  document.getElementById("member-sort-select").addEventListener("change", renderMembersList);

  // Settings: alert triggers checkbox changes
  document.getElementById("set-remind-5").addEventListener("change", (e) => {
    settings.remind5Days = e.target.checked;
    saveSettings();
    renderReminders();
  });
  document.getElementById("set-remind-3").addEventListener("change", (e) => {
    settings.remind3Days = e.target.checked;
    saveSettings();
    renderReminders();
  });
  document.getElementById("set-remind-1").addEventListener("change", (e) => {
    settings.remind1Day = e.target.checked;
    saveSettings();
    renderReminders();
  });

  // Settings: Firebase Connection Form
  document.getElementById("settings-firebase-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const apiKey = document.getElementById("set-fb-apikey").value.trim();
    const projectId = document.getElementById("set-fb-projectid").value.trim();
    const authDomain = document.getElementById("set-fb-authdomain").value.trim();
    const storageBucket = document.getElementById("set-fb-storagebucket").value.trim();

    if (apiKey && projectId && authDomain) {
      const config = { apiKey, projectId, authDomain, storageBucket };
      saveFirebaseConfig(config);
      showToast("Attempting to connect to Firebase database...", "info");
      
      const success = await initDatabase();
      updateFirebaseStatusIndicator(success);
      if (success) {
        showToast("Connected to Cloud Firebase!", "success");
      } else {
        showToast("Connection failed, reverted to Local DB", "error");
      }
    } else {
      // Disconnect
      saveFirebaseConfig(null);
      await initDatabase();
      updateFirebaseStatusIndicator(false);
      showToast("Disconnected from Firebase. Using Local DB.", "warning");
    }
  });

  // Settings: Password Change Form
  document.getElementById("settings-password-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const oldPass = document.getElementById("set-pass-old").value;
    const newPass = document.getElementById("set-pass-new").value;

    if (oldPass !== adminPassword) {
      showToast("Current password is incorrect.", "error");
      return;
    }
    if (newPass.length < 4) {
      showToast("Password must be at least 4 characters.", "error");
      return;
    }

    try {
      await setAdminPassword(newPass);
      adminPassword = newPass;
      document.getElementById("set-pass-old").value = "";
      document.getElementById("set-pass-new").value = "";
      showToast("Dashboard password updated!", "success");
    } catch (err) {
      showToast("Password update failed: " + err.message, "error");
    }
  });

  // Settings: Export JSON backup
  document.getElementById("btn-export-json").addEventListener("click", () => {
    const dataStr = JSON.stringify({ members: allMembers, exportedAt: new Date().toISOString() }, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ycm-church-backup-${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Backup JSON file exported successfully!", "success");
  });

  // Settings: Share link copy
  document.getElementById("btn-copy-registration-link").addEventListener("click", () => {
    const link = window.location.origin + "/register.html";
    navigator.clipboard.writeText(link).then(() => {
      showToast("Registration link copied to clipboard!", "success");
    }).catch(() => {
      alert("Portal Link: " + link);
    });
  });

  // Directory Stats Filters
  document.getElementById("stat-filter-all").addEventListener("click", () => filterDirectory("all"));
  document.getElementById("stat-filter-birthdays").addEventListener("click", () => filterDirectory("birthday"));
  document.getElementById("stat-filter-anniversaries").addEventListener("click", () => filterDirectory("anniversary"));

  // Directory Modal triggers
  document.getElementById("btn-add-member").addEventListener("click", () => openMemberModal());
  document.getElementById("btn-close-member-modal").addEventListener("click", closeMemberModal);
  document.getElementById("modal-member-form").addEventListener("submit", handleMemberSaveSubmit);

  // Detail Viewer modal close
  document.getElementById("btn-close-view-modal").addEventListener("click", () => {
    document.getElementById("details-viewer-modal").classList.remove("active");
  });

  // Notifications log triggers
  document.getElementById("btn-mark-all-read").addEventListener("click", async () => {
    await markAllResponsesRead(allResponses);
    showToast("All notifications marked as read.", "success");
  });
  document.getElementById("btn-delete-all-notifications").addEventListener("click", async () => {
    if (confirm("Permanently clear the notification logs?")) {
      await deleteAllResponses(allResponses);
      showToast("Notification logs cleared.", "warning");
    }
  });

  // Graphics Generator slider logic
  document.getElementById("gen-member-select").addEventListener("change", handleGeneratorMemberChange);
  
  const templateBtns = document.querySelectorAll(".template-btn");
  templateBtns.forEach(btn => {
    btn.addEventListener("click", (e) => {
      templateBtns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      cardGeneratorParams.template = btn.dataset.template;
      
      // Auto-set standard greeting
      const selectEl = document.getElementById("gen-member-select");
      const member = allMembers.find(m => m.id === selectEl.value);
      if (member) {
        const type = member.birthday ? "birthday" : "anniversary";
        if (type === "birthday") {
          cardGeneratorParams.title = "Happy Birthday!";
        } else {
          cardGeneratorParams.title = "Happy Anniversary!";
        }
        document.getElementById("gen-title-input").value = cardGeneratorParams.title;
      }
      
      drawGeneratorCard();
    });
  });

  // Slider inputs
  bindSlider("slider-scale", "val-scale", "scale", true);
  bindSlider("slider-yoffset", "val-yoffset", "yOffset");
  bindSlider("slider-xoffset", "val-xoffset", "xOffset");
  bindSlider("slider-textoffset", "val-textoffset", "textOffset");
  
  document.getElementById("gen-title-input").addEventListener("input", (e) => {
    cardGeneratorParams.title = e.target.value;
    drawGeneratorCard();
  });

  document.getElementById("btn-download-card").addEventListener("click", downloadCelebrationCard);
}

function bindSlider(sliderId, valueSpanId, paramName, isFloat = false) {
  const slider = document.getElementById(sliderId);
  const span = document.getElementById(valueSpanId);
  
  slider.addEventListener("input", (e) => {
    const val = isFloat ? parseFloat(e.target.value) : parseInt(e.target.value);
    span.textContent = val;
    cardGeneratorParams[paramName] = val;
    drawGeneratorCard();
  });
}

function switchTab(activeBtnId, activeSectionId) {
  document.querySelectorAll(".nav-btn").forEach(btn => btn.classList.remove("active"));
  document.querySelectorAll(".content-section").forEach(s => s.classList.remove("active"));
  
  document.getElementById(activeBtnId).classList.add("active");
  document.getElementById(activeSectionId).classList.add("active");

  // Redraw canvas if entering graphics mode
  if (activeSectionId === "section-graphics") {
    setTimeout(drawGeneratorCard, 100);
  }
}

// ===================================================
// Core Analytics calculation
// ===================================================
let directoryFilter = "all";

function calculateStats() {
  const birthdays = allMembers.filter(m => m.birthday).length;
  const anniversaries = allMembers.filter(m => m.anniversary).length;
  
  document.getElementById("stat-total-count").textContent = allMembers.length;
  document.getElementById("stat-birthday-count").textContent = birthdays;
  document.getElementById("stat-anniversary-count").textContent = anniversaries;
}

function filterDirectory(filter) {
  directoryFilter = filter;
  
  document.querySelectorAll(".stat-card").forEach(c => c.classList.remove("active"));
  if (filter === "all") document.getElementById("stat-filter-all").classList.add("active");
  if (filter === "birthday") document.getElementById("stat-filter-birthdays").classList.add("active");
  if (filter === "anniversary") document.getElementById("stat-filter-anniversaries").classList.add("active");

  renderMembersList();
}

// ===================================================
// Upcoming Celebrations Engine
// ===================================================
function renderReminders() {
  const container = document.getElementById("reminder-cards-container");
  const noState = document.getElementById("no-reminders-state");
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const reminders = calculateUpcomingReminders(today);
  container.innerHTML = "";

  if (reminders.length === 0) {
    container.style.display = "none";
    noState.style.display = "block";
    return;
  }

  container.style.display = "grid";
  noState.style.display = "none";

  reminders.forEach(rem => {
    const card = document.createElement("div");
    card.className = "glass-panel reminder-card";
    
    const isUrgent = rem.daysUntil <= 1;
    if (isUrgent) card.classList.add("urgent");

    const daysText = rem.daysUntil === 0
      ? "🔥 Today!"
      : rem.daysUntil === 1
        ? "Tomorrow"
        : `In ${rem.daysUntil} Days`;

    const countdownClass = isUrgent ? "reminder-countdown urgent-alert" : "reminder-countdown";

    const waMessage = buildReminderMessage(rem);
    const waLink = buildWhatsAppLink(rem.member.phone, waMessage);

    // Photos Thumbnail Grid
    let photosHtml = "";
    if (rem.member.photos && rem.member.photos.length > 0) {
      photosHtml = `
        <div class="photo-previews-grid" style="margin-top:12px; margin-bottom:12px;">
          ${rem.member.photos.map(url => `
            <img src="${url}" class="preview-thumb" style="width:68px; height:68px; object-fit:cover; margin:0;" onclick="openDetailsModal('${rem.member.id}')">
          `).join("")}
        </div>
      `;
    }

    card.innerHTML = `
      <div class="reminder-card-header">
        <span class="card-pill ${rem.type}">${rem.type === "birthday" ? "🎂 Birthday" : "💑 Anniversary"}</span>
        <span class="${countdownClass}">${daysText}</span>
      </div>
      <h3 class="reminder-name">${rem.member.name}</h3>
      <span class="member-position-tag" style="align-self:flex-start;">${rem.member.position || "Member"}</span>
      
      <div class="card-date" style="margin-top:10px; font-size:13px;">
        <i class="fas fa-calendar-day"></i> ${formatDateLabel(rem.date)} (${getDayOfWeek(rem.date)})
      </div>

      ${photosHtml}

      <div class="reminder-msg-preview">${waMessage}</div>

      <div class="card-actions">
        <a href="${waLink}" target="_blank" class="btn btn-whatsapp">
          <i class="fab fa-whatsapp"></i> WhatsApp
        </a>
        <button class="btn btn-primary" onclick="triggerEmailReminder('${rem.member.id}', '${rem.type}', ${rem.daysUntil})">
          <i class="fas fa-envelope"></i> Email
        </button>
        <button class="btn btn-secondary" onclick="logReminderAction('${rem.member.id}', '${rem.type}')" title="Mark Done">
          <i class="fas fa-check"></i> Log
        </button>
      </div>
    `;

    container.appendChild(card);
  });
}

function calculateUpcomingReminders(today) {
  const list = [];
  const currentYear = today.getFullYear();

  allMembers.forEach(m => {
    if (m.birthday) {
      const nextDate = getNextDateOccurrence(m.birthday, currentYear, today);
      const diffMs = nextDate - today;
      const daysUntil = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      
      if (shouldShowReminder(daysUntil)) {
        list.push({ id: `bday-${m.id}`, member: m, type: "birthday", date: m.birthday, daysUntil });
      }
    }
    
    if (m.anniversary) {
      const nextDate = getNextDateOccurrence(m.anniversary, currentYear, today);
      const diffMs = nextDate - today;
      const daysUntil = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

      if (shouldShowReminder(daysUntil)) {
        list.push({ id: `anni-${m.id}`, member: m, type: "anniversary", date: m.anniversary, daysUntil });
      }
    }
  });

  return list.sort((a, b) => a.daysUntil - b.daysUntil);
}

function shouldShowReminder(days) {
  if (days === 0) return true; // Always show current day
  if (days < 0 || days > 7) return false;

  return (settings.remind5Days && days === 5) ||
         (settings.remind3Days && days === 3) ||
         (settings.remind1Day && days === 1);
}

function getNextDateOccurrence(dateStr, year, today) {
  const d = new Date(dateStr);
  const thisYearOccurrence = new Date(year, d.getMonth(), d.getDate());
  thisYearOccurrence.setHours(0, 0, 0, 0);

  if (thisYearOccurrence < today) {
    return new Date(year + 1, d.getMonth(), d.getDate());
  }
  return thisYearOccurrence;
}

function buildReminderMessage(reminder) {
  const { member, type, daysUntil } = reminder;
  const timeframe = daysUntil === 0 ? "today!" : daysUntil === 1 ? "tomorrow" : `in ${daysUntil} days`;
  
  if (type === "birthday") {
    return `Hello ${member.name}! 🎂\nYour birthday is coming up ${timeframe}.\n\nPlease send the Media Team:\n1. Your preferred celebration photo (up to 3)\n2. Confirm your full spelling of name & state of origin.\n\nReply to this message! 📱`;
  } else {
    return `Hello ${member.name}! 💑\nYour wedding anniversary is coming up ${timeframe}.\n\nPlease send the Media Team:\n1. A couple photo of you & ${member.spouse || "spouse"}\n2. Confirm your full names.\n\nReply to this message! 📱`;
  }
}

function buildWhatsAppLink(phoneNum, text) {
  let cleaned = (phoneNum || "").replace(/\D/g, "");
  // Default Nigeria prefix if missing
  if (cleaned.startsWith("0") && !cleaned.startsWith("234")) {
    cleaned = "234" + cleaned.substring(1);
  }
  const encoded = encodeURIComponent(text);
  return cleaned ? `https://wa.me/${cleaned}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

// Dynamic Email Reminder
window.triggerEmailReminder = async function(memberId, type, daysUntil) {
  const member = allMembers.find(m => m.id === memberId);
  if (!member || !member.email) {
    showToast("This member does not have an email address recorded. Use WhatsApp instead.", "warning");
    return;
  }

  showToast(`Sending reminder email to ${member.name}...`, "info");

  try {
    if (!window.emailjs) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://cdn.jsdelivr.net/npm/@emailjs/browser@4/dist/email.min.js";
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
      });
    }

    const templateParams = {
      to_email: member.email,
      member_name: member.name,
      event_type: type === "birthday" ? "Birthday" : "Anniversary",
      event_date: type === "birthday" ? member.birthday : member.anniversary,
      days_until: daysUntil,
      phone: member.phone || "N/A",
      position: member.position || "Member"
    };

    await window.emailjs.send(
      EMAILJS_SERVICE_ID,
      EMAILJS_TEMPLATE_ID,
      templateParams,
      { publicKey: EMAILJS_PUBLIC_KEY }
    );

    showToast(`Reminder email sent successfully to ${member.name}!`, "success");
  } catch (err) {
    console.error("EmailJS fail:", err);
    showToast("EmailJS send failed: " + err.message, "error");
  }
};

window.logReminderAction = function(memberId, type) {
  showToast("Milestone outreach response logged.", "success");
};

// ===================================================
// Directory Management Panel
// ===================================================
function renderMembersList() {
  const container = document.getElementById("members-list-container");
  container.innerHTML = "";

  let list = [...allMembers];

  // 1. Filter
  if (directoryFilter === "birthday") {
    list = list.filter(m => m.birthday);
  } else if (directoryFilter === "anniversary") {
    list = list.filter(m => m.anniversary);
  }

  // 2. Search
  const searchVal = document.getElementById("member-search-input").value.trim().toLowerCase();
  if (searchVal) {
    list = list.filter(m => m.name && m.name.toLowerCase().includes(searchVal));
  }

  // 3. Sort
  const sortBy = document.getElementById("member-sort-select").value;
  if (sortBy === "alpha") {
    list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  } else if (sortBy === "position") {
    list.sort((a, b) => (a.position || "").localeCompare(b.position || ""));
  } else {
    // Newest: Reverse original Firestore snapshot sorting
    list.reverse();
  }

  if (list.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1/-1; text-align:center; padding:48px; color:var(--text-secondary);">
        <h3>No Members Found</h3>
        <p style="margin-top:8px;">Add profiles or adjust your search.</p>
      </div>
    `;
    return;
  }

  list.forEach(member => {
    const card = document.createElement("div");
    card.className = "glass-panel member-directory-card";

    // Avatar visual
    let avatarHtml = `<div class="member-avatar-fallback"><i class="fas fa-user"></i></div>`;
    if (member.photos && member.photos.length > 0) {
      avatarHtml = `<img src="${member.photos[0]}" class="member-avatar" alt="Avatar">`;
    }

    card.innerHTML = `
      <div class="member-info-row" onclick="openDetailsModal('${member.id}')">
        ${avatarHtml}
        <div class="member-details">
          <h4 class="member-name">${member.name}</h4>
          <div class="member-meta">
            <span class="member-position-tag">${member.position || "Member"}</span>
            <span>📍 ${member.state || "N/A"}</span>
          </div>
        </div>
      </div>
      <div class="member-actions">
        <button class="member-action-btn edit" onclick="openMemberModal('${member.id}')" title="Edit"><i class="fas fa-pen-to-square"></i></button>
        <button class="member-action-btn delete" onclick="triggerMemberDelete('${member.id}')" title="Delete"><i class="fas fa-trash-can"></i></button>
      </div>
    `;

    container.appendChild(card);
  });
}

// Modal Member Save
async function handleMemberSaveSubmit(e) {
  e.preventDefault();
  const id = document.getElementById("modal-member-id").value;
  const name = document.getElementById("modal-name").value.trim();
  const phone = document.getElementById("modal-phone").value.trim();
  const email = document.getElementById("modal-email").value.trim();
  const position = document.getElementById("modal-position").value;
  const state = document.getElementById("modal-state").value.trim();
  const birthday = document.getElementById("modal-birthday").value;
  const anniversary = document.getElementById("modal-anniversary").value;
  const spouse = document.getElementById("modal-spouse").value.trim();

  const data = { name, phone, email, position, state, birthday, anniversary, spouse };

  try {
    if (id) {
      await updateMember(id, data);
      showToast("Member profile updated!", "success");
    } else {
      await addMember(data);
      showToast("New member profile created!", "success");
    }
    closeMemberModal();
  } catch (err) {
    showToast("Failed to save: " + err.message, "error");
  }
}

window.triggerMemberDelete = async function(id) {
  if (confirm("Are you sure you want to delete this member profile?")) {
    try {
      await deleteMember(id);
      showToast("Member profile deleted.", "warning");
    } catch (err) {
      showToast("Delete failed: " + err.message, "error");
    }
  }
};

// Modal handlers
function openMemberModal(memberId = null) {
  const modal = document.getElementById("member-form-modal");
  const form = document.getElementById("modal-member-form");
  const title = document.getElementById("member-modal-title");

  form.reset();
  document.getElementById("modal-member-id").value = "";

  if (memberId) {
    const member = allMembers.find(m => m.id === memberId);
    title.innerHTML = `<i class="fas fa-user-pen"></i> Edit Directory Profile`;
    document.getElementById("modal-member-id").value = member.id;
    document.getElementById("modal-name").value = member.name || "";
    document.getElementById("modal-phone").value = member.phone || "";
    document.getElementById("modal-email").value = member.email || "";
    document.getElementById("modal-position").value = member.position || "";
    document.getElementById("modal-state").value = member.state || "";
    document.getElementById("modal-birthday").value = member.birthday || "";
    document.getElementById("modal-anniversary").value = member.anniversary || "";
    document.getElementById("modal-spouse").value = member.spouse || "";
  } else {
    title.innerHTML = `<i class="fas fa-user-plus"></i> Add Directory Profile`;
  }
  modal.classList.add("active");
}

function closeMemberModal() {
  document.getElementById("member-form-modal").classList.remove("active");
}

// Viewer details modal
window.openDetailsModal = function(id) {
  const m = allMembers.find(x => x.id === id);
  if (!m) return;

  document.getElementById("view-name").textContent = m.name || "N/A";
  document.getElementById("view-position-tag").textContent = m.position || "Member";
  document.getElementById("view-phone-txt").textContent = m.phone || "N/A";
  document.getElementById("view-email-txt").textContent = m.email || "N/A";
  document.getElementById("view-state-txt").textContent = m.state || "N/A";
  document.getElementById("view-birthday-txt").textContent = m.birthday ? formatDateLabel(m.birthday) : "N/A";
  document.getElementById("view-anniversary-txt").textContent = m.anniversary ? formatDateLabel(m.anniversary) : "N/A";

  const spouseRow = document.getElementById("view-spouse-row");
  if (m.anniversary && m.spouse) {
    spouseRow.style.display = "flex";
    document.getElementById("view-spouse-txt").textContent = m.spouse;
  } else {
    spouseRow.style.display = "none";
  }

  const container = document.getElementById("view-avatar-container");
  if (m.photos && m.photos.length > 0) {
    container.innerHTML = `<img src="${m.photos[0]}" class="view-avatar">`;
  } else {
    container.innerHTML = `<div class="member-avatar-fallback" style="width:90px; height:90px; font-size:36px; margin-bottom:12px;"><i class="fas fa-user"></i></div>`;
  }

  document.getElementById("details-viewer-modal").classList.add("active");
};

// ===================================================
// Notifications Logs Hub
// ===================================================
function renderNotifications() {
  const container = document.getElementById("notifications-list-container");
  const noState = document.getElementById("no-notifications-state");

  container.innerHTML = "";

  if (allResponses.length === 0) {
    container.style.display = "none";
    noState.style.display = "block";
    return;
  }

  container.style.display = "grid";
  noState.style.display = "none";

  allResponses.forEach(resp => {
    const card = document.createElement("div");
    card.className = "glass-panel response-card";
    if (!resp.read) card.classList.add("unread");
    if (resp.type === "anniversary") card.classList.add("anniversary");

    let tags = [];
    if (resp.hasPictures) tags.push("Images Attached");
    if (resp.hasState) tags.push("State Confirmed");
    if (resp.hasName) tags.push("Profile Confirmed");

    const dateStr = formatDateLabel(resp.date);

    card.innerHTML = `
      <button class="response-delete-btn" onclick="triggerNotificationDelete('${resp.id}')"><i class="fas fa-times"></i></button>
      <div class="response-card-icon" onclick="openDetailsModal('${resp.memberId}')" style="cursor:pointer;">
        <i class="fas fa-${resp.type === "birthday" ? "birthday-cake" : "heart"}"></i>
      </div>
      <div class="response-card-body">
        <h4 class="response-title" onclick="openDetailsModal('${resp.memberId}')">${resp.memberName}</h4>
        <div class="response-meta">
          <span>${resp.type === "birthday" ? "🎂 Birthday Registry" : "💑 Anniversary Registry"}</span> • 
          <span>${dateStr}</span>
        </div>
        <div class="response-tags">
          ${tags.map(t => `<span class="response-tag-pill">${t}</span>`).join("")}
        </div>
        ${resp.notes ? `<p class="response-notes">${resp.notes}</p>` : ""}
      </div>
    `;

    container.appendChild(card);
  });
}

window.triggerNotificationDelete = async function(id) {
  try {
    await deleteResponse(id);
    showToast("Notification deleted.", "warning");
  } catch (err) {
    showToast("Delete failed.", "error");
  }
};

// ===================================================
// Celebration Graphics Card Generator Engine
// ===================================================
function populateCardGeneratorDropdown() {
  const select = document.getElementById("gen-member-select");
  const previousVal = select.value;
  select.innerHTML = "";

  if (allMembers.length === 0) {
    select.innerHTML = `<option value="">— No Members Available —</option>`;
    return;
  }

  allMembers.forEach(m => {
    const option = document.createElement("option");
    option.value = m.id;
    option.textContent = `${m.name} (${m.position || "Member"})`;
    select.appendChild(option);
  });

  if (previousVal && allMembers.some(m => m.id === previousVal)) {
    select.value = previousVal;
  } else {
    // Select first and trigger load
    select.value = allMembers[0].id;
  }
  
  handleGeneratorMemberChange();
}

async function handleGeneratorMemberChange() {
  const select = document.getElementById("gen-member-select");
  const m = allMembers.find(x => x.id === select.value);
  if (!m) return;

  activeCardMember = m;
  cardPhotoImg = null; // Clear image cache

  // Auto update title greeting based on milestone type
  const type = m.birthday ? "birthday" : "anniversary";
  cardGeneratorParams.title = type === "birthday" ? "Happy Birthday!" : "Happy Anniversary!";
  document.getElementById("gen-title-input").value = cardGeneratorParams.title;

  drawGeneratorCard();
}

// Main rendering routing
async function drawGeneratorCard() {
  const canvas = document.getElementById("card-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  
  // Clear Canvas
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (!activeCardMember) {
    // Draw empty placeholder info
    ctx.fillStyle = "#1e1e2f";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 32px Inter";
    ctx.textAlign = "center";
    ctx.fillText("Select a member profile to render card preview", canvas.width / 2, canvas.height / 2);
    return;
  }

  // Pre-load Logo if missing
  if (!cardLogoImg) {
    cardLogoImg = new Image();
    cardLogoImg.src = "ycm-logo.png";
    await new Promise((resolve) => {
      cardLogoImg.onload = resolve;
      cardLogoImg.onerror = () => {
        console.warn("Branding logo missing on canvas draw");
        resolve();
      };
    });
  }

  // Load Member photo if missing
  if (!cardPhotoImg && activeCardMember.photos && activeCardMember.photos.length > 0) {
    const tempImg = new Image();
    tempImg.crossOrigin = "anonymous";
    tempImg.src = activeCardMember.photos[0];
    
    showToast("Loading member portrait...", "info");

    await new Promise((resolve) => {
      tempImg.onload = () => {
        cardPhotoImg = tempImg;
        resolve();
      };
      tempImg.onerror = () => {
        console.error("Failed to load image with CORS settings: " + activeCardMember.photos[0]);
        // Revert to placeholder drawing
        cardPhotoImg = null;
        resolve();
      };
    });
  }

  // Template drawing routes
  switch (cardGeneratorParams.template) {
    case "royal-gold":
      drawRoyalGoldTemplate(ctx, canvas);
      break;
    case "aurora-liquid":
      drawAuroraLiquidTemplate(ctx, canvas);
      break;
    case "confetti-splash":
      drawConfettiSplashTemplate(ctx, canvas);
      break;
    case "minimalist-portrait":
      drawMinimalistTemplate(ctx, canvas);
      break;
  }
}

// 1. Royal Gold Template
function drawRoyalGoldTemplate(ctx, canvas) {
  const w = canvas.width;
  const h = canvas.height;

  // Background Gradient
  const grad = ctx.createRadialGradient(w/2, h/2, 100, w/2, h/2, w);
  grad.addColorStop(0, "#080c18");
  grad.addColorStop(1, "#030408");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Gold dust background glitters
  ctx.fillStyle = "rgba(212, 175, 55, 0.15)";
  for (let i = 0; i < 40; i++) {
    const size = Math.random() * 4 + 2;
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }

  // Circular Gold border
  const centerX = w / 2;
  const centerY = h / 2 - 100 + cardGeneratorParams.yOffset;
  const radius = 240;

  ctx.strokeStyle = "rgba(212, 175, 55, 0.6)";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius + 10, 0, Math.PI*2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(212, 175, 55, 0.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius + 22, 0, Math.PI*2);
  ctx.stroke();

  // Draw Photo
  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.clip();

  if (cardPhotoImg) {
    const scale = cardGeneratorParams.scale;
    const imgW = cardPhotoImg.width * scale;
    const imgH = cardPhotoImg.height * scale;
    // Draw centered on frame
    ctx.drawImage(
      cardPhotoImg,
      centerX - imgW / 2 + cardGeneratorParams.xOffset,
      centerY - imgH / 2,
      imgW,
      imgH
    );
  } else {
    // Fallback placeholder
    ctx.fillStyle = "#1c1c2e";
    ctx.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);
    ctx.fillStyle = "#d4af37";
    ctx.font = "bold 80px Outfit";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(activeCardMember.name.split(" ").map(n => n[0]).join(""), centerX, centerY);
  }
  ctx.restore();

  // Draw Branding Logo Watermark
  if (cardLogoImg) {
    ctx.drawImage(cardLogoImg, w/2 - 40, 50, 80, 80);
  }

  // Draw Typography text details
  const textYBase = h - 280 + cardGeneratorParams.textOffset;

  // Title greeting
  ctx.shadowColor = "rgba(212,175,55,0.4)";
  ctx.shadowBlur = 10;
  ctx.fillStyle = "#d4af37";
  ctx.font = "bold 56px Outfit";
  ctx.textAlign = "center";
  ctx.fillText(cardGeneratorParams.title.toUpperCase(), w/2, textYBase);

  // Name
  ctx.shadowBlur = 0; // reset
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 78px Outfit";
  ctx.fillText(activeCardMember.name, w/2, textYBase + 100);

  // Position
  ctx.fillStyle = "#d4af37";
  ctx.font = "bold 32px Inter";
  ctx.fillText(activeCardMember.position || "Member", w/2, textYBase + 160);

  // Small footer branding
  ctx.fillStyle = "rgba(255,255,255,0.2)";
  ctx.font = "500 20px Inter";
  ctx.fillText("YCM MEDIA TEAM • IKEJA CHAPEL", w/2, h - 60);
}

// 2. Liquid Aurora Template
function drawAuroraLiquidTemplate(ctx, canvas) {
  const w = canvas.width;
  const h = canvas.height;

  // Rich neon HSL background mesh
  const grad1 = ctx.createLinearGradient(0, 0, w, h);
  grad1.addColorStop(0, "#4a1256");
  grad1.addColorStop(0.5, "#0b0c26");
  grad1.addColorStop(1, "#12546a");
  ctx.fillStyle = grad1;
  ctx.fillRect(0, 0, w, h);

  // Ambient fluid circular spotlights
  ctx.fillStyle = "rgba(0, 242, 255, 0.08)";
  ctx.beginPath();
  ctx.arc(100, 100, 300, 0, Math.PI*2);
  ctx.fill();
  ctx.fillStyle = "rgba(244, 63, 94, 0.06)";
  ctx.beginPath();
  ctx.arc(w - 100, h - 100, 400, 0, Math.PI*2);
  ctx.fill();

  const centerX = w / 2;
  const centerY = h / 2 - 110 + cardGeneratorParams.yOffset;
  const radius = 240;

  // Glassmorphic panel behind profile photo
  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius + 20, 0, Math.PI*2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Profile clip
  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.clip();

  if (cardPhotoImg) {
    const scale = cardGeneratorParams.scale;
    const imgW = cardPhotoImg.width * scale;
    const imgH = cardPhotoImg.height * scale;
    ctx.drawImage(cardPhotoImg, centerX - imgW / 2 + cardGeneratorParams.xOffset, centerY - imgH / 2, imgW, imgH);
  } else {
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(centerX - radius, centerY - radius, radius*2, radius*2);
  }
  ctx.restore();

  // Branding watermark
  if (cardLogoImg) {
    ctx.drawImage(cardLogoImg, w/2 - 40, 50, 80, 80);
  }

  const textYBase = h - 280 + cardGeneratorParams.textOffset;

  // Title greeting
  ctx.fillStyle = "#00f2ff";
  ctx.font = "bold 56px Outfit";
  ctx.textAlign = "center";
  ctx.fillText(cardGeneratorParams.title, w/2, textYBase);

  // Name (Neon glow look)
  ctx.shadowColor = "#00f2ff";
  ctx.shadowBlur = 15;
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 78px Outfit";
  ctx.fillText(activeCardMember.name, w/2, textYBase + 100);

  // Position
  ctx.shadowBlur = 0; // reset
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = "600 32px Inter";
  ctx.fillText(activeCardMember.position || "Member", w/2, textYBase + 160);

  // Footer branding
  ctx.fillStyle = "rgba(255,255,255,0.15)";
  ctx.font = "500 20px Inter";
  ctx.fillText("YCM MEDIA TEAM • IKEJA CHAPEL", w/2, h - 60);
}

// 3. Confetti Splash Template
function drawConfettiSplashTemplate(ctx, canvas) {
  const w = canvas.width;
  const h = canvas.height;

  // Light playful background
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#fdfbf7");
  grad.addColorStop(1, "#f3f8fa");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Confetti vectors
  const colors = ["#458AD9", "#fbbf24", "#10b981", "#f43f5e", "#a855f7"];
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const width = Math.random() * 12 + 6;
    const height = Math.random() * 6 + 4;
    const angle = Math.random() * Math.PI;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
    ctx.fillRect(-width/2, -height/2, width, height);
    ctx.restore();
  }

  // Rounded Square Photo clip
  const centerX = w / 2;
  const centerY = h / 2 - 110 + cardGeneratorParams.yOffset;
  const side = 460;
  const r = 24; // border radius

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(centerX - side/2 + r, centerY - side/2);
  ctx.arcTo(centerX + side/2, centerY - side/2, centerX + side/2, centerY + side/2, r);
  ctx.arcTo(centerX + side/2, centerY + side/2, centerX - side/2, centerY + side/2, r);
  ctx.arcTo(centerX - side/2, centerY + side/2, centerX - side/2, centerY - side/2, r);
  ctx.arcTo(centerX - side/2, centerY - side/2, centerX + side/2, centerY - side/2, r);
  ctx.closePath();

  // Shadow under photo box
  ctx.shadowColor = "rgba(0,0,0,0.12)";
  ctx.shadowBlur = 20;
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.shadowBlur = 0; // reset
  
  ctx.clip();

  if (cardPhotoImg) {
    const scale = cardGeneratorParams.scale;
    const imgW = cardPhotoImg.width * scale;
    const imgH = cardPhotoImg.height * scale;
    ctx.drawImage(cardPhotoImg, centerX - imgW / 2 + cardGeneratorParams.xOffset, centerY - imgH / 2, imgW, imgH);
  } else {
    ctx.fillStyle = "#eaeaea";
    ctx.fillRect(centerX - side/2, centerY - side/2, side, side);
  }
  ctx.restore();

  // Branding watermark
  if (cardLogoImg) {
    ctx.drawImage(cardLogoImg, w/2 - 40, 50, 80, 80);
  }

  const textYBase = h - 280 + cardGeneratorParams.textOffset;

  // Title greeting
  ctx.fillStyle = "#f43f5e";
  ctx.font = "bold 56px Outfit";
  ctx.textAlign = "center";
  ctx.fillText(cardGeneratorParams.title, w/2, textYBase);

  // Name
  ctx.fillStyle = "#0f0f1a";
  ctx.font = "900 78px Outfit";
  ctx.fillText(activeCardMember.name, w/2, textYBase + 100);

  // Position
  ctx.fillStyle = "#458AD9";
  ctx.font = "bold 32px Inter";
  ctx.fillText(activeCardMember.position || "Member", w/2, textYBase + 160);

  // Footer branding
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.font = "600 20px Inter";
  ctx.fillText("YCM MEDIA TEAM • IKEJA CHAPEL", w/2, h - 60);
}

// 4. Minimalist Portrait Template
function drawMinimalistTemplate(ctx, canvas) {
  const w = canvas.width;
  const h = canvas.height;

  // Soft cream background
  ctx.fillStyle = "#FAF8F5";
  ctx.fillRect(0, 0, w, h);

  // Offset Photo Box (Classic Art Layout)
  const centerX = w / 2;
  const centerY = h / 2 - 80 + cardGeneratorParams.yOffset;
  const sideW = 440;
  const sideH = 550;

  ctx.save();
  ctx.beginPath();
  ctx.rect(centerX - sideW/2, centerY - sideH/2, sideW, sideH);
  
  // Shadow
  ctx.shadowColor = "rgba(0,0,0,0.06)";
  ctx.shadowBlur = 15;
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.shadowBlur = 0; // reset
  
  ctx.clip();

  if (cardPhotoImg) {
    const scale = cardGeneratorParams.scale;
    const imgW = cardPhotoImg.width * scale;
    const imgH = cardPhotoImg.height * scale;
    ctx.drawImage(cardPhotoImg, centerX - imgW / 2 + cardGeneratorParams.xOffset, centerY - imgH / 2, imgW, imgH);
  } else {
    ctx.fillStyle = "#eaeaea";
    ctx.fillRect(centerX - sideW/2, centerY - sideH/2, sideW, sideH);
  }
  ctx.restore();

  // Logo watermark
  if (cardLogoImg) {
    ctx.drawImage(cardLogoImg, w - 120, 50, 70, 70);
  }

  const textYBase = h - 230 + cardGeneratorParams.textOffset;

  // Title greeting
  ctx.fillStyle = "#666";
  ctx.font = "italic 36px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(cardGeneratorParams.title, w/2, textYBase);

  // Name (Serif display style)
  ctx.fillStyle = "#111";
  ctx.font = "bold 72px Georgia, serif";
  ctx.fillText(activeCardMember.name, w/2, textYBase + 90);

  // Position
  ctx.fillStyle = "#555";
  ctx.font = "600 24px Inter";
  ctx.fillText(activeCardMember.position || "Member", w/2, textYBase + 150);

  // Subtle clean footer branding
  ctx.fillStyle = "#888";
  ctx.font = "500 18px Inter";
  ctx.fillText("YCM MEDIA TEAM • IKEJA CHAPEL", w/2, h - 60);
}

// Download Canvas Card
function downloadCelebrationCard() {
  if (!activeCardMember) return;
  
  const canvas = document.getElementById("card-canvas");
  const dataURL = canvas.toDataURL("image/jpeg", 0.95);
  
  const a = document.createElement("a");
  a.href = dataURL;
  const filename = `${activeCardMember.name.replace(/\s+/g, "_")}_celebration.jpg`;
  a.download = filename;
  a.click();
  
  showToast(`Downloaded celebration graphic: ${filename}`, "success");
}

// ===================================================
// UI Helpers
// ===================================================
function showToast(msg, type = "info") {
  const container = document.getElementById("toast-container");
  
  const toast = document.createElement("div");
  toast.className = `toast-msg show ${type}`;
  toast.innerHTML = msg;
  
  container.appendChild(toast);
  
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 400);
  }, 3500);
}

function formatDateLabel(dateStr) {
  if (!dateStr) return "N/A";
  const d = new Date(dateStr);
  return isNaN(d) ? dateStr : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function getDayOfWeek(dateStr) {
  const d = new Date(dateStr);
  return isNaN(d) ? "" : d.toLocaleDateString("en-US", { weekday: "long" });
}

// Theme management binds
window.setTheme = function(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("ycmTheme", theme);
  
  // Highlight active selector pills
  document.querySelectorAll(".theme-pill-btn").forEach(btn => {
    btn.classList.remove("active");
  });
  
  const activeBtn = document.getElementById(`tl-${theme}`);
  if (activeBtn) activeBtn.classList.add("active");
};
window.showToast = showToast;
