# Security

Blistra holds information about people's medicines, so security problems matter.

**Found a problem?** Write to tigrisedicesimo@gmail.com before telling anyone else. You will get an answer within a week. Please don't test on other people's accounts or data: create your own account and circle.

## How the data is protected

- The database rules (`firestore.rules`) run on Google's servers: only the members of a circle can read its people, medicines and doses. The administrator can read them (never change them) only for circles whose creator turned on "Administrator access", and the app writes a line to the circle's `audit` log before showing them, which the family sees and nobody can edit or delete. The project owner can still reach the database from the Firebase console, which ignores these rules: that is a promise kept by the owner, not a lock.
- Invite codes expire after 7 days and can be renewed at any time; the old code stops working at once.
- A member cannot add other people to a circle: everyone joins by themselves, with a code.
- The page runs only its own scripts (no third-party CDN) under a strict Content Security Policy; every text from the database is escaped before it is drawn.
- The rules are tested automatically at every change (`tests/regole.test.mjs`).
