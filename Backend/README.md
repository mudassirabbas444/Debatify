# Debating App Backend

A comprehensive backend API for a debating application built with Node.js, Express, and MongoDB. This backend provides authentication, debate management, argument submission, voting, and AI-powered argument generation.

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
- **Framework**: Express.js
- **Database**: MongoDB with Mongoose ODM
- **Authentication**: JWT (JSON Web Tokens)
- **Password Hashing**: bcryptjs
- **AI Integration**: OpenRouter API
- **HTTP Client**: Axios

## Prerequisites

- Node.js (v14 or higher)
- MongoDB (local or cloud instance)
- OpenRouter API key (optional, for AI features)

## Installation

1. **Clone the repository**
   ```bash
   cd Backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Configuration**
   Create a `.env` file in the Backend directory:
   ```env
   # Server Configuration
   PORT=5000
   NODE_ENV=development

   # Database Configuration
   MONGODB_URI=mongodb://localhost:27017/debatify

   # JWT Configuration
   JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
   JWT_EXPIRES_IN=7d

   # OpenRouter AI Configuration (Optional)
   OPENROUTER_API_KEY=your-openrouter-api-key
   OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
   ```

4. **Start the server**
   ```bash
   # Development mode with auto-restart
   npm run dev

   # Production mode
   npm start
   ```

## API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user profile
- `POST /api/auth/refresh` - Refresh JWT token
- `POST /api/auth/logout` - User logout

### User Management
- `GET /api/user/profile` - Get user profile
- `PUT /api/user/profile` - Update user profile
- `GET /api/user/debates` - Get user's debates
- `GET /api/user/arguments` - Get user's arguments
- `GET /api/user/voting-history` - Get voting history
- `GET /api/user/stats` - Get user statistics
- `GET /api/user/leaderboard` - Get leaderboard
- `GET /api/user/:username` - Get public user profile

### Debates
- `GET /api/debate` - Get all debates
- `GET /api/debate/trending` - Get trending debates
- `GET /api/debate/:id` - Get debate by ID
- `POST /api/debate` - Create new debate
- `PUT /api/debate/:id` - Update debate
- `POST /api/debate/:id/close` - Close debate
- `GET /api/debate/:id/stats` - Get debate statistics
- `GET /api/debate/search` - Search debates

### Arguments
- `GET /api/argument/debate/:debateId` - Get arguments for debate
- `POST /api/argument` - Submit new argument
- `GET /api/argument/:id` - Get argument by ID
- `PUT /api/argument/:id` - Update argument
- `DELETE /api/argument/:id` - Delete argument
- `POST /api/argument/:id/vote` - Vote on argument
- `DELETE /api/argument/:id/vote` - Remove vote
- `GET /api/argument/top` - Get top arguments
- `GET /api/argument/user/:userId` - Get user's arguments

### Voting
- `POST /api/voting/argument/:argumentId` - Vote on argument
- `DELETE /api/voting/argument/:argumentId` - Remove vote
- `GET /api/voting/history` - Get voting history
- `GET /api/voting/debate/:debateId/stats` - Get debate voting stats
- `GET /api/voting/debate/:debateId/user-votes` - Get user's debate votes
- `GET /api/voting/analytics` - Get voting analytics
- `GET /api/voting/argument/:argumentId/check` - Check vote status

### AI Integration
- `GET /api/ai/test` - Test AI service connection
- `GET /api/ai/status` - Get AI service status
- `GET /api/ai/models` - Get available AI models
- `POST /api/ai/generate-test` - Generate test arguments
- `POST /api/ai/generate-multiple` - Generate multiple arguments
- `GET /api/ai/config` - Get AI configuration

## Database Models

### User
- Authentication fields (username, email, password)
- Profile information (avatar, bio)
- Statistics (debates created, arguments submitted, wins, win rate)
- Activity tracking

### Debate
- Basic info (title, description, category)
- Creator and status management
- Statistics (total arguments, votes, views)
- Trending score calculation
- Auto-close functionality

### Argument
- Content and side (pro/con)
- Author and debate association
- Voting system with voter tracking
- AI generation flag
- Metadata (sources, tags)

### Vote
- User, argument, and debate associations
- Vote type (upvote/downvote)
- Timestamp and metadata
- Duplicate prevention

## AI Integration

The backend integrates with OpenRouter API to automatically generate pro and con arguments for new debates. Features include:

- **Automatic Generation**: Creates arguments when debates are created
- **Fallback System**: Provides default arguments if AI fails
- **Multiple Arguments**: Can generate multiple arguments per side
- **Health Monitoring**: Tracks AI service status
- **Configurable Models**: Supports different AI models

## Security Features

- **JWT Authentication**: Secure token-based authentication
- **Password Hashing**: bcrypt encryption for passwords
- **Rate Limiting**: Prevents abuse of authentication endpoints
- **Input Validation**: Comprehensive request validation
- **CORS Configuration**: Cross-origin resource sharing setup
- **Error Handling**: Secure error responses without sensitive data

## Performance Optimizations

- **Database Indexing**: Optimized queries with proper indexes
- **Pagination**: Efficient data retrieval with pagination
- **Population**: Smart data population to reduce queries
- **Caching**: Trending score calculations
- **Async Operations**: Non-blocking AI generation

## Development

### Running in Development Mode
```bash
npm run dev
```

### Environment Variables
- `PORT`: Server port (default: 5000)
- `NODE_ENV`: Environment mode (development/production)
- `MONGODB_URI`: MongoDB connection string
- `JWT_SECRET`: Secret key for JWT tokens
- `JWT_EXPIRES_IN`: JWT token expiration time
- `OPENROUTER_API_KEY`: OpenRouter API key for AI features

### Testing the API
You can test the API using tools like Postman, Insomnia, or curl. The server includes a health check endpoint:

```bash
curl http://localhost:5000/api/health
```

## Deployment

1. **Set up environment variables** for production
2. **Configure MongoDB** (local or cloud instance)
3. **Set up OpenRouter API key** (optional)
4. **Start the server**:
   ```bash
   npm start
   ```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is licensed under the ISC License. 