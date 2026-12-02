import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { getFirestoreDb, pool } from "../config/database_connection.js";

export type ChatType = "direct" | "group";
export type MemberRole = "admin" | "member";

export interface ChatRecord {
  id: string;
  type: ChatType;
  name: string | null;
  directKey: string | null;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserChatSummary {
  chatId: string;
  type: ChatType;
  name: string | null;
  memberIds: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageRecord {
  messageId: string;
  chatId: string;
  senderId: string;
  text: string;
  createdAt: string;
  updatedAt: string | null;
  isEdited: boolean;
  isDeleted: boolean;
  readBy: Record<string, string>;
}

export interface ReadReceiptRecord {
  chatId: string;
  messageId: string;
  userId: string;
  readAt: string;
}

export interface LastSeenRecord {
  chatId: string;
  userId: string;
  messageId: string;
  updatedAt: string;
}

interface ChatRow extends RowDataPacket {
  id: string;
  type: ChatType;
  name: string | null;
  direct_key: string | null;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

interface MemberRow extends RowDataPacket {
  chat_id: string;
  user_id: string;
  role: MemberRole;
}

interface FirestoreMessageData {
  chatId?: unknown;
  senderId?: unknown;
  text?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  isEdited?: unknown;
  isDeleted?: unknown;
  readBy?: unknown;
}

interface FirestoreLastSeenData {
  chatId?: unknown;
  userId?: unknown;
  messageId?: unknown;
  updatedAt?: unknown;
}

const mapChatRow = (row: ChatRow): ChatRecord => ({
  id: row.id,
  type: row.type,
  name: row.name,
  directKey: row.direct_key,
  createdBy: row.created_by,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

const serializeTimestamp = (value: unknown): string | null => {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return null;
};

const serializeReadBy = (value: unknown): Record<string, string> => {
  if (!value || typeof value !== "object") {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [userId, rawTs] of Object.entries(value as Record<string, unknown>)) {
    const iso = serializeTimestamp(rawTs);
    if (iso) {
      result[userId] = iso;
    }
  }
  return result;
};

const mapMessageSnapshot = (
  chatId: string,
  messageId: string,
  data: FirestoreMessageData
): MessageRecord => ({
  messageId,
  chatId: typeof data.chatId === "string" ? data.chatId : chatId,
  senderId: typeof data.senderId === "string" ? data.senderId : "",
  text: typeof data.text === "string" ? data.text : "",
  createdAt: serializeTimestamp(data.createdAt) ?? new Date().toISOString(),
  updatedAt: serializeTimestamp(data.updatedAt),
  isEdited: Boolean(data.isEdited),
  isDeleted: Boolean(data.isDeleted),
  readBy: serializeReadBy(data.readBy)
});

export const findDirectChatByKey = async (
  directKey: string
): Promise<ChatRecord | null> => {
  const [rows] = await pool.query<ChatRow[]>(
    "SELECT id, type, name, direct_key, created_by, created_at, updated_at FROM chats WHERE direct_key = ? AND type = 'direct' LIMIT 1",
    [directKey]
  );
  const first = rows[0];
  return first ? mapChatRow(first) : null;
};

export const findChatById = async (chatId: string): Promise<ChatRecord | null> => {
  const [rows] = await pool.query<ChatRow[]>(
    "SELECT id, type, name, direct_key, created_by, created_at, updated_at FROM chats WHERE id = ? LIMIT 1",
    [chatId]
  );
  const first = rows[0];
  return first ? mapChatRow(first) : null;
};

export const getChatMemberIds = async (chatId: string): Promise<string[]> => {
  const [rows] = await pool.query<MemberRow[]>(
    "SELECT chat_id, user_id, role FROM chat_members WHERE chat_id = ? ORDER BY joined_at ASC",
    [chatId]
  );
  return rows.map((row) => row.user_id);
};

export const getChatMemberRole = async (
  chatId: string,
  userId: string
): Promise<MemberRole | null> => {
  const [rows] = await pool.query<MemberRow[]>(
    "SELECT chat_id, user_id, role FROM chat_members WHERE chat_id = ? AND user_id = ? LIMIT 1",
    [chatId, userId]
  );
  return rows[0]?.role ?? null;
};

export const isChatMember = async (
  chatId: string,
  userId: string
): Promise<boolean> => {
  const role = await getChatMemberRole(chatId, userId);
  return role !== null;
};

export const createDirectChat = async (
  chatId: string,
  directKey: string,
  userAId: string,
  userBId: string
): Promise<ChatRecord> => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    await connection.query(
      "INSERT IGNORE INTO users (id) VALUES (?), (?)",
      [userAId, userBId]
    );

    await connection.query(
      "INSERT INTO chats (id, type, direct_key, created_by) VALUES (?, 'direct', ?, ?)",
      [chatId, directKey, userAId]
    );

    await connection.query(
      "INSERT INTO chat_members (chat_id, user_id, role) VALUES (?, ?, 'member'), (?, ?, 'member')",
      [chatId, userAId, chatId, userBId]
    );

    await connection.commit();

    const created = await findChatById(chatId);
    if (!created) {
      throw new Error("Failed to load created chat");
    }
    return created;
  } catch (error) {
    await connection.rollback();
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: string }).code === "ER_DUP_ENTRY"
    ) {
      const existing = await findDirectChatByKey(directKey);
      if (existing) {
        return existing;
      }
    }
    throw error;
  } finally {
    connection.release();
  }
};

export const createGroupChat = async (
  chatId: string,
  name: string,
  creatorId: string,
  memberIds: string[]
): Promise<ChatRecord> => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const allUsers = Array.from(new Set([creatorId, ...memberIds]));
    const userValues = allUsers.map((id) => [id]);
    await connection.query("INSERT IGNORE INTO users (id) VALUES ?", [userValues]);

    await connection.query(
      "INSERT INTO chats (id, type, name, created_by) VALUES (?, 'group', ?, ?)",
      [chatId, name, creatorId]
    );

    const memberValues = allUsers.map((userId) => [
      chatId,
      userId,
      userId === creatorId ? "admin" : "member"
    ]);
    await connection.query(
      "INSERT INTO chat_members (chat_id, user_id, role) VALUES ?",
      [memberValues]
    );

    await connection.commit();

    const created = await findChatById(chatId);
    if (!created) {
      throw new Error("Failed to load created group chat");
    }
    return created;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const addMembersToChat = async (
  chatId: string,
  userIds: string[]
): Promise<void> => {
  if (userIds.length === 0) {
    return;
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const userValues = userIds.map((id) => [id]);
    await connection.query("INSERT IGNORE INTO users (id) VALUES ?", [userValues]);

    const memberValues = userIds.map((userId) => [chatId, userId, "member"]);
    await connection.query(
      "INSERT IGNORE INTO chat_members (chat_id, user_id, role) VALUES ?",
      [memberValues]
    );

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const removeMemberFromChat = async (
  chatId: string,
  userId: string
): Promise<number> => {
  const [result] = await pool.query<ResultSetHeader>(
    "DELETE FROM chat_members WHERE chat_id = ? AND user_id = ?",
    [chatId, userId]
  );
  return result.affectedRows;
};

export const updateGroupChatName = async (
  chatId: string,
  name: string
): Promise<void> => {
  await pool.query("UPDATE chats SET name = ? WHERE id = ?", [name, chatId]);
};

export const touchChatUpdatedAt = async (chatId: string): Promise<void> => {
  await pool.query(
    "UPDATE chats SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    [chatId]
  );
};

export const findUserChatsWithMembers = async (
  userId: string
): Promise<UserChatSummary[]> => {
  const [chatRows] = await pool.query<ChatRow[]>(
    `SELECT c.id, c.type, c.name, c.direct_key, c.created_by, c.created_at, c.updated_at
     FROM chats c
     INNER JOIN chat_members cm ON cm.chat_id = c.id
     WHERE cm.user_id = ?
     ORDER BY c.updated_at DESC`,
    [userId]
  );

  if (chatRows.length === 0) {
    return [];
  }

  const chatIds = chatRows.map((row) => row.id);
  const [memberRows] = await pool.query<MemberRow[]>(
    "SELECT chat_id, user_id, role FROM chat_members WHERE chat_id IN (?) ORDER BY joined_at ASC",
    [chatIds]
  );

  const membersByChat = new Map<string, string[]>();
  for (const row of memberRows) {
    const existing = membersByChat.get(row.chat_id) ?? [];
    existing.push(row.user_id);
    membersByChat.set(row.chat_id, existing);
  }

  return chatRows.map((row) => ({
    chatId: row.id,
    type: row.type,
    name: row.name,
    memberIds: membersByChat.get(row.id) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }));
};

export const createMessage = async (
  chatId: string,
  senderId: string,
  text: string
): Promise<MessageRecord> => {
  const db = getFirestoreDb();
  const chatRef = db.collection("chats").doc(chatId);
  await chatRef.set({ chatId }, { merge: true });

  const docRef = chatRef.collection("messages").doc();
  await docRef.set({
    chatId,
    senderId,
    text,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: null,
    isEdited: false,
    isDeleted: false,
    readBy: {}
  });

  const snapshot = await docRef.get();
  const data = (snapshot.data() ?? {}) as FirestoreMessageData;
  return mapMessageSnapshot(chatId, docRef.id, data);
};

export const getMessagesByChatId = async (
  chatId: string,
  limitCount: number
): Promise<MessageRecord[]> => {
  const db = getFirestoreDb();
  const snapshot = await db
    .collection("chats")
    .doc(chatId)
    .collection("messages")
    .orderBy("createdAt", "desc")
    .limit(limitCount)
    .get();

  const messages = snapshot.docs.map((doc) =>
    mapMessageSnapshot(chatId, doc.id, doc.data() as FirestoreMessageData)
  );
  return messages.reverse();
};

export const findMessageById = async (
  chatId: string,
  messageId: string
): Promise<MessageRecord | null> => {
  const db = getFirestoreDb();
  const snapshot = await db
    .collection("chats")
    .doc(chatId)
    .collection("messages")
    .doc(messageId)
    .get();

  if (!snapshot.exists) {
    return null;
  }

  return mapMessageSnapshot(
    chatId,
    snapshot.id,
    (snapshot.data() ?? {}) as FirestoreMessageData
  );
};

export const markMessageRead = async (
  chatId: string,
  messageId: string,
  userId: string
): Promise<ReadReceiptRecord> => {
  const db = getFirestoreDb();
  const docRef = db
    .collection("chats")
    .doc(chatId)
    .collection("messages")
    .doc(messageId);

  await docRef.set(
    {
      readBy: {
        [userId]: FieldValue.serverTimestamp()
      }
    },
    { merge: true }
  );

  const snapshot = await docRef.get();
  const data = (snapshot.data() ?? {}) as FirestoreMessageData;
  const readBy = serializeReadBy(data.readBy);
  return {
    chatId,
    messageId,
    userId,
    readAt: readBy[userId] ?? new Date().toISOString()
  };
};

export const updateLastSeenMessage = async (
  chatId: string,
  userId: string,
  messageId: string
): Promise<LastSeenRecord> => {
  const db = getFirestoreDb();
  const docRef = db
    .collection("chats")
    .doc(chatId)
    .collection("lastSeen")
    .doc(userId);

  await docRef.set(
    {
      chatId,
      userId,
      messageId,
      updatedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );

  const snapshot = await docRef.get();
  const data = (snapshot.data() ?? {}) as FirestoreLastSeenData;
  return {
    chatId,
    userId,
    messageId,
    updatedAt: serializeTimestamp(data.updatedAt) ?? new Date().toISOString()
  };
};

export const updateMessageText = async (
  chatId: string,
  messageId: string,
  text: string
): Promise<MessageRecord> => {
  const db = getFirestoreDb();
  const docRef = db
    .collection("chats")
    .doc(chatId)
    .collection("messages")
    .doc(messageId);

  await docRef.update({
    text,
    isEdited: true,
    updatedAt: FieldValue.serverTimestamp()
  });

  const snapshot = await docRef.get();
  return mapMessageSnapshot(
    chatId,
    snapshot.id,
    (snapshot.data() ?? {}) as FirestoreMessageData
  );
};

export const softDeleteMessage = async (
  chatId: string,
  messageId: string
): Promise<MessageRecord> => {
  const db = getFirestoreDb();
  const docRef = db
    .collection("chats")
    .doc(chatId)
    .collection("messages")
    .doc(messageId);

  await docRef.update({
    text: "",
    isDeleted: true,
    updatedAt: FieldValue.serverTimestamp()
  });

  const snapshot = await docRef.get();
  return mapMessageSnapshot(
    chatId,
    snapshot.id,
    (snapshot.data() ?? {}) as FirestoreMessageData
  );
};
