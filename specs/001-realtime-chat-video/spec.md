# Feature Specification: Real-Time Chat and Video Calling Application

**Feature Branch**: `001-realtime-chat-video`

**Created**: 2026-07-14

**Status**: Draft

**Input**: User description: "Build a real-time chat and video calling application modeled on Discord. Users sign up/log in with a display name and avatar and show online/offline status. Users create servers (named communities with optional image), become owner, and invite others via links; servers show members and online status; owners can rename servers and remove members. Servers have text and voice channels; every server starts with a default 'general' text channel; owners create/rename/delete channels and deleting a channel removes its messages. Members send text messages that appear in real time with author name, avatar, timestamp, and content; users edit/delete their own messages (edits marked); history loads on demand; typing indicators appear. Users start one-to-one direct messages with someone who shares a server, with real-time messaging, editing, and deletion. Users join voice channels for live voice/video calls (2–4 participants), toggle mic/camera, view others' video, see speaking/muted states, and leave; one-to-one video calls can also start from direct messages. Out of scope for v1: attachments, reactions, threads, roles beyond owner/member, screen sharing, mobile apps, and message search."

## Clarifications

### Session 2026-07-14

- Q: Can a server owner delete a server, and what happens to its contents? → A: Owner can delete a server; deletion cascades to channels, messages, invite links, and ends any active calls.
- Q: Can a removed (or departed) member rejoin a server via a still-valid invite link? → A: Yes — any still-valid link lets them rejoin; the owner revokes the link to prevent re-entry. No per-user ban in v1.
- Q: Is message deletion a hard delete or a retained/soft delete? → A: Hard delete — the message is permanently removed and no longer appears anywhere (no placeholder).
- Q: How are user avatars and server images provided — upload or URL? → A: Image URL only — the user supplies a link to an existing image; no file upload or image hosting in v1.
- Q: What is the offline-detection window relative to SC-003's 10s target? → A: A user's offline status MUST be detectable within 10 seconds (SC-003 unchanged); the presence staleness window MUST be ≤10s, with a shorter heartbeat interval to avoid flapping.
- Q: How does a 1:1 direct call behave when the callee is offline or does not answer? → A: The caller rings the callee for ~30 seconds; if unanswered or the callee is offline, the caller is told "not answered" and the attempt ends (no persistent missed-call record in v1).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Account creation, sign-in, and identity (Priority: P1)

A new person creates an account, sets a display name and avatar, and signs in. Once
signed in, other users can see whether they are online or offline.

**Why this priority**: Every other capability requires an authenticated identity.
Without accounts and presence, no community, messaging, or calling feature can
function. This is the foundation of the product.

**Independent Test**: Register a new account, sign out, sign back in, and confirm the
display name and avatar persist. From a second account, confirm the first user shows
as online while their session is active and offline shortly after they disconnect.

**Acceptance Scenarios**:

1. **Given** a visitor with no account, **When** they sign up with valid credentials
   and choose a display name, **Then** an account is created and they are signed in.
2. **Given** a registered user, **When** they sign in with correct credentials,
   **Then** they gain access to their servers and conversations.
3. **Given** a registered user, **When** they set or change their avatar, **Then** the
   new avatar is shown to others wherever their identity appears.
4. **Given** two users, **When** one is actively connected, **Then** the other sees
   that user marked as online, and as offline after they disconnect.
5. **Given** invalid or duplicate sign-up details, **When** the user submits them,
   **Then** the account is not created and a clear reason is shown.

---

### User Story 2 - Create servers, invite, and join (Priority: P1)

A signed-in user creates a named server (community) with an optional image and
becomes its owner. The owner generates an invite link and shares it; another user
uses the link to join. The server shows its members and their online status.

**Why this priority**: Servers are the container in which channels, messaging, and
calls live. Together with accounts and text messaging, this delivers the smallest
usable version of the product.

**Independent Test**: Create a server, generate an invite link, open it as a second
user, and confirm the second user appears in the member list with correct online
status for both members.

**Acceptance Scenarios**:

1. **Given** a signed-in user, **When** they create a server with a name (and optional
   image), **Then** the server is created and they are recorded as its owner.
2. **Given** a server owner, **When** they generate an invite link, **Then** a
   shareable link is produced that lets others join the server.
3. **Given** a user with a valid invite link, **When** they use it, **Then** they
   become a member of that server and can see its channels.
4. **Given** a server with several members, **When** a member views the member list,
   **Then** each member is shown with their current online/offline status.
5. **Given** an invalid or unusable invite link, **When** a user opens it, **Then**
   they are not added and are told the link is not valid.

---

### User Story 3 - Real-time text messaging in channels (Priority: P1)

Members open a text channel and exchange messages that appear instantly for everyone
in the channel without refreshing. Each message shows the author's name, avatar,
timestamp, and content. Authors can edit and delete their own messages, edited
messages are marked, older messages load on demand, and typing indicators show when
someone is composing.

**Why this priority**: Real-time text chat is the core value of the product and the
primary reason users open the application. Combined with accounts and servers, it
forms the MVP.

**Independent Test**: With two members in the same channel, send a message from one
and confirm it appears for the other within a moment without a manual refresh. Edit
and delete the message and confirm both actions reflect for the other member, with
the edit marked.

**Acceptance Scenarios**:

1. **Given** two members viewing the same text channel, **When** one sends a message,
   **Then** it appears for both in real time without a page refresh.
2. **Given** a message in a channel, **When** it is displayed, **Then** it shows the
   author's name, avatar, timestamp, and content.
3. **Given** a message the user authored, **When** they edit it, **Then** the updated
   content is shown to everyone and the message is marked as edited.
4. **Given** a message the user authored, **When** they delete it, **Then** it is
   removed for everyone in the channel.
5. **Given** a message the user did not author, **When** they attempt to edit or
   delete it, **Then** the action is not allowed.
6. **Given** a channel with more messages than are currently loaded, **When** the user
   requests older messages, **Then** earlier history is loaded in order.
7. **Given** a member is composing a message, **When** they are typing, **Then** other
   members viewing the channel see a typing indicator for that member.

---

### User Story 4 - Owner management of channels (Priority: P2)

A server owner organizes the server by creating, renaming, and deleting text and
voice channels. Every new server begins with a default "general" text channel.
Deleting a channel also removes its messages.

**Why this priority**: Channel management makes servers useful beyond a single
conversation, but a server is already usable via its default channel, so this follows
the core messaging slice.

**Independent Test**: As an owner, create a new text channel and a voice channel,
rename one, then delete a channel that contains messages and confirm the channel and
its messages are gone for all members.

**Acceptance Scenarios**:

1. **Given** a newly created server, **When** any member opens it, **Then** a default
   "general" text channel already exists.
2. **Given** a server owner, **When** they create a text or voice channel with a name,
   **Then** the new channel appears for all members.
3. **Given** a server owner, **When** they rename a channel, **Then** the new name is
   shown to all members.
4. **Given** a server owner, **When** they delete a channel, **Then** the channel and
   all of its messages are removed for all members.
5. **Given** a member who is not the owner, **When** they attempt to create, rename,
   or delete a channel, **Then** the action is not allowed.

---

### User Story 5 - Owner management of the server and members (Priority: P2)

A server owner renames the server and removes members who should no longer have
access.

**Why this priority**: Basic community administration is important for real use but is
not required to demonstrate the core chat experience.

**Independent Test**: As an owner, rename the server and confirm all members see the
new name; remove a member and confirm they lose access to the server and its channels.

**Acceptance Scenarios**:

1. **Given** a server owner, **When** they rename the server, **Then** the new name is
   shown to all members.
2. **Given** a server owner, **When** they remove a member, **Then** that member is no
   longer part of the server and can no longer view its channels or messages.
3. **Given** a member who is not the owner, **When** they attempt to rename the server
   or remove a member, **Then** the action is not allowed.

---

### User Story 6 - Direct messages between users (Priority: P2)

A user starts a one-to-one conversation with another user who shares at least one
server with them. Direct messages are exchanged in real time and can be edited and
deleted by their author.

**Why this priority**: Private conversations are a valued part of the experience but
are secondary to community channels for the initial release.

**Independent Test**: From two accounts that share a server, start a direct
conversation, send a message, and confirm it appears in real time for the other user;
edit and delete a message and confirm both reflect for the recipient.

**Acceptance Scenarios**:

1. **Given** two users who share a server, **When** one starts a direct conversation
   with the other, **Then** a private one-to-one conversation is available to both.
2. **Given** an open direct conversation, **When** one user sends a message, **Then**
   it appears for the other in real time without a refresh.
3. **Given** a direct message the user authored, **When** they edit or delete it,
   **Then** the change is reflected for the other participant, with edits marked.
4. **Given** two users who do not share any server, **When** one attempts to start a
   direct conversation with the other, **Then** the conversation cannot be started.

---

### User Story 7 - Voice and video calls in voice channels (Priority: P2)

Members join a voice channel to take part in a live voice and video call with other
members. Participants toggle their microphone and camera, see other participants'
video, see who is speaking and who is muted, and leave the call.

**Why this priority**: Live calling is a headline capability of the product but
depends on servers and channels already existing, so it follows the core community and
messaging slices.

**Independent Test**: Two members join the same voice channel; confirm each sees the
other's video and speaking/muted state, can mute and unmute, can turn video on and
off, and can leave the call cleanly.

**Acceptance Scenarios**:

1. **Given** a voice channel, **When** a member joins it, **Then** they enter a live
   call and other participants can see and hear them subject to their mic/camera state.
2. **Given** a participant in a call, **When** they toggle their microphone or camera,
   **Then** other participants see the corresponding muted or video-off state.
3. **Given** an active call, **When** a participant is speaking, **Then** other
   participants see a speaking indicator for that participant.
4. **Given** two to four members, **When** they are in the same voice channel, **Then**
   all participants can see each other's video and states.
5. **Given** a participant in a call, **When** they leave, **Then** they are removed
   from the call and other participants see them depart.

---

### User Story 8 - One-to-one video calls from direct messages (Priority: P3)

From a direct conversation, a user starts a one-to-one video call with the other
person, with the same in-call controls as voice-channel calls.

**Why this priority**: A convenient extension of direct messaging and calling, but the
last slice to add since it reuses capabilities proven by earlier stories.

**Independent Test**: From an open direct conversation, start a video call, have the
other user answer, and confirm both see each other's video and can toggle mic/camera
and leave.

**Acceptance Scenarios**:

1. **Given** an open direct conversation, **When** one user starts a video call,
   **Then** the other user is prompted to join and can enter the call.
2. **Given** a one-to-one direct call, **When** it is active, **Then** both
   participants can see each other's video and toggle their mic and camera.
3. **Given** a one-to-one direct call, **When** either participant leaves, **Then**
   the call ends for both.

---

### Edge Cases

- What happens when a user opens the application from two sessions at once — presence
  should remain "online" until the last session disconnects.
- How does the system handle a member being removed while they are actively viewing a
  channel or in a call in that server — they should lose access and be removed from
  the call.
- What happens when the owner deletes a channel while members are viewing it or are in
  its voice call — the channel closes for them and any call in it ends.
- How does the system handle an invite link after the server is deleted or the link is
  revoked — joining must fail with a clear message.
- What happens when a fifth user tries to join a voice call that already has four
  participants — the additional participant is not admitted to the call.
- How does the system handle a user editing a message that another user deleted at the
  same moment — the deletion takes precedence and the edit has no effect.
- What happens when a message is sent to a channel the user just lost access to — the
  message is rejected.
- How does the system present a direct call when the other user is offline or does not
  answer — the caller is informed the call was not answered.

## Requirements *(mandatory)*

### Functional Requirements

**Accounts & identity**

- **FR-001**: System MUST allow a visitor to create an account and MUST prevent
  duplicate accounts for the same identifier.
- **FR-002**: System MUST allow a registered user to sign in and sign out.
- **FR-003**: Each user MUST have a display name and an avatar (supplied as an image
  URL) that are shown wherever their identity appears.
- **FR-004**: Users MUST be able to change their display name and avatar.
- **FR-005**: System MUST show each user's online or offline status to other users and
  MUST update it as the user connects and disconnects.

**Servers & membership**

- **FR-006**: A signed-in user MUST be able to create a server with a name and an
  optional image (supplied as an image URL), and MUST be recorded as its owner.
- **FR-007**: A server owner MUST be able to generate an invite link for their server.
- **FR-008**: A user with a valid invite link MUST be able to join the corresponding
  server as a member.
- **FR-009**: System MUST reject invalid, revoked, or expired invite links with a
  clear message and MUST NOT add the user.
- **FR-010**: A server MUST display its member list with each member's online status.
- **FR-011**: A server owner MUST be able to rename the server.
- **FR-012**: A server owner MUST be able to remove a member, after which that member
  MUST lose all access to the server's channels and messages.
- **FR-012a**: A removed or departed user MUST be able to rejoin using any still-valid
  invite link; the system MUST NOT maintain a per-user ban in v1. To prevent re-entry,
  the owner MUST be able to revoke the invite link.
- **FR-013**: System MUST restrict server administration (rename, remove member,
  manage channels, delete server) to the server owner.
- **FR-013a**: A server owner MUST be able to delete their server, which MUST remove
  its channels, messages, and invite links and end any active calls in it for all
  members.

**Channels**

- **FR-014**: Every newly created server MUST include a default "general" text
  channel.
- **FR-015**: Members MUST be able to view the channels of servers they belong to.
- **FR-016**: A server owner MUST be able to create, rename, and delete text channels
  and voice channels.
- **FR-017**: Deleting a channel MUST remove the channel and all of its messages for
  all members.

**Text messaging**

- **FR-018**: Members MUST be able to send text messages in text channels of servers
  they belong to.
- **FR-019**: New messages MUST appear for all channel viewers in real time without a
  manual refresh.
- **FR-020**: Each message MUST display the author's display name, avatar, timestamp,
  and content.
- **FR-021**: Users MUST be able to edit and delete their own messages, and MUST NOT
  be able to edit or delete others' messages.
- **FR-021a**: Deletion MUST be permanent (hard delete): a deleted message MUST no
  longer appear in the channel or in loaded history, with no residual placeholder.
- **FR-022**: Edited messages MUST be visibly marked as edited.
- **FR-023**: System MUST allow loading of earlier message history on demand, in
  chronological order.
- **FR-024**: System MUST show a typing indicator to other channel viewers while a
  member is composing a message.

**Direct messages**

- **FR-025**: A user MUST be able to start a one-to-one direct conversation with
  another user who shares at least one server with them.
- **FR-026**: System MUST prevent starting a direct conversation between users who
  share no server.
- **FR-027**: Direct messages MUST be delivered in real time and MUST support editing
  and deletion by their author, with edits marked.

**Voice & video calls**

- **FR-028**: Members MUST be able to join and leave a voice channel's live call.
- **FR-029**: A voice-channel call MUST support at least two and target up to four
  concurrent participants.
- **FR-030**: Participants MUST be able to enable and disable their microphone and
  camera during a call.
- **FR-031**: Participants MUST be able to see other participants' video and their
  speaking and muted states.
- **FR-032**: Users MUST be able to start and join a one-to-one video call from a
  direct conversation, with the same in-call controls.
- **FR-032a**: When a user starts a direct call, the system MUST ring the callee for up
  to ~30 seconds; if the callee is offline or does not answer within that time, the
  system MUST inform the caller the call was not answered and end the attempt. No
  persistent missed-call record is kept in v1.
- **FR-033**: When a call reaches its participant limit, System MUST NOT admit
  additional participants.

**Access & authorization (cross-cutting)**

- **FR-034**: System MUST verify that a user is authenticated and is a permitted
  member before allowing them to view or act within a server, channel, conversation,
  or call.

### Key Entities *(include if feature involves data)*

- **User**: A registered person. Key attributes: display name, avatar, credentials,
  online/offline status. Relates to servers (as owner or member), messages (as
  author), and calls (as participant).
- **Server**: A named community with an optional image and one owner. Contains members
  and channels; associated with invite links.
- **Membership**: The relationship between a user and a server, establishing access to
  the server's channels and conversations.
- **Invite Link**: A shareable token that grants membership to a specific server.
- **Channel**: A space within a server, either text (holds messages) or voice (hosts
  calls). Includes the default "general" text channel.
- **Message**: A piece of text authored by a user in a channel or direct conversation.
  Attributes: author, content, timestamp, edited indicator.
- **Direct Conversation**: A private one-to-one exchange between two users who share a
  server; holds direct messages.
- **Call**: A live voice/video session in a voice channel or direct conversation.
  Tracks participants and each participant's mic, camera, and speaking state.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new user can go from account creation to sending their first message
  in a server in under 3 minutes.
- **SC-002**: A message sent in a channel appears for other viewers within 1 second
  under normal conditions, without any manual refresh.
- **SC-003**: A user's online/offline status change is reflected to others within 10
  seconds of connecting or disconnecting (the presence staleness window is ≤10s).
- **SC-004**: In at least 95% of attempts, a valid invite link results in the user
  successfully joining the server on the first try.
- **SC-005**: A voice/video call with up to four participants remains stable, with all
  participants able to see and hear one another for the duration of a typical session.
- **SC-006**: Editing or deleting a message is reflected to all viewers within 1
  second, with edits clearly marked.
- **SC-007**: 90% of new users can create a server and invite another user without
  external help on their first attempt.
- **SC-008**: Unauthorized actions (managing a server as a non-owner, editing others'
  messages, joining without an invite) are blocked in 100% of attempts.

## Assumptions

- Sign-in uses a standard credential-based method (e.g., email and password);
  federated/social sign-in is not required for v1.
- Avatars and server images are supplied as image URLs pointing to already-hosted
  images; the system does not upload, store, or host image files in v1.
- Invite links are reusable by multiple people and remain valid until the server is
  deleted or the owner revokes them; time-limited or single-use links are not required
  for v1.
- Presence is derived automatically from active connections rather than a
  manually-set status.
- A user participates in at most one voice/direct call at a time.
- Message history loads in reasonably sized batches (e.g., a page of recent messages),
  with older batches fetched on demand.
- Ownership is not transferable in v1; each server has exactly one owner (its
  creator).
- Only the owner/member distinction exists; finer-grained roles and permissions are
  out of scope.
- Standard web application performance and availability expectations apply; specific
  scale targets can be refined during planning.

## Out of Scope (v1)

- Message attachments and file uploads
- Message reactions
- Threaded replies
- Roles and permissions beyond owner and member
- Screen sharing in calls
- Native mobile applications
- Message search
