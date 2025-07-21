const express = require('express');
const User = require('../models/User');
const Debate = require('../models/Debate');
const Argument = require('../models/Argument');
const Vote = require('../models/Vote');

const router = express.Router();

// Get user profile
router.get('/profile', async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    
    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        message: 'User profile could not be found'
      });
    }

    res.json({
      user: user.getPublicProfile()
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({
      error: 'Profile retrieval failed',
      message: 'An error occurred while retrieving your profile'
    });
  }
});

// Update user profile
router.put('/profile', async (req, res) => {
  try {
    const { username, bio, avatar } = req.body;
    const updateData = {};

    // Only allow updating certain fields
    if (username !== undefined) {
      // Check if username is already taken
      const existingUser = await User.findOne({ username, _id: { $ne: req.user._id } });
      if (existingUser) {
        return res.status(409).json({
          error: 'Username taken',
          message: 'This username is already taken'
        });
      }
      updateData.username = username;
    }

    if (bio !== undefined) {
      updateData.bio = bio;
    }

    if (avatar !== undefined) {
      updateData.avatar = avatar;
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      updateData,
      { new: true, runValidators: true }
    ).select('-password');

    res.json({
      message: 'Profile updated successfully',
      user: updatedUser.getPublicProfile()
    });
  } catch (error) {
    console.error('Update profile error:', error);
    
    if (error.code === 11000) {
      return res.status(409).json({
        error: 'Duplicate field',
        message: 'Username already exists'
      });
    }
    
    res.status(500).json({
      error: 'Profile update failed',
      message: 'An error occurred while updating your profile'
    });
  }
});

// Get user's debates
router.get('/debates', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const debates = await Debate.find({ creator: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('winningArgument', 'content side votes');

    const total = await Debate.countDocuments({ creator: req.user._id });

    res.json({
      debates,
      pagination: {
        current: page,
        total: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get user debates error:', error);
    res.status(500).json({
      error: 'Failed to retrieve debates',
      message: 'An error occurred while retrieving your debates'
    });
  }
});

// Get user's arguments
router.get('/arguments', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const arguments = await Argument.find({ author: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('debate', 'title status');

    const total = await Argument.countDocuments({ author: req.user._id });

    res.json({
      arguments,
      pagination: {
        current: page,
        total: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get user arguments error:', error);
    res.status(500).json({
      error: 'Failed to retrieve arguments',
      message: 'An error occurred while retrieving your arguments'
    });
  }
});

// Get user's voting history
router.get('/voting-history', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const votes = await Vote.getUserVotingHistory(req.user._id, page, limit);
    const total = await Vote.countDocuments({ user: req.user._id });

    res.json({
      votes,
      pagination: {
        current: page,
        total: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get voting history error:', error);
    res.status(500).json({
      error: 'Failed to retrieve voting history',
      message: 'An error occurred while retrieving your voting history'
    });
  }
});

// Get user statistics
router.get('/stats', async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    
    // Get additional stats
    const totalArguments = await Argument.countDocuments({ author: req.user._id });
    const totalDebates = await Debate.countDocuments({ creator: req.user._id });
    const totalVotes = await Vote.countDocuments({ user: req.user._id });
    
    // Get recent activity
    const recentArguments = await Argument.find({ author: req.user._id })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('debate', 'title');

    const recentDebates = await Debate.find({ creator: req.user._id })
      .sort({ createdAt: -1 })
      .limit(5);

    // Calculate win rate
    const winRate = totalArguments > 0 ? (user.stats.totalWins / totalArguments) * 100 : 0;

    res.json({
      stats: {
        ...user.stats,
        totalArguments,
        totalDebates,
        totalVotes,
        winRate: Math.round(winRate * 100) / 100
      },
      recentActivity: {
        arguments: recentArguments,
        debates: recentDebates
      }
    });
  } catch (error) {
    console.error('Get user stats error:', error);
    res.status(500).json({
      error: 'Failed to retrieve statistics',
      message: 'An error occurred while retrieving your statistics'
    });
  }
});

// Get leaderboard
router.get('/leaderboard', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 20;
    const category = req.query.category; // 'wins', 'arguments', 'debates'

    let sortCriteria = {};
    switch (category) {
      case 'wins':
        sortCriteria = { 'stats.totalWins': -1 };
        break;
      case 'arguments':
        sortCriteria = { 'stats.argumentsSubmitted': -1 };
        break;
      case 'debates':
        sortCriteria = { 'stats.debatesCreated': -1 };
        break;
      default:
        sortCriteria = { 'stats.totalWins': -1 };
    }

    const leaderboard = await User.find({ isActive: true })
      .sort(sortCriteria)
      .limit(limit)
      .select('username avatar stats');

    res.json({
      leaderboard,
      category: category || 'wins'
    });
  } catch (error) {
    console.error('Get leaderboard error:', error);
    res.status(500).json({
      error: 'Failed to retrieve leaderboard',
      message: 'An error occurred while retrieving the leaderboard'
    });
  }
});

// Get user by username (public profile)
router.get('/:username', async (req, res) => {
  try {
    const { username } = req.params;
    
    const user = await User.findOne({ username, isActive: true }).select('-password -email');
    
    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        message: 'User profile could not be found'
      });
    }

    // Get user's public stats
    const totalArguments = await Argument.countDocuments({ author: user._id });
    const totalDebates = await Debate.countDocuments({ creator: user._id });
    const winRate = totalArguments > 0 ? (user.stats.totalWins / totalArguments) * 100 : 0;

    res.json({
      user: {
        ...user.getPublicProfile(),
        stats: {
          ...user.stats,
          totalArguments,
          totalDebates,
          winRate: Math.round(winRate * 100) / 100
        }
      }
    });
  } catch (error) {
    console.error('Get user by username error:', error);
    res.status(500).json({
      error: 'Failed to retrieve user profile',
      message: 'An error occurred while retrieving the user profile'
    });
  }
});

// Get user's public debates
router.get('/:username/debates', async (req, res) => {
  try {
    const { username } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const user = await User.findOne({ username, isActive: true });
    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        message: 'User could not be found'
      });
    }

    const debates = await Debate.find({ creator: user._id, status: 'active' })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('winningArgument', 'content side votes');

    const total = await Debate.countDocuments({ creator: user._id, status: 'active' });

    res.json({
      debates,
      pagination: {
        current: page,
        total: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get user debates error:', error);
    res.status(500).json({
      error: 'Failed to retrieve debates',
      message: 'An error occurred while retrieving the debates'
    });
  }
});

module.exports = router; 