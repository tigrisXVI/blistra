// Tests of firestore.rules, run against the Firebase emulator.
// On GitHub they run by themselves at every push (.github/workflows/regole.yml).
// On a computer: npm i firebase-tools @firebase/rules-unit-testing firebase
//                npx firebase emulators:exec --only firestore --project demo-blistra "node --test tests/regole.test.mjs"
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, serverTimestamp, Timestamp, arrayUnion } from "firebase/firestore";

let env;
const days = n => Timestamp.fromMillis(Date.now() + n * 86400000);

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-blistra", firestore: { rules: readFileSync("firestore.rules", "utf8") } });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await setDoc(doc(db, "families/f1"), { name: "Rossi", inviteCode: "GOODCODE", inviteExp: Date.now() + 86400000, memberIds: ["marta"], members: { marta: { name: "Marta" } }, patients: {}, createdBy: "marta" });
    await setDoc(doc(db, "invites/GOODCODE"), { familyId: "f1", createdBy: "marta", expiresAt: days(5) });
    await setDoc(doc(db, "invites/OLDCODE1"), { familyId: "f1", createdBy: "marta", expiresAt: days(-1) });
    await setDoc(doc(db, "invites/LEGACY01"), { familyId: "f1", createdBy: "marta" });
    await setDoc(doc(db, "families/f1/meds/m1"), { name: "Cardioaspirina", patientId: "p1", times: ["08:00"], days: [0, 1, 2, 3, 4, 5, 6] });
    await setDoc(doc(db, "admins/boss"), { since: 1 });
    await setDoc(doc(db, "families/f2"), { name: "Bianchi", memberIds: ["anna", "piero"], members: {}, patients: {}, createdBy: "anna", adminView: true, adminViewAt: 1 });
    await setDoc(doc(db, "families/f2/meds/m9"), { name: "Eutirox", patientId: "p9", times: ["07:00"], days: [0] });
  });
});

const as = uid => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
const join = (uid, code) => updateDoc(doc(as(uid), "families/f1"), { memberIds: arrayUnion(uid), ["members." + uid]: { name: "X" }, joinCode: code });

test("nobody signed out reads a circle or its medicines", async () => {
  await assertFails(getDoc(doc(as(null), "families/f1")));
  await assertFails(getDoc(doc(as(null), "families/f1/meds/m1")));
});
test("a stranger cannot read the circle", async () => {
  await assertFails(getDoc(doc(as("eve"), "families/f1")));
  await assertFails(getDoc(doc(as("eve"), "families/f1/meds/m1")));
});
test("a member reads the medicines", async () => {
  await assertSucceeds(getDoc(doc(as("marta"), "families/f1/meds/m1")));
});
test("joining works with a valid code", async () => { await assertSucceeds(join("luca", "GOODCODE")); });
test("joining fails with an expired code", async () => { await assertFails(join("luca", "OLDCODE1")); });
test("joining fails with an old code without expiry", async () => { await assertFails(join("luca", "LEGACY01")); });
test("joining fails with a made-up code", async () => { await assertFails(join("luca", "NOPE1234")); });
test("a member cannot add someone else", async () => {
  await assertFails(updateDoc(doc(as("marta"), "families/f1"), { memberIds: arrayUnion("eve"), "members.eve": { name: "Eve" } }));
});
test("a new invite must expire within 8 days", async () => {
  await assertSucceeds(setDoc(doc(as("marta"), "invites/NEWCODE1"), { familyId: "f1", createdBy: "marta", expiresAt: days(7) }));
  await assertFails(setDoc(doc(as("marta"), "invites/NEWCODE2"), { familyId: "f1", createdBy: "marta", expiresAt: days(30) }));
  await assertFails(setDoc(doc(as("marta"), "invites/NEWCODE3"), { familyId: "f1", createdBy: "marta" }));
});
test("a stranger cannot make invites for a circle", async () => {
  await assertFails(setDoc(doc(as("eve"), "invites/EVECODE1"), { familyId: "f1", createdBy: "eve", expiresAt: days(7) }));
});
test("invite codes cannot be listed", async () => {
  const { collection, getDocs } = await import("firebase/firestore");
  await assertFails(getDocs(collection(as("eve"), "invites")));
});
test("only the administrator writes the public page", async () => {
  await assertFails(setDoc(doc(as("marta"), "site/public"), { v: 1, look: {}, texts: {}, updatedBy: "x" }));
});
test("a member renews the invite code", async () => {
  await assertSucceeds(updateDoc(doc(as("marta"), "families/f1"), { inviteCode: "NEWCODE9", inviteExp: Date.now() + 7 * 86400000 }));
  await assertSucceeds(deleteDoc(doc(as("marta"), "invites/GOODCODE")));
});

test("the administrator cannot read a circle that did not allow it", async () => {
  await assertFails(getDoc(doc(as("boss"), "families/f1")));
  await assertFails(getDoc(doc(as("boss"), "families/f1/meds/m1")));
});
test("the administrator reads a circle that allowed it", async () => {
  await assertSucceeds(getDoc(doc(as("boss"), "families/f2")));
  await assertSucceeds(getDoc(doc(as("boss"), "families/f2/meds/m9")));
});
test("only the creator of a circle switches administrator access", async () => {
  await assertFails(updateDoc(doc(as("piero"), "families/f2"), { adminView: false }));
  await assertSucceeds(updateDoc(doc(as("anna"), "families/f2"), { adminView: false }));
  await assertSucceeds(updateDoc(doc(as("marta"), "families/f1"), { adminView: true, adminViewAt: Date.now() }));
});
test("the administrator cannot change a circle's data", async () => {
  await assertFails(updateDoc(doc(as("boss"), "families/f2/meds/m9"), { name: "Altro" }));
  await assertFails(updateDoc(doc(as("boss"), "families/f2"), { name: "Altro" }));
});
test("every administrator visit is logged and the family sees it", async () => {
  await assertSucceeds(addDoc(collection(as("boss"), "families/f2/audit"), { by: "boss", at: serverTimestamp(), what: "Ha aperto la cerchia" }));
  await assertFails(addDoc(collection(as("boss"), "families/f1/audit"), { by: "boss", at: serverTimestamp(), what: "x" }));
  await assertFails(addDoc(collection(as("eve"), "families/f2/audit"), { by: "eve", at: serverTimestamp(), what: "x" }));
  const { getDocs } = await import("firebase/firestore");
  await assertSucceeds(getDocs(collection(as("anna"), "families/f2/audit")));
  await assertFails(getDocs(collection(as("boss"), "families/f2/audit")));
});

test("the administrator can list only the circles that allowed it", async () => {
  const { getDocs, query, where } = await import("firebase/firestore");
  await assertSucceeds(getDocs(query(collection(as("boss"), "families"), where("adminView", "==", true))));
  await assertFails(getDocs(collection(as("boss"), "families")));
  await assertFails(getDocs(query(collection(as("eve"), "families"), where("adminView", "==", true))));
});
