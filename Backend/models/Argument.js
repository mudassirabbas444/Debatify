const mongoose = require('mongoose');

const argumentSchema = new mongoose.Schema({
  content: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000
  },
  debate: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Debate',
    required: true
  },
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null // null for AI-generated arguments
  },
  side: {
    type: String,
    enum: ['pro', 'con'],
    required: true
  },
  isAIGenerated: {
    type: Boolean,
    default: false
  },
  votes: {
    type: Number,
    default: 0
  },
  voters: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    votedAt: {
      type: Date,
      default: Date.now
    }
  }],
  isWinning: {
    type: Boolean,
    default: false
  },
  metadata: {
    sources: [{
      type: String,
      trim: true
    }],
    tags: [{
      type: String,
      trim: true,
      maxlength: 20
    }],
    aiModel: {
      type: String,
      default: null
    }
  },
  status: {
    type: String,
    enum: ['active', 'flagged', 'removed'],
    default: 'active'
  }
}, {
  timestamps: true
});

argumentSchema.index({ debate: 1, side: 1 });
argumentSchema.index({ debate: 1, votes: -1 });
argumentSchema.index({ author: 1 });
argumentSchema.index({ isAIGenerated: 1 });
argumentSchema.index({ 'voters.user': 1 });

argumentSchema.pre('save', async function(next) {
  if (this.isNew) {
    const Debate = mongoose.model('Debate');
    const debate = await Debate.findById(this.debate);
    if (debate) {
      debate.stats.totalArguments += 1;
      if (this.side === 'pro') {
        debate.stats.proArguments += 1;
      } else {
        debate.stats.conArguments += 1;
      }
      await debate.save();
    }
  }
  next();
});

argumentSchema.methods.addVote = async function(userId) {
  const existingVote = this.voters.find(vote => vote.user.toString() === userId.toString());
  if (existingVote) {
    throw new Error('User has already voted on this argument');
  }
  
  this.voters.push({ user: userId });
  this.votes += 1;
  
  const Debate = mongoose.model('Debate');
  const debate = await Debate.findById(this.debate);
  if (debate) {
    debate.stats.totalVotes += 1;
    await debate.save();
  }
  
  return this.save();
};

argumentSchema.methods.removeVote = async function(userId) {
  const voteIndex = this.voters.findIndex(vote => vote.user.toString() === userId.toString());
  if (voteIndex === -1) {
    throw new Error('User has not voted on this argument');
  }
  
  this.voters.splice(voteIndex, 1);
  this.votes -= 1;
  
  const Debate = mongoose.model('Debate');
  const debate = await Debate.findById(this.debate);
  if (debate) {
    debate.stats.totalVotes -= 1;
    await debate.save();
  }
  
  return this.save();
};

argumentSchema.methods.hasUserVoted = function(userId) {
  return this.voters.some(vote => vote.user.toString() === userId.toString());
};

argumentSchema.methods.getVoteCount = function() {
  return this.votes;
};

argumentSchema.statics.getByDebate = function(debateId, side = null, sortBy = 'votes') {
  let query = { debate: debateId, status: 'active' };
  if (side) {
    query.side = side;
  }
  
  let sortOptions = {};
  if (sortBy === 'votes') {
    sortOptions = { votes: -1, createdAt: 1 };
  } else if (sortBy === 'time') {
    sortOptions = { createdAt: -1 };
  }
  
  return this.find(query)
    .sort(sortOptions)
    .populate('author', 'username avatar')
    .populate('voters.user', 'username');
};

argumentSchema.statics.getTopArguments = function(limit = 10) {
  return this.find({ status: 'active' })
    .sort({ votes: -1 })
    .limit(limit)
    .populate('author', 'username avatar')
    .populate('debate', 'title');
};
  
argumentSchema.statics.createAIArgument = function(debateId, content, side, aiModel = 'openrouter') {
  return this.create({
    content,
    debate: debateId,
    side,
    isAIGenerated: true,
    metadata: {
      aiModel
    }
  });
};

module.exports = mongoose.model('Argument', argumentSchema); 