import fs from "node:fs";
import path from "node:path";
import mysql, { type Pool } from "mysql2/promise";
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type ServiceAccount
} from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { config } from "./env.js";
import { AppError } from "../error/error_handler.js";

export const pool: Pool = mysql.createPool({
  host: config.DB_HOST,
  port: config.DB_PORT,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  database: config.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

let firestoreInstance: Firestore | null = null;

export const getFirestoreDb = (): Firestore => {
  if (firestoreInstance) {
    return firestoreInstance;
  }

  if (getApps().length === 0) {
    if (config.FIREBASE_SERVICE_ACCOUNT_PATH) {
      const resolvedPath = path.resolve(config.FIREBASE_SERVICE_ACCOUNT_PATH);
      if (!fs.existsSync(resolvedPath)) {
        throw new AppError(
          500,
          `Firebase service account file not found at ${resolvedPath}`
        );
      }
      const rawJson = fs.readFileSync(resolvedPath, "utf8");
      const serviceAccount = JSON.parse(rawJson) as ServiceAccount;
      initializeApp({
        credential: cert(serviceAccount)
      });
    } else if (
      config.FIREBASE_PROJECT_ID &&
      config.FIREBASE_CLIENT_EMAIL &&
      config.FIREBASE_PRIVATE_KEY
    ) {
      initializeApp({
        credential: cert({
          projectId: config.FIREBASE_PROJECT_ID,
          clientEmail: config.FIREBASE_CLIENT_EMAIL,
          privateKey: config.FIREBASE_PRIVATE_KEY
        })
      });
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      initializeApp({
        credential: applicationDefault()
      });
    } else {
      throw new AppError(
        500,
        "Firebase Firestore credentials are not configured"
      );
    }
  }

  firestoreInstance = getFirestore();
  return firestoreInstance;
};

export const initializeDatabase = async (): Promise<void> => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(64) PRIMARY KEY,
      name VARCHAR(255) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS chats (
      id VARCHAR(64) PRIMARY KEY,
      type ENUM('direct', 'group') NOT NULL DEFAULT 'direct',
      name VARCHAR(255) NULL,
      direct_key VARCHAR(130) NULL UNIQUE,
      created_by VARCHAR(64) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS chat_members (
      chat_id VARCHAR(64) NOT NULL,
      user_id VARCHAR(64) NOT NULL,
      role ENUM('admin', 'member') NOT NULL DEFAULT 'member',
      joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (chat_id, user_id),
      CONSTRAINT fk_chat_members_chat FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE,
      CONSTRAINT fk_chat_members_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
};
