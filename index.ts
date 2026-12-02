import express from "express";
import { config } from "./src/config/env.js";
import { initializeDatabase } from "./src/config/database_connection.js";
import { globalErrorHandler, notFoundHandler } from "./src/error/error_handler.js";
import { mainRouter } from "./src/routes/main_route.js";

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.use("/", mainRouter);
app.use(notFoundHandler);
app.use(globalErrorHandler);

const startServer = async (): Promise<void> => {
  await initializeDatabase();
  app.listen(config.PORT, () => {
    console.log(`Server running on port ${config.PORT}`);
  });
};

startServer().catch((error: unknown) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
