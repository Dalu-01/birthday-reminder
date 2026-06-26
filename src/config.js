// src/config.js - Centralized Configuration Management
// No hardcoded credentials in application code. All sensitive configuration
// is loaded from localStorage or injected at build/deploy time.

const CONFIG_KEY = "ycm_app_config";

export function getConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveConfig(config) {
  if (config && typeof config === "object") {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } else {
    localStorage.removeItem(CONFIG_KEY);
  }
}

export function getServiceConfig() {
  return getConfig().services || null;
}

export function saveServiceConfig(services) {
  const config = getConfig();
  if (services && typeof services === "object") {
    config.services = services;
  } else {
    delete config.services;
  }
  saveConfig(config);
}

export function getEmailJsConfig() {
  return getServiceConfig()?.emailjs || null;
}

export function saveEmailJsConfig(emailConfig) {
  const services = getServiceConfig() || {};
  if (emailConfig) {
    services.emailjs = emailConfig;
  } else {
    delete services.emailjs;
  }
  saveServiceConfig(services);
}

export function getCloudinaryConfig() {
  return getServiceConfig()?.cloudinary || null;
}

export function saveCloudinaryConfig(cloudConfig) {
  const services = getServiceConfig() || {};
  if (cloudConfig) {
    services.cloudinary = cloudConfig;
  } else {
    delete services.cloudinary;
  }
  saveServiceConfig(services);
}

export function getFirebaseConfig() {
  return getServiceConfig()?.firebase || null;
}

export function saveFirebaseConfig(fbConfig) {
  const services = getServiceConfig() || {};
  if (fbConfig && typeof fbConfig === "object") {
    services.firebase = fbConfig;
  } else {
    delete services.firebase;
  }
  saveServiceConfig(services);
}
