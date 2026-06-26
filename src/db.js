// src/db.js - Unified Database Layer
// Supports LocalStorage fallback and cloud Firebase Firestore connectivity.
// Passwords are hashed with SHA-256 before storage.
// Credentials are loaded from config (localStorage / dynamic injection).

import {
  getFirebaseConfig,
  saveFirebaseConfig
} from "./config.js";
import { hashPassword } from "./utils/crypto.js";

const MOCK_MEMBERS = [
  {
    id: "mock-1",
    name: "Pastor Adebayo Oladele",
    position: "President",
    phone: "08033333333",
    email: "adebayo@ikejachapel.org",
    state: "Ogun",
    birthday: (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })(),
    anniversary: "",
    spouse: "",
    photos: ["https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&fit=crop&q=80"],
    createdAt: new Date().toISOString()
  },
  {
    id: "mock-2",
    name: "Brother Chukwuma Nwachukwu",
    position: "Choir",
    phone: "08066666666",
    email: "chukwuma@gmail.com",
    state: "Abia",
    birthday: (() => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })(),
    anniversary: "",
    spouse: "",
    photos: ["https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&fit=crop&q=80"],
    createdAt: new Date().toISOString()
  },
  {
    id: "mock-3",
    name: "Sister Funmilayo Balogun",
    position: "Media-Team",
    phone: "08099999999",
    email: "funmi@gmail.com",
    state: "Lagos",
    birthday: (() => {
      const d = new Date();
      d.setDate(d.getDate() + 3);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })(),
    anniversary: "",
    spouse: "",
    photos: ["https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&fit=crop&q=80"],
    createdAt: new Date().toISOString()
  },
  {
    id: "mock-4",
    name: "Mr. & Mrs. Kolawole",
    position: "Welfare",
    phone: "08055555555",
    email: "kolawole@yahoo.com",
    state: "Ondo",
    birthday: "",
    anniversary: (() => {
      const d = new Date();
      d.setDate(d.getDate() + 5);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })(),
    spouse: "Funke Kolawole",
    photos: ["https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&fit=crop&q=80"],
    createdAt: new Date().toISOString()
  }
];

const MOCK_RESPONSES = [
  {
    id: "resp-1",
    memberId: "mock-1",
    memberName: "Pastor Adebayo Oladele",
    type: "birthday",
    date: new Date().toISOString(),
    read: false,
    notes: "Submitted via registration form",
    hasPictures: true,
    hasState: true,
    hasName: true
  },
  {
    id: "resp-2",
    memberId: "mock-4",
    memberName: "Mr. & Mrs. Kolawole",
    type: "anniversary",
    date: new Date(Date.now() - 3600000 * 5).toISOString(),
    read: true,
    notes: "Anniversary details updated",
    hasPictures: true,
    hasState: true,
    hasName: true
  }
];

// Initialize localStorage DB if empty
if (!localStorage.getItem("ycm_members")) {
  localStorage.setItem("ycm_members", JSON.stringify(MOCK_MEMBERS));
}
if (!localStorage.getItem("ycm_responses")) {
  localStorage.setItem("ycm_responses", JSON.stringify(MOCK_RESPONSES));
}

let firebaseApp = null;
let firestoreDb = null;
let firebaseActive = false;
let onMembersChangeCallback = null;
let onResponsesChangeCallback = null;
let firebaseUnsubscribeMembers = null;
let firebaseUnsubscribeResponses = null;

// ==========================================
// Connection Status
// ==========================================

export function isFirebaseActive() {
  return firebaseActive;
}

// ==========================================
// Initialize Database connection
// ==========================================

export async function initDatabase() {
  const config = getFirebaseConfig();
  if (config && config.apiKey && config.projectId && config.authDomain) {
    try {
      const { initializeApp } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js");
      const { getFirestore } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");

      firebaseApp = initializeApp(config);
      firestoreDb = getFirestore(firebaseApp);
      firebaseActive = true;
      console.log("Firebase initialized successfully.");

      setupFirebaseListeners();
      return true;
    } catch (err) {
      console.error("Firebase init failed, falling back to Local Storage:", err);
      firebaseActive = false;
      setupLocalListeners();
      return false;
    }
  } else {
    firebaseActive = false;
    setupLocalListeners();
    return false;
  }
}

// ==========================================
// Listeners Setup
// ==========================================

function setupLocalListeners() {
  if (firebaseUnsubscribeMembers) firebaseUnsubscribeMembers();
  if (firebaseUnsubscribeResponses) firebaseUnsubscribeResponses();

  if (onMembersChangeCallback) {
    onMembersChangeCallback(getLocalMembers());
  }
  if (onResponsesChangeCallback) {
    onResponsesChangeCallback(getLocalResponses());
  }
}

async function setupFirebaseListeners() {
  if (!firebaseActive || !firestoreDb) return;

  try {
    const { collection, onSnapshot, query, orderBy } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");

    if (firebaseUnsubscribeMembers) firebaseUnsubscribeMembers();
    if (firebaseUnsubscribeResponses) firebaseUnsubscribeResponses();

    const qMembers = query(collection(firestoreDb, "members"), orderBy("createdAt", "asc"));
    firebaseUnsubscribeMembers = onSnapshot(qMembers, (snapshot) => {
      const members = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      if (onMembersChangeCallback) onMembersChangeCallback(members);
    }, (err) => {
      console.error("Firestore members subscribe error:", err);
      firebaseActive = false;
      setupLocalListeners();
    });

    const qResponses = query(collection(firestoreDb, "responses"), orderBy("date", "desc"));
    firebaseUnsubscribeResponses = onSnapshot(qResponses, (snapshot) => {
      const responses = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      if (onResponsesChangeCallback) onResponsesChangeCallback(responses);
    }, (err) => {
      console.error("Firestore responses subscribe error:", err);
    });
  } catch (err) {
    console.error("Failed to load Firebase Firestore module:", err);
    firebaseActive = false;
    setupLocalListeners();
  }
}

// ==========================================
// Database subscription hooks
// ==========================================

export function subscribeToMembers(callback) {
  onMembersChangeCallback = callback;
  if (firebaseActive) {
    setupFirebaseListeners();
  } else {
    setupLocalListeners();
  }
}

export function subscribeToResponses(callback) {
  onResponsesChangeCallback = callback;
  if (firebaseActive) {
    setupFirebaseListeners();
  } else {
    setupLocalListeners();
  }
}

// ==========================================
// LocalStorage DB Helpers
// ==========================================

function getLocalMembers() {
  return JSON.parse(localStorage.getItem("ycm_members") || "[]");
}

function saveLocalMembers(members) {
  localStorage.setItem("ycm_members", JSON.stringify(members));
  if (onMembersChangeCallback) onMembersChangeCallback(members);
}

function getLocalResponses() {
  return JSON.parse(localStorage.getItem("ycm_responses") || "[]");
}

function saveLocalResponses(responses) {
  localStorage.setItem("ycm_responses", JSON.stringify(responses));
  if (onResponsesChangeCallback) onResponsesChangeCallback(responses);
}

// ==========================================
// Password Management (Hashed)
// ==========================================

export async function getAdminPassword() {
  const stored = localStorage.getItem("ycm_admin_password");
  if (!stored) {
    // First run: hash and store default password
    const defaultPass = "media2026";
    const hashed = await hashPassword(defaultPass);
    localStorage.setItem("ycm_admin_password", hashed);
    return hashed;
  }
  return stored;
}

export async function setAdminPassword(newPassword) {
  const hashed = await hashPassword(newPassword);
  if (firebaseActive && firestoreDb) {
    try {
      const { doc, setDoc } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");
      await setDoc(doc(firestoreDb, "config", "admin"), { password: hashed });
    } catch (err) {
      console.error("Error writing password to Firestore:", err);
      throw err;
    }
  }
  localStorage.setItem("ycm_admin_password", hashed);
}

export async function verifyPassword(inputPassword) {
  const storedHash = await getAdminPassword();
  const inputHash = await hashPassword(inputPassword);
  return inputHash === storedHash;
}

// ==========================================
// CRUD Operations (Transparent Hybrid Mode)
// ==========================================

// Create Member
export async function addMember(member) {
  const memberData = {
    ...member,
    createdAt: new Date().toISOString()
  };

  if (firebaseActive && firestoreDb) {
    const { collection, addDoc } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");
    const docRef = await addDoc(collection(firestoreDb, "members"), memberData);
    return docRef.id;
  } else {
    const members = getLocalMembers();
    const newId = "local-" + Math.random().toString(36).substr(2, 9);
    const newMember = { id: newId, ...memberData };
    members.push(newMember);
    saveLocalMembers(members);
    return newId;
  }
}

// Update Member
export async function updateMember(id, memberData) {
  if (firebaseActive && firestoreDb) {
    const { doc, updateDoc } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");
    await updateDoc(doc(firestoreDb, "members", id), memberData);
  } else {
    const members = getLocalMembers();
    const index = members.findIndex(m => m.id === id);
    if (index !== -1) {
      // Preserve fields not provided in the update
      members[index] = { ...members[index], ...memberData };
      saveLocalMembers(members);
    } else {
      throw new Error("Member not found in local database.");
    }
  }
}

// Delete Member
export async function deleteMember(id) {
  if (firebaseActive && firestoreDb) {
    const { doc, deleteDoc } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");
    await deleteDoc(doc(firestoreDb, "members", id));
  } else {
    const members = getLocalMembers();
    const filtered = members.filter(m => m.id !== id);
    saveLocalMembers(filtered);
  }
}

// Create Notification Response
export async function addResponse(response) {
  const responseData = {
    ...response,
    date: new Date().toISOString()
  };

  if (firebaseActive && firestoreDb) {
    const { collection, addDoc } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");
    const docRef = await addDoc(collection(firestoreDb, "responses"), responseData);
    return docRef.id;
  } else {
    const responses = getLocalResponses();
    const newId = "resp-" + Math.random().toString(36).substr(2, 9);
    const newResponse = { id: newId, ...responseData };
    responses.unshift(newResponse);
    saveLocalResponses(responses);
    return newId;
  }
}

// Delete Response
export async function deleteResponse(id) {
  if (firebaseActive && firestoreDb) {
    const { doc, deleteDoc } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");
    await deleteDoc(doc(firestoreDb, "responses", id));
  } else {
    const responses = getLocalResponses();
    const filtered = responses.filter(r => r.id !== id);
    saveLocalResponses(filtered);
  }
}

// Delete All Responses
export async function deleteAllResponses(responsesArray) {
  if (firebaseActive && firestoreDb) {
    const { doc, deleteDoc } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");
    for (const r of responsesArray) {
      await deleteDoc(doc(firestoreDb, "responses", r.id));
    }
  } else {
    saveLocalResponses([]);
  }
}

// Mark All Responses Read
export async function markAllResponsesRead(responsesArray) {
  if (firebaseActive && firestoreDb) {
    const { doc, updateDoc } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");
    for (const r of responsesArray) {
      if (!r.read) {
        await updateDoc(doc(firestoreDb, "responses", r.id), { read: true });
      }
    }
  } else {
    const responses = getLocalResponses();
    responses.forEach(r => r.read = true);
    saveLocalResponses(responses);
  }
}
