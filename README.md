# Debatify

Debatify is a debate platform backend built with Node.js, Express and MongoDB, offering JWT authentication, debate topics, pro/con arguments, voting, leaderboards and AI-generated arguments through OpenRouter.

## Overview

Debatify is a REST API for an online debating application. Users register, create debate topics, post arguments for or against a topic, and vote on arguments. The service can also generate pro and con arguments for a topic with an LLM through the OpenRouter API, with a fallback when the AI call fails. Debates can be closed and a winner determined from votes.

The repository contains the Express/MongoDB backend. The `WebFrontend/debatify` entry is recorded as a git submodule pointer without a `.gitmodules` file, so its contents are not available when this repository is cloned.

## Features

- User registration and login with bcrypt password hashing and JWT access tokens, token refresh and logout endpoints, and rate limiting on register and login
- User profiles, personal debates and arguments, voting history, statistics and a public leaderboard
- Debate topics with categories (politics, technology, sports, entertainment, science, philosophy, other), tags, search, trending debates, status (active, closed, archived), close action and per-debate statistics
- Pro and con arguments, distinguishing user-written from AI-generated arguments, with edit, delete and top-arguments listings
- Voting on arguments with duplicate-vote prevention, vote removal, per-debate vote statistics, a user's votes in a debate, and voting analytics
- AI integration through OpenRouter: single and multiple argument generation, model listing, service status and configuration endpoints, and fallback behavior on AI failure
- Health check endpoint

## Tech stack

- Node.js and Express 5
- MongoDB with Mongoose
- JSON Web Tokens (`jsonwebtoken`) and `bcryptjs`
- OpenRouter API called with Axios (default model `anthropic/claude-3-haiku`)
- `cors`, `dotenv`, `multer`

## Project structure

```
Backend/
  server.js        Express app entry point, middleware and route mounting
  routes/          auth, user, debate, argument, voting and ai route modules
  models/          Mongoose models: User, Debate, Argument, Vote
  middleware/      JWT authentication (required and optional)
  services/        OpenRouter AI service
WebFrontend/
  debatify/        Frontend submodule pointer (contents not included in this clone)
```

## Prerequisites

- Node.js 18 or later
- npm
- A running MongoDB instance (local or hosted)
- An OpenRouter API key for AI argument generation

## Setup and installation

```bash
git clone https://github.com/mudassirabbas444/Debatify.git
cd Debatify/Backend
npm install
```

Create a `.env` file in `Backend/` with the variables below.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `PORT` | Port the server listens on (default `5000`) |
| `MONGODB_URI` | MongoDB connection string (default `mongodb://localhost:27017/debatify`) |
| `JWT_SECRET` | Secret used to sign and verify JWTs |
| `JWT_EXPIRES_IN` | Token lifetime (default `7d`) |
| `OPENROUTER_API_KEY` | API key for OpenRouter AI generation |
| `OPENROUTER_BASE_URL` | OpenRouter base URL (default `https://openrouter.ai/api/v1`) |
| `NODE_ENV` | Set to `development` to return detailed error messages |

## Running locally

```bash
cd Backend
npm run dev
```

`npm run dev` starts the server with nodemon, which is not listed in `package.json`, so install it globally or use `npm start` (`node server.js`) instead. The API is served at `http://localhost:5000` by default, and `GET /api/health` confirms it is running.

## API overview

| Route group | Highlights |
| --- | --- |
| `/api/auth` | `POST /register`, `POST /login`, `GET /me`, `POST /refresh`, `POST /logout` |
| `/api/user` (authenticated) | `GET/PUT /profile`, `/debates`, `/arguments`, `/voting-history`, `/stats`, `/leaderboard`, `/:username`, `/:username/debates` |
| `/api/debate` | `GET /`, `/trending`, `/search`, `/:id`, `/:id/stats`; `POST /`, `PUT /:id`, `POST /:id/close` |
| `/api/argument` | `GET /debate/:debateId`, `/top`, `/user/:userId`, `/:id`; `POST /`, `PUT /:id`, `DELETE /:id`, `POST` and `DELETE /:id/vote` |
| `/api/voting` | `POST` and `DELETE /argument/:argumentId`, `GET /history`, `/analytics`, `/debate/:debateId/stats`, `/debate/:debateId/user-votes`, `/argument/:argumentId/check` |
| `/api/ai` | `GET /test`, `/status`, `/models`, `/config`; `POST /generate-test`, `/generate-multiple` |
| `/api/health` | `GET` service health check |

Create, update, delete, vote and AI generation routes require a `Bearer` token in the `Authorization` header.
