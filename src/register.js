// src/register.js - Member Registration Logic
// Hybrid DB writing, client-side photo compression, and email notifications.
// Service credentials are loaded from config (no hardcoded secrets).

import { initDatabase, addMember, addResponse, isFirebaseActive } from "./db.js";
import { getEmailJsConfig, getCloudinaryConfig } from "./config.js";
import { escapeHtml } from "./utils/dom.js";

// Global Form State
let uploadedPhotos = []; // Stores base64 URLs or Cloudinary links
let rawFiles = [];       // Raw File objects for cloud uploads

// Initialize Database Connection on page load
document.addEventListener("DOMContentLoaded", async () => {
  await initDatabase();
  setupEventListeners();
});

function setupEventListeners() {
  // Event Type Toggles
  document.getElementById("btn-birthday").addEventListener("click", () => selectEventType("birthday"));
  document.getElementById("btn-anniversary").addEventListener("click", () => selectEventType("anniversary"));

  // File Upload Listeners
  const birthdayDropzone = document.getElementById("birthday-dropzone");
  const birthdayInput = document.getElementById("birthday-photos-input");

  birthdayDropzone.addEventListener("click", () => birthdayInput.click());
  birthdayInput.addEventListener("change", (e) => handlePhotosSelected(e.target.files, "birthday"));

  const coupleDropzone = document.getElementById("couple-dropzone");
  const coupleInput = document.getElementById("couple-photo-input");

  coupleDropzone.addEventListener("click", () => coupleInput.click());
  coupleInput.addEventListener("change", (e) => handlePhotosSelected(e.target.files, "anniversary"));

  // Drag and Drop Listeners
  setupDragAndDrop(birthdayDropzone, "birthday");
  setupDragAndDrop(coupleDropzone, "anniversary");

  // Form Submit
  const form = document.getElementById("registration-form");
  form.addEventListener("submit", handleFormSubmit);
}

// Select milestone type
function selectEventType(type) {
  document.getElementById("reg-event-type").value = type;

  const bdayContainer = document.getElementById("birthday-fields-container");
  const anniContainer = document.getElementById("anniversary-fields-container");

  const btnBday = document.getElementById("btn-birthday");
  const btnAnni = document.getElementById("btn-anniversary");

  if (type === "birthday") {
    bdayContainer.classList.remove("hidden");
    anniContainer.classList.add("hidden");
    btnBday.classList.add("active");
    btnAnni.classList.remove("active");
  } else {
    bdayContainer.classList.add("hidden");
    anniContainer.classList.remove("hidden");
    btnBday.classList.remove("active");
    btnAnni.classList.add("active");
  }

  // Clear file caches
  uploadedPhotos = [];
  rawFiles = [];
  document.getElementById("birthday-previews-container").innerHTML = "";
  document.getElementById("couple-preview-container").innerHTML = "";

  // Trigger UI check update
  if (typeof window.checkPersonalInfo === "function") window.checkPersonalInfo();
  if (typeof window.checkBirthdayInfo === "function") window.checkBirthdayInfo();
  if (typeof window.checkAnniversaryInfo === "function") window.checkAnniversaryInfo();
}

// Drag & Drop utilities
function setupDragAndDrop(dropzone, type) {
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("drag-over");
  });

  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("drag-over");
  });

  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("drag-over");
    const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith("image/"));
    handlePhotosSelected(files, type);
  });
}

// Photo Selection and Local Compression
async function handlePhotosSelected(files, type) {
  const fileList = Array.from(files);
  const errorContainer = type === "birthday" ? "err-photos" : "err-couple-photo";

  clearError(errorContainer);

  if (type === "birthday") {
    if (uploadedPhotos.length + fileList.length > 3) {
      showError(errorContainer, "Maximum of 3 photos is allowed.");
      return;
    }
  } else {
    if (fileList.length > 1 || uploadedPhotos.length > 0) {
      showError(errorContainer, "Only 1 couple photo is allowed.");
      return;
    }
  }

  showLoading(true, "Optimizing images...");

  for (const file of fileList) {
    if (file.size > 10 * 1024 * 1024) {
      showError(errorContainer, `"${file.name}" is too large. Max size is 10MB.`);
      continue;
    }

    try {
      // Keep track of raw file for cloud uploads
      rawFiles.push(file);

      // Compress locally to Base64 for instant preview & local DB storage fallback
      const base64Str = await compressImage(file, 450, 0.7);
      uploadedPhotos.push(base64Str);

      // Render Preview Thumbnail
      renderPreview(base64Str, type);
    } catch (err) {
      console.error("Compression error:", err);
      showError(errorContainer, "Failed to optimize image.");
    }
  }

  showLoading(false);

  // Trigger UI check indicators
  if (type === "birthday") {
    if (typeof window.checkBirthdayInfo === "function") window.checkBirthdayInfo();
  } else {
    if (typeof window.checkAnniversaryInfo === "function") window.checkAnniversaryInfo();
  }
}

// Image compression helper
function compressImage(file, maxWidth = 450, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        const base64 = canvas.toDataURL("image/jpeg", quality);
        resolve(base64);
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Render Preview Thumbnail with remove action
function renderPreview(base64, type) {
  const container = document.getElementById(type === "birthday" ? "birthday-previews-container" : "couple-preview-container");

  const thumb = document.createElement("div");
  thumb.className = "preview-thumb";
  thumb.innerHTML = `
    <img src="${base64}" alt="Preview">
    <button type="button" class="preview-thumb-remove" title="Remove"><i class="fas fa-times"></i></button>
  `;

  thumb.querySelector(".preview-thumb-remove").addEventListener("click", () => {
    const idx = Array.from(container.children).indexOf(thumb);
    uploadedPhotos.splice(idx, 1);
    rawFiles.splice(idx, 1);
    thumb.remove();

    if (type === "birthday") {
      if (typeof window.checkBirthdayInfo === "function") window.checkBirthdayInfo();
    } else {
      if (typeof window.checkAnniversaryInfo === "function") window.checkAnniversaryInfo();
    }
  });

  container.appendChild(thumb);
}

// Form Submission flow
async function handleFormSubmit(e) {
  e.preventDefault();
  if (!validateForm()) return;

  const eventType = document.getElementById("reg-event-type").value;
  const name = document.getElementById("reg-name").value.trim();
  const phone = document.getElementById("reg-phone").value.trim();
  const email = document.getElementById("reg-email").value.trim();
  const state = document.getElementById("reg-state").value;
  const position = document.getElementById("reg-position").value;

  showLoading(true, "Registering member profile...");

  try {
    let finalPhotoUrls = [...uploadedPhotos]; // Defaults to compressed base64 local storage fallback

    // If Firebase is active and we have raw images, try uploading to configured media host
    if (isFirebaseActive() && rawFiles.length > 0) {
      showLoading(true, "Uploading images to media host...");
      const cloudUrls = [];
      const cloudConfig = getCloudinaryConfig();

      if (!cloudConfig) {
        throw new Error("Cloud media host is not configured. Please contact the administrator.");
      }

      const { cloudName, uploadPreset } = cloudConfig;
      const uploadUrl = `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;

      for (const file of rawFiles) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("upload_preset", uploadPreset);

        const res = await fetch(uploadUrl, { method: "POST", body: formData });
        if (!res.ok) throw new Error("Image upload failed: " + res.statusText);
        const data = await res.json();
        cloudUrls.push(data.secure_url);
      }
      finalPhotoUrls = cloudUrls;
    }

    // Build member data structure
    const memberData = {
      name,
      phone,
      email,
      state,
      position,
      eventType,
      photos: finalPhotoUrls,
    };

    if (eventType === "birthday") {
      memberData.birthday = document.getElementById("reg-dob").value;
    } else {
      memberData.anniversary = document.getElementById("reg-anniversary-date").value;
      memberData.spouse = document.getElementById("reg-spouse").value.trim();
    }

    // Write to unified DB
    const memberId = await addMember(memberData);

    // Write response notification
    const responseData = {
      memberId: memberId,
      memberName: name,
      type: eventType,
      read: false,
      notes: "Profile submitted via onboarding portal",
      hasPictures: finalPhotoUrls.length > 0,
      hasState: !!state,
      hasName: !!name
    };
    await addResponse(responseData);

    // Send EmailJS reminder notification if configured
    const emailJsConfig = getEmailJsConfig();
    if (emailJsConfig) {
      try {
        await sendEmailNotification(memberData, emailJsConfig);
      } catch (mailErr) {
        console.warn("Email alert could not be sent, continuing flow:", mailErr);
      }
    }

    // Show Success Interface
    showSuccessScreen(memberData);
    triggerConfetti();

  } catch (err) {
    console.error("Submission failed:", err);
    alert("Registration failed: " + err.message);
  } finally {
    showLoading(false);
  }
}

// EmailJS Notification
async function sendEmailNotification(member, emailConfig) {
  const { serviceId, templateId, publicKey } = emailConfig;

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
    to_email: member.email || "ycmikejamediateam@gmail.com",
    member_name: member.name,
    event_type: member.eventType === "birthday" ? "🎂 Birthday" : "💑 Anniversary",
    event_date: member.birthday || member.anniversary || "N/A",
    phone: member.phone,
    position: member.position,
    state: member.state,
    spouse: member.spouse || "N/A",
    photo_count: member.photos ? member.photos.length : 0,
    photo_links: member.photos ? member.photos.join("\n") : ""
  };

  await window.emailjs.send(
    serviceId,
    templateId,
    templateParams,
    { publicKey }
  );
}

// Client-side Validation
function validateForm() {
  let valid = true;

  const name = document.getElementById("reg-name").value.trim();
  const phone = document.getElementById("reg-phone").value.trim();
  const state = document.getElementById("reg-state").value;
  const position = document.getElementById("reg-position").value;
  const eventType = document.getElementById("reg-event-type").value;

  // Clear previous errors
  const errorElements = document.querySelectorAll(".field-error-msg");
  errorElements.forEach(el => { el.style.display = "none"; el.textContent = ""; });

  if (!name) { showError("err-name", "Full name is required."); valid = false; }
  if (!phone) { showError("err-phone", "WhatsApp number is required."); valid = false; }
  if (!state) { showError("err-state", "Please select your state."); valid = false; }
  if (!position) { showError("err-position", "Church position is required."); valid = false; }

  if (eventType === "birthday") {
    const dob = document.getElementById("reg-dob").value;
    if (!dob) { showError("err-dob", "Date of birth is required."); valid = false; }
    if (uploadedPhotos.length === 0) { showError("err-photos", "Please upload at least one celebration photo."); valid = false; }
  } else {
    const annDate = document.getElementById("reg-anniversary-date").value;
    const spouse = document.getElementById("reg-spouse").value.trim();
    if (!annDate) { showError("err-anniversary-date", "Wedding date is required."); valid = false; }
    if (!spouse) { showError("err-spouse", "Spouse's full name is required."); valid = false; }
    if (uploadedPhotos.length === 0) { showError("err-couple-photo", "Please upload a couple photo."); valid = false; }
  }

  return valid;
}

// UI Controls
function showLoading(show, message = "Uploading your details...") {
  const overlay = document.getElementById("loading-overlay");
  const title = overlay.querySelector(".loading-title");
  title.textContent = message;
  overlay.classList.toggle("visible", show);
}

function showError(id, msg) {
  const el = document.getElementById(id);
  if (el) {
    el.textContent = msg;
    el.style.display = "block";
  }
}

function clearError(id) {
  const el = document.getElementById(id);
  if (el) {
    el.textContent = "";
    el.style.display = "none";
  }
}

function triggerConfetti() {
  if (typeof confetti === "function") {
    confetti({
      particleCount: 160,
      spread: 70,
      origin: { y: 0.6 },
      colors: ["#458AD9", "#fbbf24", "#10b981", "#f43f5e"]
    });
  }
}

function showSuccessScreen(member) {
  document.getElementById("form-screen").classList.remove("active");
  document.getElementById("success-screen").classList.add("active");

  const pillsContainer = document.getElementById("success-summary-pills");
  const typeLabel = member.eventType === "birthday" ? "🎂 Birthday" : "💑 Anniversary";
  const dateStr = formatDate(member.birthday || member.anniversary);

  pillsContainer.innerHTML = `
    <span class="success-pill">${escapeHtml(member.name)}</span>
    <span class="success-pill">${escapeHtml(typeLabel)}</span>
    <span class="success-pill">📅 ${escapeHtml(dateStr)}</span>
    <span class="success-pill">📍 ${escapeHtml(member.state)}</span>
  `;
}

function resetForm() {
  document.getElementById("success-screen").classList.remove("active");
  document.getElementById("form-screen").classList.add("active");
  document.getElementById("registration-form").reset();

  selectEventType("birthday");

  uploadedPhotos = [];
  rawFiles = [];
  document.getElementById("birthday-previews-container").innerHTML = "";
  document.getElementById("couple-preview-container").innerHTML = "";

  // Clear checks
  document.getElementById("check-info").classList.remove("visible");
  document.getElementById("check-bday").classList.remove("visible");
  document.getElementById("check-anni").classList.remove("visible");

  // Reset phone prefix wrapper
  document.getElementById("phone-input-wrapper").classList.remove("show-prefix");

  window.scrollTo({ top: 0, behavior: "smooth" });
}

window.resetForm = resetForm;

function formatDate(dateStr) {
  if (!dateStr) return "N/A";
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return "N/A";
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
