const mongoose = require('mongoose');

const voteSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  argument: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Argument',
    required: true
  },
  debate: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Debate',
    required: true
  },
  side: {
    type: String,
    enum: ['pro', 'con'],
    required: true
  },
  voteType: {
    type: String,
    enum: ['upvote', 'downvote'],
    default: 'upvote'
  },
  metadata: {
    userAgent: String,
    ipAddress: String,
    timestamp: {
      type: Date,
      default: Date.now
    }
  }
}, {
  timestamps: true
});

// Compound index to prevent duplicate votes
voteSchema.index({ user: 1, argument: 1 }, { unique: true });

// Index for querying user's voting history
voteSchema.index({ user: 1, createdAt: -1 });

// Index for debate voting analytics
voteSchema.index({ debate: 1, side: 1 });

// Pre-save middleware to validate vote
voteSchema.pre('save', async function(next) {
  // Check if user is trying to vote on their own argument
  const Argument = mongoose.model('Argument');
  const argument = await Argument.findById(this.argument);
  
  if (argument && argument.author && argument.author.toString() === this.user.toString()) {
    return next(new Error('Users cannot vote on their own arguments'));
  }
  
  next();
});

// Static method to get user's voting history
voteSchema.statics.getUserVotingHistory = function(userId, page = 1, limit = 20) {
  const skip = (page - 1) * limit;
  return this.find({ user: userId })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .populate('argument', 'content side votes')
    .populate('debate', 'title')
    .populate('user', 'username');
};

// Static method to get debate voting statistics
voteSchema.statics.getDebateVotingStats = function(debateId) {
  return this.aggregate([
    { $match: { debate: new mongoose.Types.ObjectId(debateId) } },
    {
      $group: {
        _id: '$side',
        totalVotes: { $sum: 1 },
        upvotes: {
          $sum: { $cond: [{ $eq: ['$voteType', 'upvote'] }, 1, 0] }
        },
        downvotes: {
          $sum: { $cond: [{ $eq: ['$voteType', 'downvote'] }, 1, 0] }
        }
      }
    }
  ]);
};

// Static method to check if user has voted on argument
voteSchema.statics.hasUserVoted = function(userId, argumentId) {
  return this.findOne({ user: userId, argument: argumentId });
};

// Static method to get user's votes for a debate
voteSchema.statics.getUserDebateVotes = function(userId, debateId) {
  return this.find({ user: userId, debate: debateId })
    .populate('argument', 'content side votes');
};

// Static method to remove vote
voteSchema.statics.removeVote = async function(userId, argumentId) {
  const vote = await this.findOneAndDelete({ user: userId, argument: argumentId });
  
  if (vote) {
    // Update argument vote count
    const Argument = mongoose.model('Argument');
    const argument = await Argument.findById(argumentId);
    if (argument) {
      if (vote.voteType === 'upvote') {
        argument.votes -= 1;
      } else {
        argument.votes += 1;
      }
      await argument.save();
    }
  }
  
  return vote;
};

module.exports = mongoose.model('Vote', voteSchema); 