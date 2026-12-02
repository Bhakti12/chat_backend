import { Router } from "express";
import { sendResponse } from "../error/error_handler.js";
import { chatRouter } from "./chat_route.js";

export const mainRouter = Router();

mainRouter.get("/health", (_req, res) => {
  sendResponse(res, 200, "Server is healthy");
});

mainRouter.use("/", chatRouter);
