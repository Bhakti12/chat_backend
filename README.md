# Chat Backend (Node.js + TypeScript + MySQL + Firebase Firestore)

Backend service for 1:1 and group chats built with strict TypeScript, Express, MySQL (users, chats, memberships), and Firebase Firestore (messages, read receipts, last seen tracking).

## Tech Stack

- **Runtime & Language:** Node.js, TypeScript (`strict: true`)
- **Web Framework:** Express 5
- **Relational Database:** MySQL (`mysql2/promise`)
- **NoSQL Database:** Firebase Cloud Firestore (`firebase-admin`)

## Project Structure

```text
chat_backend/
├── index.ts
├── package.json
├── tsconfig.json
├── .env
├── .gitignore
└── src/
    ├── config/
    │   ├── database_connection.ts
    │   └── env.ts
    ├── controller/
    │   └── chat_controller.ts
    ├── error/
    │   └── error_handler.ts
    ├── repository/
    │   └── chat_repo.ts
    ├── routes/
    │   ├── chat_route.ts
    │   └── main_route.ts
    └── service/
        └── chat_service.ts
```

### Architecture Layers

- **Routes (`src/routes/`)**: Maps HTTP endpoints to controller handlers.
- **Controller (`src/controller/`)**: Parses request params/query/body, calls service methods, and sends formatted JSON responses.
- **Service (`src/service/`)**: Contains validation, membership/permission checks, and business logic.
- **Repository (`src/repository/`)**: Executes MySQL queries and Firestore document/collection operations.
- **Error Handler (`src/error/error_handler.ts`)**: Provides `AppError`, `sendResponse`, `notFoundHandler`, and `globalErrorHandler`.

## Setup Instructions

### 1. Prerequisites

- Node.js 18+
- MySQL Server running locally or remotely
- A Firebase project with **Cloud Firestore** enabled

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure MySQL

Create the database in MySQL:

```sql
CREATE DATABASE IF NOT EXISTS chat_app;
```

The `users`, `chats`, and `chat_members` tables are created automatically when the server starts.

### 4. Configure Firebase Firestore

1. Open your project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Firestore Database** and create the `(default)` database.
3. Go to **Project Settings -> Service accounts -> Generate new private key**.
4. Save the downloaded JSON file as `firebase-service-account.json` in the project root (or provide the credentials directly in `.env`).

### 5. Environment Variables

Create a `.env` file in the root directory:

```env
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=chat_app
FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json
```

Alternatively, instead of `FIREBASE_SERVICE_ACCOUNT_PATH`, you can set:

```env
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_CLIENT_EMAIL=your-service-account-email
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

### 6. Run the Server

Development (watch mode):

```bash
npm run dev
```

Type-check and build:

```bash
npm run typecheck
npm run build
```

Production:

```bash
npm run start:prod
```

## Database Schema

### MySQL Tables

#### `users`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `VARCHAR(64)` | `PRIMARY KEY` |
| `name` | `VARCHAR(255)` | `NULL` |
| `created_at` | `TIMESTAMP` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` |

#### `chats`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `VARCHAR(64)` | `PRIMARY KEY` |
| `type` | `ENUM('direct', 'group')` | `NOT NULL DEFAULT 'direct'` |
| `name` | `VARCHAR(255)` | `NULL` |
| `direct_key` | `VARCHAR(130)` | `NULL UNIQUE` |
| `created_by` | `VARCHAR(64)` | `NULL` |
| `created_at` | `TIMESTAMP` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` |
| `updated_at` | `TIMESTAMP` | `NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` |

#### `chat_members`
| Column | Type | Constraints |
| --- | --- | --- |
| `chat_id` | `VARCHAR(64)` | `NOT NULL`, `PRIMARY KEY (chat_id, user_id)`, `FK -> chats(id) ON DELETE CASCADE` |
| `user_id` | `VARCHAR(64)` | `NOT NULL`, `PRIMARY KEY (chat_id, user_id)`, `FK -> users(id) ON DELETE CASCADE` |
| `role` | `ENUM('admin', 'member')` | `NOT NULL DEFAULT 'member'` |
| `joined_at` | `TIMESTAMP` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` |

### Firebase Firestore Structure

- `chats/{chatId}/messages/{messageId}`
  - `chatId`: `string`
  - `senderId`: `string`
  - `text`: `string`
  - `createdAt`: `Timestamp`
  - `updatedAt`: `Timestamp | null`
  - `isEdited`: `boolean`
  - `isDeleted`: `boolean`
  - `readBy`: `Record<string, Timestamp>`
- `chats/{chatId}/lastSeen/{userId}`
  - `chatId`: `string`
  - `userId`: `string`
  - `messageId`: `string`
  - `updatedAt`: `Timestamp`

## Standard Response Format

### Success Response

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Success message",
  "data": {}
}
```

### Error Response

```json
{
  "status": false,
  "statusCode": 400,
  "message": "Error description"
}
```

## API Reference

### Health Check

- **GET** `/health`

Response (`200`):

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Server is healthy"
}
```

### 1. Create or Get 1:1 Chat

- **POST** `/chat/create`

Request Body:

```json
{
  "userAId": "user_1",
  "userBId": "user_2"
}
```

Response (`201` if created, `200` if existing):

```json
{
  "status": true,
  "statusCode": 201,
  "message": "Chat created successfully",
  "data": {
    "chatId": "4892de4a-dddc-4ec0-8c8a-6fb971ba3584"
  }
}
```

### 2. Send Message

- **POST** `/chat/:chatId/message/send`

Request Body:

```json
{
  "senderId": "user_1",
  "text": "Hello!"
}
```

Response (`201`):

```json
{
  "status": true,
  "statusCode": 201,
  "message": "Message sent successfully",
  "data": {
    "messageId": "QC5mICJCOM1ocfZfcymj",
    "chatId": "4892de4a-dddc-4ec0-8c8a-6fb971ba3584",
    "senderId": "user_1",
    "text": "Hello!",
    "createdAt": "2026-12-02T18:55:40.123Z",
    "updatedAt": null,
    "isEdited": false,
    "isDeleted": false,
    "readBy": {}
  }
}
```

### 3. Get Messages

- **GET** `/chat/:chatId/messages?limit=50`
  - `limit` (optional query param, integer `1`–`200`, defaults to `50`)

Response (`200`):

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Messages retrieved successfully",
  "data": {
    "chatId": "4892de4a-dddc-4ec0-8c8a-6fb971ba3584",
    "messages": [
      {
        "messageId": "QC5mICJCOM1ocfZfcymj",
        "chatId": "4892de4a-dddc-4ec0-8c8a-6fb971ba3584",
        "senderId": "user_1",
        "text": "Hello!",
        "createdAt": "2026-12-02T18:55:40.123Z",
        "updatedAt": null,
        "isEdited": false,
        "isDeleted": false,
        "readBy": {
          "user_2": "2026-12-02T18:55:42.456Z"
        }
      }
    ]
  }
}
```

### 4. Mark Message Read

- **POST** `/chat/:chatId/message/:messageId/read`

Request Body:

```json
{
  "userId": "user_2"
}
```

Response (`200`):

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Read receipt updated successfully",
  "data": {
    "chatId": "4892de4a-dddc-4ec0-8c8a-6fb971ba3584",
    "messageId": "QC5mICJCOM1ocfZfcymj",
    "userId": "user_2",
    "readAt": "2026-12-02T18:55:42.456Z"
  }
}
```

### 5. Update Last Seen Message

- **POST** `/chat/:chatId/lastseen`

Request Body:

```json
{
  "userId": "user_2",
  "messageId": "QC5mICJCOM1ocfZfcymj"
}
```

Response (`200`):

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Last seen updated successfully",
  "data": {
    "chatId": "4892de4a-dddc-4ec0-8c8a-6fb971ba3584",
    "userId": "user_2",
    "messageId": "QC5mICJCOM1ocfZfcymj",
    "updatedAt": "2026-12-02T18:55:43.789Z"
  }
}
```

### 6. List User Chats

- **GET** `/user/:userId/chats`

Response (`200`):

```json
{
  "status": true,
  "statusCode": 200,
  "message": "User chats retrieved successfully",
  "data": {
    "userId": "user_1",
    "chats": [
      {
        "chatId": "4892de4a-dddc-4ec0-8c8a-6fb971ba3584",
        "type": "direct",
        "name": null,
        "memberIds": ["user_1", "user_2"],
        "createdAt": "2026-12-02T18:55:39.000Z",
        "updatedAt": "2026-12-02T18:55:40.000Z"
      }
    ]
  }
}
```

### Bonus APIs: Group Chat Management

#### Create Group Chat
- **POST** `/chat/group/create`

Request Body:

```json
{
  "name": "Engineering Team",
  "creatorId": "user_1",
  "memberIds": ["user_2", "user_3"]
}
```

Response (`201`):

```json
{
  "status": true,
  "statusCode": 201,
  "message": "Group chat created successfully",
  "data": {
    "chatId": "b62449bd-91b0-4791-82d1-a71a4c39fa4e",
    "type": "group",
    "name": "Engineering Team",
    "creatorId": "user_1",
    "memberIds": ["user_1", "user_2", "user_3"]
  }
}
```

#### Get Chat Details
- **GET** `/chat/:chatId`

Response (`200`):

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Chat details retrieved successfully",
  "data": {
    "chatId": "b62449bd-91b0-4791-82d1-a71a4c39fa4e",
    "type": "group",
    "name": "Engineering Team",
    "createdBy": "user_1",
    "memberIds": ["user_1", "user_2", "user_3"],
    "createdAt": "2026-12-02T18:55:44.000Z",
    "updatedAt": "2026-12-02T18:55:44.000Z"
  }
}
```

#### Rename Group Chat
- **PATCH** `/chat/:chatId/group`

Request Body:

```json
{
  "requesterId": "user_1",
  "name": "Backend Team"
}
```

Response (`200`):

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Group name updated successfully",
  "data": {
    "chatId": "b62449bd-91b0-4791-82d1-a71a4c39fa4e",
    "name": "Backend Team"
  }
}
```

#### Add Group Members
- **POST** `/chat/:chatId/members/add`

Request Body:

```json
{
  "requesterId": "user_1",
  "userIds": ["user_4"]
}
```

Response (`200`):

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Group members added successfully",
  "data": {
    "chatId": "b62449bd-91b0-4791-82d1-a71a4c39fa4e",
    "memberIds": ["user_1", "user_2", "user_3", "user_4"]
  }
}
```

#### Remove Group Member
- **DELETE** `/chat/:chatId/members/:userId`

Request Body:

```json
{
  "requesterId": "user_1"
}
```

Response (`200`):

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Group member removed successfully",
  "data": {
    "chatId": "b62449bd-91b0-4791-82d1-a71a4c39fa4e",
    "memberIds": ["user_1", "user_2", "user_3"]
  }
}
```

### Bonus APIs: Message Edit & Delete

#### Edit Message
- **PATCH** `/chat/:chatId/message/:messageId`

Request Body:

```json
{
  "senderId": "user_1",
  "text": "Hello (edited)!"
}
```

Response (`200`):

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Message updated successfully",
  "data": {
    "messageId": "QC5mICJCOM1ocfZfcymj",
    "chatId": "4892de4a-dddc-4ec0-8c8a-6fb971ba3584",
    "senderId": "user_1",
    "text": "Hello (edited)!",
    "createdAt": "2026-12-02T18:55:40.123Z",
    "updatedAt": "2026-12-02T18:55:45.000Z",
    "isEdited": true,
    "isDeleted": false,
    "readBy": {}
  }
}
```

#### Delete Message
- **DELETE** `/chat/:chatId/message/:messageId`

Request Body:

```json
{
  "senderId": "user_1"
}
```

Response (`200`):

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Message deleted successfully",
  "data": {
    "messageId": "QC5mICJCOM1ocfZfcymj",
    "chatId": "4892de4a-dddc-4ec0-8c8a-6fb971ba3584",
    "senderId": "user_1",
    "text": "",
    "createdAt": "2026-12-02T18:55:40.123Z",
    "updatedAt": "2026-12-02T18:55:46.000Z",
    "isEdited": true,
    "isDeleted": true,
    "readBy": {}
  }
}
```
