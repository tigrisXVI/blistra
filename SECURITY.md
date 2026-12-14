# Security

Blistra holds information about people's medicines, so security problems matter.

**Found a problem?** Write to tigrisedicesimo@gmail.com before telling anyone else. You will get an answer within a week. Please don't test on other people's accounts or data: create your own account and circle.

## How the data is protected

- The database rules (`firestore.rules`) run on Google's servers: only the members of a circle can read its people, medicines and doses. Not even the administrator can.
- Invite codes expire after 7 days and can be renewed at any time; the old code stops working at once.
- A member cannot add other people to a circle: everyone joins by themselves, with a code.
- The page runs only its own scripts (no third-party CDN) under a strict Content Security Policy; every text from the database is escaped before it is drawn.
- The rules are tested automatically at every change (`tests/regole.test.mjs`).
