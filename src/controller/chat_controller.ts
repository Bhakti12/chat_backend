import type { NextFunction, Request, Response } from "express";
import { sendResponse } from "../error/error_handler.js";
import * as chatService from "../service/chat_service.js";

export const createOrGetChat = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await chatService.createOrGetChat(body.userAId, body.userBId);
    const statusCode = result.isNew ? 201 : 200;
    const message = result.isNew
      ? "Chat created successfully"
      : "Chat retrieved successfully";
    sendResponse(res, statusCode, message, { chatId: result.chatId });
  } catch (error) {
    next(error);
  }
};

export const sendMessage = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await chatService.sendMessage(
      req.params.chatId,
      body.senderId,
      body.text
    );
    sendResponse(res, 201, "Message sent successfully", result);
  } catch (error) {
    next(error);
  }
};

export const getMessages = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await chatService.getMessages(
      req.params.chatId,
      req.query.limit
    );
    sendResponse(res, 200, "Messages retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const markMessageRead = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await chatService.markMessageRead(
      req.params.chatId,
      req.params.messageId,
      body.userId
    );
    sendResponse(res, 200, "Read receipt updated successfully", result);
  } catch (error) {
    next(error);
  }
};

export const updateLastSeen = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await chatService.updateLastSeen(
      req.params.chatId,
      body.userId,
      body.messageId
    );
    sendResponse(res, 200, "Last seen updated successfully", result);
  } catch (error) {
    next(error);
  }
};

export const listUserChats = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await chatService.listUserChats(req.params.userId);
    sendResponse(res, 200, "User chats retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const createGroupChat = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await chatService.createGroupChat(
      body.name,
      body.creatorId,
      body.memberIds
    );
    sendResponse(res, 201, "Group chat created successfully", result);
  } catch (error) {
    next(error);
  }
};

export const getChatDetails = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await chatService.getChatDetails(req.params.chatId);
    sendResponse(res, 200, "Chat details retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const addGroupMembers = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await chatService.addGroupMembers(
      req.params.chatId,
      body.requesterId,
      body.userIds
    );
    sendResponse(res, 200, "Group members added successfully", result);
  } catch (error) {
    next(error);
  }
};

export const removeGroupMember = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await chatService.removeGroupMember(
      req.params.chatId,
      body.requesterId,
      req.params.userId
    );
    sendResponse(res, 200, "Group member removed successfully", result);
  } catch (error) {
    next(error);
  }
};

export const updateGroupName = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await chatService.updateGroupName(
      req.params.chatId,
      body.requesterId,
      body.name
    );
    sendResponse(res, 200, "Group name updated successfully", result);
  } catch (error) {
    next(error);
  }
};

export const editMessage = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await chatService.editMessage(
      req.params.chatId,
      req.params.messageId,
      body.senderId,
      body.text
    );
    sendResponse(res, 200, "Message updated successfully", result);
  } catch (error) {
    next(error);
  }
};

export const deleteMessage = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await chatService.deleteMessage(
      req.params.chatId,
      req.params.messageId,
      body.senderId
    );
    sendResponse(res, 200, "Message deleted successfully", result);
  } catch (error) {
    next(error);
  }
};
