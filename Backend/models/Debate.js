const mongoose = require('mongoose');

const debateSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 1000
  },
  creator: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  category: {
    type: String,
    enum: ['politics', 'technology', 'sports', 'entertainment', 'science', 'philosophy', 'other'],
    default: 'other'
  },
  status: {
    type: String,
    enum: ['active', 'closed', 'archived'],
    default: 'active'
  },
  closingDate: {
    type: Date,
    default: null
  },
  autoClose: {
    type: Boolean,
    default: false
  },
  autoCloseDuration: {
    type: Number, // in hours
    default: 24
  },
  stats: {
    totalArguments: {
      type: Number,
      default: 0
    },
    totalVotes: {
      type: Number,
      default: 0
    },
    proArguments: {
      type: Number,
      default: 0
    },
    conArguments: {
      type: Number,
      default: 0
    },
    views: {
      type: Number,
      default: 0
    }
  },
  winningArgument: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Argument',
    default: null
  },
  winningSide: {
    type: String,
    enum: ['pro', 'con', null],
    default: null
  },
  tags: [{
    type: String,
    trim: true,
    maxlength: 20
  }],
  isTrending: {
    type: Boolean,
    default: false
  },
  trendingScore: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

// Indexes for better query performance
debateSchema.index({ status: 1, createdAt: -1 });
debateSchema.index({ category: 1, status: 1 });
debateSchema.index({ creator: 1 });
debateSchema.index({ 'stats.totalVotes': -1 });
debateSchema.index({ trendingScore: -1 });
debateSchema.index({ title: 'text', description: 'text' });

// Pre-save middleware to set auto-close date
debateSchema.pre('save', function(next) {
  if (this.isNew && this.autoClose && !this.closingDate) {
    this.closingDate = new Date(Date.now() + (this.autoCloseDuration * 60 * 60 * 1000));
  }
  next();
});

// Method to update trending score
debateSchema.methods.updateTrendingScore = function() {
  const timeWeight = Math.exp(-0.1 * (Date.now() - this.createdAt.getTime()) / (1000 * 60 * 60)); // Decay over hours
  this.trendingScore = (this.stats.totalVotes * 0.6 + this.stats.totalArguments * 0.3 + this.stats.views * 0.1) * timeWeight;
  this.isTrending = this.trendingScore > 10;
  return this.save();
};

// Method to close debate
debateSchema.methods.closeDebate = function() {
  this.status = 'closed';
  this.closingDate = new Date();
  return this.save();
};

// Method to determine winner
debateSchema.methods.determineWinner = async function() {
  const Argument = mongoose.model('Argument');
  
  // Get the argument with highest votes
  const topArgument = await Argument.findOne({ 
    debate: this._id 
  }).sort({ votes: -1 });
  
  if (topArgument) {
    this.winningArgument = topArgument._id;
    this.winningSide = topArgument.side;
    
    // Update user stats
    if (topArgument.author) {
      const User = mongoose.model('User');
      const user = await User.findById(topArgument.author);
      if (user) {
        user.stats.totalWins += 1;
        await user.updateStats();
      }
    }
  }
  
  return this.save();
};

// Static method to get trending debates
debateSchema.statics.getTrending = function(limit = 10) {
  return this.find({ status: 'active' })
    .sort({ trendingScore: -1 })
    .limit(limit)
    .populate('creator', 'username avatar')
    .populate('winningArgument', 'content side votes');
};

// Static method to get debates by category
debateSchema.statics.getByCategory = function(category, page = 1, limit = 20) {
  const skip = (page - 1) * limit;
  return this.find({ category, status: 'active' })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .populate('creator', 'username avatar');
};

module.exports = mongoose.model('Debate', debateSchema); 