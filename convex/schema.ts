import { defineSchema, defineTable } from "convex/server";
import { authTables } from "@convex-dev/auth/server";
import { v } from "convex/values";

/**
 * Typed data model — the single source of truth for backend + client types
 * (Constitution III). Entities and indexes mirror data-model.md.
 *
 * `authTables` provides Convex Auth's own tables (auth accounts/sessions).
 * The MVP slice (US1–US3) uses: users, servers, memberships, invites, channels,
 * messages, presence, typing. The remaining tables (directConversations,
 * directMessages, callParticipants, signals) are defined here so the schema is
 * complete and stable for the P2/P3 stories, per data-model.md.
 */
export default defineSchema({
  ...authTables,

  // Convex Auth owns the `users` table; its identity id is `Id<"users">`. We override
  // it with auth's optional identity fields plus our profile fields. `displayName` is
  // set during `users.ensureProfile` right after sign-up (data-model.md notes this: the
  // users _id replaces a separate authId, and displayName/avatarUrl start unset).
  users: defineTable({
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    image: v.optional(v.string()),
    isAnonymous: v.optional(v.boolean()),
    // App profile fields (FR-003, FR-004)
    displayName: v.optional(v.string()),
    avatarUrl: v.optional(v.union(v.string(), v.null())),
  }).index("email", ["email"]),

  servers: defineTable({
    name: v.string(),
    imageUrl: v.union(v.string(), v.null()),
    ownerId: v.id("users"),
  }).index("by_owner", ["ownerId"]),

  memberships: defineTable({
    serverId: v.id("servers"),
    userId: v.id("users"),
    joinedAt: v.number(),
  })
    .index("by_server", ["serverId"])
    .index("by_user", ["userId"])
    .index("by_server_and_user", ["serverId", "userId"]),

  invites: defineTable({
    serverId: v.id("servers"),
    token: v.string(),
    createdBy: v.id("users"),
    revoked: v.boolean(),
  })
    .index("by_token", ["token"])
    .index("by_server", ["serverId"]),

  channels: defineTable({
    serverId: v.id("servers"),
    name: v.string(),
    kind: v.union(v.literal("text"), v.literal("voice")),
    isDefault: v.boolean(),
  }).index("by_server", ["serverId"]),

  messages: defineTable({
    channelId: v.id("channels"),
    authorId: v.id("users"),
    content: v.string(),
    editedAt: v.union(v.number(), v.null()),
  }).index("by_channel", ["channelId"]),

  directConversations: defineTable({
    userA: v.id("users"),
    userB: v.id("users"),
  }).index("by_pair", ["userA", "userB"]),

  directMessages: defineTable({
    conversationId: v.id("directConversations"),
    authorId: v.id("users"),
    content: v.string(),
    editedAt: v.union(v.number(), v.null()),
  }).index("by_conversation", ["conversationId"]),

  callParticipants: defineTable({
    scope: v.union(v.literal("channel"), v.literal("dm")),
    channelId: v.union(v.id("channels"), v.null()),
    conversationId: v.union(v.id("directConversations"), v.null()),
    userId: v.id("users"),
    micEnabled: v.boolean(),
    cameraEnabled: v.boolean(),
    speaking: v.boolean(),
    joinedAt: v.number(),
  })
    .index("by_channel", ["channelId"])
    .index("by_conversation", ["conversationId"])
    .index("by_user", ["userId"]),

  signals: defineTable({
    scope: v.union(v.literal("channel"), v.literal("dm")),
    channelId: v.union(v.id("channels"), v.null()),
    conversationId: v.union(v.id("directConversations"), v.null()),
    fromUserId: v.id("users"),
    toUserId: v.id("users"),
    type: v.union(v.literal("offer"), v.literal("answer"), v.literal("ice")),
    payload: v.string(),
  }).index("by_recipient", ["toUserId", "scope"]),

  presence: defineTable({
    userId: v.id("users"),
    sessionId: v.string(),
    lastSeen: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_session", ["sessionId"]),

  typing: defineTable({
    scope: v.union(v.literal("channel"), v.literal("dm")),
    channelId: v.union(v.id("channels"), v.null()),
    conversationId: v.union(v.id("directConversations"), v.null()),
    userId: v.id("users"),
    updatedAt: v.number(),
  })
    .index("by_channel", ["channelId"])
    .index("by_conversation", ["conversationId"]),
});
