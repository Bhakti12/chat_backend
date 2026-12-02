import { randomUUID } from "node:crypto";
import { AppError } from "../error/error_handler.js";
import * as chatRepo from "../repository/chat_repo.js";
import type {
  LastSeenRecord,
  MessageRecord,
  ReadReceiptRecord,
  UserChatSummary
} from "../repository/chat_repo.js";

const requireNonEmptyString = (value: unknown, fieldName: string): string => {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new AppError(400, `${fieldName} is required`);
  }
  const normalized = String(value).trim();
  if (!normalized) {
    throw new AppError(400, `${fieldName} cannot be empty`);
  }
  return normalized;
};

const requireStringArray = (value: unknown, fieldName: string): string[] => {
  if (!Array.isArray(value)) {
    throw new AppError(400, `${fieldName} must be an array`);
  }
  const normalized = value.map((item) => requireNonEmptyString(item, fieldName));
  return Array.from(new Set(normalized));
};

const ensureChatAndMembership = async (
  chatId: string,
  userId: string
): Promise<chatRepo.ChatRecord> => {
  const chat = await chatRepo.findChatById(chatId);
  if (!chat) {
    throw new AppError(404, "Chat not found");
  }
  const isMember = await chatRepo.isChatMember(chatId, userId);
  if (!isMember) {
    throw new AppError(403, "User is not a member of this chat");
  }
  return chat;
};

export const createOrGetChat = async (
  rawUserAId: unknown,
  rawUserBId: unknown
): Promise<{ chatId: string; isNew: boolean }> => {
  const userAId = requireNonEmptyString(rawUserAId, "userAId");
  const userBId = requireNonEmptyString(rawUserBId, "userBId");

  if (userAId === userBId) {
    throw new AppError(400, "userAId and userBId must be different");
  }

  const directKey = [userAId, userBId].sort().join(":");
  const existing = await chatRepo.findDirectChatByKey(directKey);
  if (existing) {
    return { chatId: existing.id, isNew: false };
  }

  const chatId = randomUUID();
  const created = await chatRepo.createDirectChat(
    chatId,
    directKey,
    userAId,
    userBId
  );

  return {
    chatId: created.id,
    isNew: created.id === chatId
  };
};

export const sendMessage = async (
  rawChatId: unknown,
  rawSenderId: unknown,
  rawText: unknown
): Promise<MessageRecord> => {
  const chatId = requireNonEmptyString(rawChatId, "chatId");
  const senderId = requireNonEmptyString(rawSenderId, "senderId");
  const text = requireNonEmptyString(rawText, "text");

  await ensureChatAndMembership(chatId, senderId);
  const message = await chatRepo.createMessage(chatId, senderId, text);
  await chatRepo.touchChatUpdatedAt(chatId);

  return message;
};

export const getMessages = async (
  rawChatId: unknown,
  rawLimit: unknown
): Promise<{ chatId: string; messages: MessageRecord[] }> => {
  const chatId = requireNonEmptyString(rawChatId, "chatId");
  const chat = await chatRepo.findChatById(chatId);
  if (!chat) {
    throw new AppError(404, "Chat not found");
  }

  let limit = 50;
  if (rawLimit !== undefined && rawLimit !== "") {
    const parsed = Number(rawLimit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 200) {
      throw new AppError(400, "limit must be an integer between 1 and 200");
    }
    limit = parsed;
  }

  const messages = await chatRepo.getMessagesByChatId(chatId, limit);
  return { chatId, messages };
};

export const markMessageRead = async (
  rawChatId: unknown,
  rawMessageId: unknown,
  rawUserId: unknown
): Promise<ReadReceiptRecord> => {
  const chatId = requireNonEmptyString(rawChatId, "chatId");
  const messageId = requireNonEmptyString(rawMessageId, "messageId");
  const userId = requireNonEmptyString(rawUserId, "userId");

  await ensureChatAndMembership(chatId, userId);

  const message = await chatRepo.findMessageById(chatId, messageId);
  if (!message) {
    throw new AppError(404, "Message not found");
  }

  return chatRepo.markMessageRead(chatId, messageId, userId);
};

export const updateLastSeen = async (
  rawChatId: unknown,
  rawUserId: unknown,
  rawMessageId: unknown
): Promise<LastSeenRecord> => {
  const chatId = requireNonEmptyString(rawChatId, "chatId");
  const userId = requireNonEmptyString(rawUserId, "userId");
  const messageId = requireNonEmptyString(rawMessageId, "messageId");

  await ensureChatAndMembership(chatId, userId);

  const message = await chatRepo.findMessageById(chatId, messageId);
  if (!message) {
    throw new AppError(404, "Message not found");
  }

  return chatRepo.updateLastSeenMessage(chatId, userId, messageId);
};

export const listUserChats = async (
  rawUserId: unknown
): Promise<{ userId: string; chats: UserChatSummary[] }> => {
  const userId = requireNonEmptyString(rawUserId, "userId");
  const chats = await chatRepo.findUserChatsWithMembers(userId);
  return { userId, chats };
};

export const createGroupChat = async (
  rawName: unknown,
  rawCreatorId: unknown,
  rawMemberIds: unknown
): Promise<{
  chatId: string;
  type: "group";
  name: string;
  creatorId: string;
  memberIds: string[];
}> => {
  const name = requireNonEmptyString(rawName, "name");
  const creatorId = requireNonEmptyString(rawCreatorId, "creatorId");
  const inputMemberIds = requireStringArray(rawMemberIds, "memberIds");
  const memberIds = Array.from(new Set([creatorId, ...inputMemberIds]));

  if (memberIds.length < 2) {
    throw new AppError(400, "Group chat requires at least 2 distinct members");
  }

  const chatId = randomUUID();
  await chatRepo.createGroupChat(chatId, name, creatorId, memberIds);

  return {
    chatId,
    type: "group",
    name,
    creatorId,
    memberIds
  };
};

export const getChatDetails = async (
  rawChatId: unknown
): Promise<{
  chatId: string;
  type: chatRepo.ChatType;
  name: string | null;
  createdBy: string | null;
  memberIds: string[];
  createdAt: Date;
  updatedAt: Date;
}> => {
  const chatId = requireNonEmptyString(rawChatId, "chatId");
  const chat = await chatRepo.findChatById(chatId);
  if (!chat) {
    throw new AppError(404, "Chat not found");
  }
  const memberIds = await chatRepo.getChatMemberIds(chatId);

  return {
    chatId: chat.id,
    type: chat.type,
    name: chat.name,
    createdBy: chat.createdBy,
    memberIds,
    createdAt: chat.createdAt,
    updatedAt: chat.updatedAt
  };
};

export const addGroupMembers = async (
  rawChatId: unknown,
  rawRequesterId: unknown,
  rawUserIds: unknown
): Promise<{ chatId: string; memberIds: string[] }> => {
  const chatId = requireNonEmptyString(rawChatId, "chatId");
  const requesterId = requireNonEmptyString(rawRequesterId, "requesterId");
  const userIds = requireStringArray(rawUserIds, "userIds");

  if (userIds.length === 0) {
    throw new AppError(400, "userIds cannot be empty");
  }

  const chat = await chatRepo.findChatById(chatId);
  if (!chat) {
    throw new AppError(404, "Chat not found");
  }
  if (chat.type !== "group") {
    throw new AppError(400, "Members can only be added to group chats");
  }

  const requesterRole = await chatRepo.getChatMemberRole(chatId, requesterId);
  if (requesterRole !== "admin") {
    throw new AppError(403, "Only group admins can add members");
  }

  await chatRepo.addMembersToChat(chatId, userIds);
  await chatRepo.touchChatUpdatedAt(chatId);
  const memberIds = await chatRepo.getChatMemberIds(chatId);

  return { chatId, memberIds };
};

export const removeGroupMember = async (
  rawChatId: unknown,
  rawRequesterId: unknown,
  rawTargetUserId: unknown
): Promise<{ chatId: string; memberIds: string[] }> => {
  const chatId = requireNonEmptyString(rawChatId, "chatId");
  const requesterId = requireNonEmptyString(rawRequesterId, "requesterId");
  const targetUserId = requireNonEmptyString(rawTargetUserId, "userId");

  const chat = await chatRepo.findChatById(chatId);
  if (!chat) {
    throw new AppError(404, "Chat not found");
  }
  if (chat.type !== "group") {
    throw new AppError(400, "Members can only be removed from group chats");
  }

  const requesterRole = await chatRepo.getChatMemberRole(chatId, requesterId);
  if (!requesterRole) {
    throw new AppError(403, "Requester is not a member of this group");
  }
  if (requesterId !== targetUserId && requesterRole !== "admin") {
    throw new AppError(403, "Only group admins can remove other members");
  }

  const removedCount = await chatRepo.removeMemberFromChat(chatId, targetUserId);
  if (removedCount === 0) {
    throw new AppError(404, "Target user is not a member of this group");
  }

  await chatRepo.touchChatUpdatedAt(chatId);
  const memberIds = await chatRepo.getChatMemberIds(chatId);

  return { chatId, memberIds };
};

export const updateGroupName = async (
  rawChatId: unknown,
  rawRequesterId: unknown,
  rawName: unknown
): Promise<{ chatId: string; name: string }> => {
  const chatId = requireNonEmptyString(rawChatId, "chatId");
  const requesterId = requireNonEmptyString(rawRequesterId, "requesterId");
  const name = requireNonEmptyString(rawName, "name");

  const chat = await chatRepo.findChatById(chatId);
  if (!chat) {
    throw new AppError(404, "Chat not found");
  }
  if (chat.type !== "group") {
    throw new AppError(400, "Only group chats can be renamed");
  }

  const requesterRole = await chatRepo.getChatMemberRole(chatId, requesterId);
  if (requesterRole !== "admin") {
    throw new AppError(403, "Only group admins can rename the group");
  }

  await chatRepo.updateGroupChatName(chatId, name);
  return { chatId, name };
};

export const editMessage = async (
  rawChatId: unknown,
  rawMessageId: unknown,
  rawSenderId: unknown,
  rawText: unknown
): Promise<MessageRecord> => {
  const chatId = requireNonEmptyString(rawChatId, "chatId");
  const messageId = requireNonEmptyString(rawMessageId, "messageId");
  const senderId = requireNonEmptyString(rawSenderId, "senderId");
  const text = requireNonEmptyString(rawText, "text");

  await ensureChatAndMembership(chatId, senderId);

  const existing = await chatRepo.findMessageById(chatId, messageId);
  if (!existing) {
    throw new AppError(404, "Message not found");
  }
  if (existing.senderId !== senderId) {
    throw new AppError(403, "Only the sender can edit this message");
  }
  if (existing.isDeleted) {
    throw new AppError(400, "Deleted message cannot be edited");
  }

  return chatRepo.updateMessageText(chatId, messageId, text);
};

export const deleteMessage = async (
  rawChatId: unknown,
  rawMessageId: unknown,
  rawSenderId: unknown
): Promise<MessageRecord> => {
  const chatId = requireNonEmptyString(rawChatId, "chatId");
  const messageId = requireNonEmptyString(rawMessageId, "messageId");
  const senderId = requireNonEmptyString(rawSenderId, "senderId");

  await ensureChatAndMembership(chatId, senderId);

  const existing = await chatRepo.findMessageById(chatId, messageId);
  if (!existing) {
    throw new AppError(404, "Message not found");
  }
  if (existing.senderId !== senderId) {
    throw new AppError(403, "Only the sender can delete this message");
  }
  if (existing.isDeleted) {
    throw new AppError(400, "Message is already deleted");
  }

  return chatRepo.softDeleteMessage(chatId, messageId);
};
