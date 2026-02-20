import { db, auth } from "./firebase.js";

import {
collection,
addDoc,
doc,
updateDoc,
deleteDoc,
serverTimestamp,
query,
orderBy,
onSnapshot,
getDoc,
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore.js";

export function listenLogs(onChange, onError) {
const q = query(collection(db, "logs"), orderBy("entryAt", "desc"));
return onSnapshot(
q,
(snap) => onChange(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
(err) => onError(err)
);
}

export async function addEntry(data) {
if (!auth.currentUser) throw new Error("Not logged in.");

const payload = {
name: String(data?.name || "").trim(),
cdc: String(data?.cdc || "").trim(),
phone: String(data?.phone || "").trim(),
position: String(data?.position || "").trim(),
experience: String(data?.experience || "").trim(),
};

if (!payload.name || !payload.cdc || !payload.position || !payload.experience) {
throw new Error("Name, CDC, Position, and Experience are required.");
}

await addDoc(collection(db, "logs"), {
...payload,
entryAt: serverTimestamp(),
exitAt: null,
nightCount: 0,
createdByUid: auth.currentUser.uid,
createdByEmail: auth.currentUser.email,
});
}

export async function exitRow(rowId) {
if (!auth.currentUser) throw new Error("Not logged in.");

const ref = doc(db, "logs", rowId);
const snap = await getDoc(ref);
if (!snap.exists()) return;

const r = snap.data();

if (r.exitAt) return; // already exited

if (r.createdByUid !== auth.currentUser.uid) {
throw new Error("Only owner can Exit.");
}

await updateDoc(ref, {
exitAt: serverTimestamp(),
});
}

// ✅ Admin delete (rules enforce admin)
export async function deleteRow(rowId) {
if (!auth.currentUser) throw new Error("Not logged in.");
if (!rowId) throw new Error("Missing row id.");

const ref = doc(db, "logs", rowId);
await deleteDoc(ref);
}