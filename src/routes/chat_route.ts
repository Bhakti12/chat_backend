import { Router } from "express";
import * as chatController from "../controller/chat_controller.js";

export const chatRouter = Router();

chatRouter.post("/chat/create", chatController.createOrGetChat);
chatRouter.post("/chat/group/create", chatController.createGroupChat);
chatRouter.get("/chat/:chatId", chatController.getChatDetails);
chatRouter.patch("/chat/:chatId/group", chatController.updateGroupName);
chatRouter.post("/chat/:chatId/members/add", chatController.addGroupMembers);
chatRouter.delete("/chat/:chatId/members/:userId", chatController.removeGroupMember);
chatRouter.post("/chat/:chatId/message/send", chatController.sendMessage);
chatRouter.get("/chat/:chatId/messages", chatController.getMessages);
chatRouter.patch("/chat/:chatId/message/:messageId", chatController.editMessage);
chatRouter.delete("/chat/:chatId/message/:messageId", chatController.deleteMessage);
chatRouter.post("/chat/:chatId/message/:messageId/read", chatController.markMessageRead);
chatRouter.post("/chat/:chatId/lastseen", chatController.updateLastSeen);
chatRouter.get("/user/:userId/chats", chatController.listUserChats);
