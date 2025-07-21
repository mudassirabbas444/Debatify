# Debating App Backend

A comprehensive Website for a debating application built with Node.js, Express, and MongoDB. This provides authentication, debate management, argument submission, voting, and AI-powered argument generation.

## Features

### 🔐 Authentication Module
- User registration and login with JWT tokens
- Password encryption using bcrypt
- Token-based authentication for protected routes
- User profile management

### 👤 User Module
- User profiles with statistics (debates created, arguments submitted, wins)
- Leaderboard functionality
- User activity tracking
- Public user profiles

### 🗣️ Debate Topic Module
- Create and manage debate topics
- Auto-generate AI arguments using OpenRouter
- Debate categorization and tagging
- Trending debates algorithm
- Debate closing and winner determination

### 💬 Argument Module
- Submit user arguments (Pro/Con)
- Distinguish between AI-generated and user arguments
- Argument voting system
- Argument metadata (sources, tags)

### 🗳️ Voting Module
- Vote on arguments with duplicate prevention
- Voting history tracking
- Vote analytics and statistics
- Real-time vote count updates

### 🤖 AI Integration Module
- OpenRouter API integration for argument generation
- Fallback mechanisms for AI failures
- Multiple argument generation
- AI service health monitoring

## Tech Stack

- **Runtime**: Node.js
- **Framework**: MERN
- **Database**: MongoDB with Mongoose ODM
- **Authentication**: JWT (JSON Web Tokens)
- **Password Hashing**: bcryptjs
- **AI Integration**: OpenRouter API
- **HTTP Client**: Axios

