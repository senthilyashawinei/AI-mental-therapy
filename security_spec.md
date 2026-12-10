# Haven Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and its subcollections (`sessions`, `messages`, `moodLogs`, `thoughtRecords`) belongs strictly to `userId` where `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Master Gate on Messages**: A `TherapyMessage` cannot exist without an existing parent `TherapySession` owned by `request.auth.uid`.
3. **Immutability & Temporal Integrity**: `createdAt` must equal `request.time` on creation and never change on update. `updatedAt` must equal `request.time` on both creation and update. Messages, mood logs, and thought records are immutable once created.
4. **No Shadow Fields & Bounded Strings/Lists**: Every document enforces exact `keys().hasAll(...)` and `keys().hasOnly(...)`, strict `.size()` bounds on all strings, and bounded arrays (`emotions <= 5`, `keyThemes <= 6`).
5. **No Blanket List Scraping**: `allow list` on `/users` is `false`; all subcollection `allow list` rules explicitly enforce `resource.data.userId == request.auth.uid`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Cross-user session read/write**: User B attempts to `get`/`create` under `/users/userA/sessions/s1`.
2. **Unverified email write**: User with `email_verified: false` attempts to create a `MoodLog`.
3. **Identity spoofing**: User A creates `/users/userA/sessions/s1` with `userId: "userB"`.
4. **Shadow field injection**: User A sends `isAdmin: true` or `extraField: "x"` in `UserProfile` create.
5. **Update-gap bypass**: User A attempts to mutate `createdAt` or `userId` during `TherapySession` update.
6. **Orphaned message write**: User A creates a message under `/users/userA/sessions/nonexistent/messages/m1`.
7. **ID poisoning**: User A writes to `/users/userA/moodLogs/${"a".repeat(200)}`.
8. **Content exhaustion (Denial of Wallet)**: User A writes a 20,000-char string to `TherapyMessage.content`.
9. **Unbounded array injection**: User A sends 12 items in `MoodLog.emotions` or non-string first element `[123]`.
10. **Client timestamp forgery**: User A sends `createdAt` from 1999 instead of `request.time`.
11. **Invalid enum modality**: User A writes `modality: "invalid_mode"` in `TherapySession`.
12. **Blanket user directory scan**: Any signed-in user attempts `list` on `/users`.
