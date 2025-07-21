const express = require('express');
const Argument = require('../models/Argument');
const Debate = require('../models/Debate');
const User = require('../models/User');
const { authenticateToken, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// Get arguments for a debate
router.get('/debate/:debateId', optionalAuth, async (req, res) => {
  try {
    const { debateId } = req.params;
    const { side, sortBy = 'votes' } = req.query;

    // Check if debate exists
    const debate = await Debate.findById(debateId);
    if (!debate) {
      return res.status(404).json({
        error: 'Debate not found',
        message: 'The requested debate could not be found'
      });
    }

    // Get arguments
    const arguments = await Argument.getByDebate(debateId, side, sortBy);

    // Check if user has voted on any arguments
    let userVotes = {};
    if (req.user) {
      const userVoteData = await Argument.find({ 
        debate: debateId,
        'voters.user': req.user._id 
      }).select('_id');
      userVotes = userVoteData.reduce((acc, arg) => {
        acc[arg._id.toString()] = true;
        return acc;
      }, {});
    }

    res.json({
      arguments,
      userVotes,
      debate: {
        id: debate._id,
        title: debate.title,
        status: debate.status,
        winningSide: debate.winningSide
      }
    });
  } catch (error) {
    console.error('Get arguments error:', error);
    res.status(500).json({
      error: 'Failed to retrieve arguments',
      message: 'An error occurred while retrieving arguments'
    });
  }
});

// Submit new argument (requires authentication)
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { debateId, content, side, sources, tags } = req.body;

    // Validation
    if (!debateId || !content || !side) {
      return res.status(400).json({
        error: 'Missing required fields',
        message: 'Debate ID, content, and side are required'
      });
    }

    if (content.length > 2000) {
      return res.status(400).json({
        error: 'Content too long',
        message: 'Argument content must be 2000 characters or less'
      });
    }

    if (!['pro', 'con'].includes(side)) {
      return res.status(400).json({
        error: 'Invalid side',
        message: 'Side must be either "pro" or "con"'
      });
    }

    // Check if debate exists and is active
    const debate = await Debate.findById(debateId);
    if (!debate) {
      return res.status(404).json({
        error: 'Debate not found',
        message: 'The requested debate could not be found'
      });
    }

    if (debate.status !== 'active') {
      return res.status(400).json({
        error: 'Debate not active',
        message: 'Cannot submit arguments to a closed debate'
      });
    }

    // Check if user has already submitted an argument for this debate
    const existingArgument = await Argument.findOne({
      debate: debateId,
      author: req.user._id
    });

    if (existingArgument) {
      return res.status(409).json({
        error: 'Argument already submitted',
        message: 'You have already submitted an argument for this debate'
      });
    }

    // Create argument
    const argument = new Argument({
      content,
      debate: debateId,
      author: req.user._id,
      side,
      metadata: {
        sources: sources || [],
        tags: tags || []
      }
    });

    await argument.save();

    // Update user stats
    const user = await User.findById(req.user._id);
    user.stats.argumentsSubmitted += 1;
    await user.save();

    // Populate author info
    await argument.populate('author', 'username avatar');

    res.status(201).json({
      message: 'Argument submitted successfully',
      argument
    });
  } catch (error) {
    console.error('Submit argument error:', error);
    res.status(500).json({
      error: 'Failed to submit argument',
      message: 'An error occurred while submitting the argument'
    });
  }
});

// Get argument by ID
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const argument = await Argument.findById(id)
      .populate('author', 'username avatar')
      .populate('debate', 'title status')
      .populate('voters.user', 'username');

    if (!argument) {
      return res.status(404).json({
        error: 'Argument not found',
        message: 'The requested argument could not be found'
      });
    }

    // Check if user has voted
    let hasVoted = false;
    if (req.user) {
      hasVoted = argument.hasUserVoted(req.user._id);
    }

    res.json({
      argument,
      hasVoted
    });
  } catch (error) {
    console.error('Get argument error:', error);
    res.status(500).json({
      error: 'Failed to retrieve argument',
      message: 'An error occurred while retrieving the argument'
    });
  }
});

// Update argument (author only)
router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { content, sources, tags } = req.body;

    const argument = await Argument.findById(id);
    if (!argument) {
      return res.status(404).json({
        error: 'Argument not found',
        message: 'The requested argument could not be found'
      });
    }

    // Check ownership
    if (argument.author && argument.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        error: 'Access denied',
        message: 'You can only edit your own arguments'
      });
    }

    // Check if debate is still active
    const debate = await Debate.findById(argument.debate);
    if (debate.status !== 'active') {
      return res.status(400).json({
        error: 'Debate not active',
        message: 'Cannot edit arguments in a closed debate'
      });
    }

    // Update fields
    const updateData = {};
    if (content !== undefined) {
      if (content.length > 2000) {
        return res.status(400).json({
          error: 'Content too long',
          message: 'Argument content must be 2000 characters or less'
        });
      }
      updateData.content = content;
    }
    if (sources !== undefined) updateData['metadata.sources'] = sources;
    if (tags !== undefined) updateData['metadata.tags'] = tags;

    const updatedArgument = await Argument.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    ).populate('author', 'username avatar');

    res.json({
      message: 'Argument updated successfully',
      argument: updatedArgument
    });
  } catch (error) {
    console.error('Update argument error:', error);
    res.status(500).json({
      error: 'Failed to update argument',
      message: 'An error occurred while updating the argument'
    });
  }
});

// Delete argument (author only)
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const argument = await Argument.findById(id);
    if (!argument) {
      return res.status(404).json({
        error: 'Argument not found',
        message: 'The requested argument could not be found'
      });
    }

    // Check ownership
    if (argument.author && argument.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        error: 'Access denied',
        message: 'You can only delete your own arguments'
      });
    }

    // Check if debate is still active
    const debate = await Debate.findById(argument.debate);
    if (debate.status !== 'active') {
      return res.status(400).json({
        error: 'Debate not active',
        message: 'Cannot delete arguments in a closed debate'
      });
    }

    await Argument.findByIdAndDelete(id);

    // Update user stats
    const user = await User.findById(req.user._id);
    user.stats.argumentsSubmitted = Math.max(0, user.stats.argumentsSubmitted - 1);
    await user.save();

    res.json({
      message: 'Argument deleted successfully'
    });
  } catch (error) {
    console.error('Delete argument error:', error);
    res.status(500).json({
      error: 'Failed to delete argument',
      message: 'An error occurred while deleting the argument'
    });
  }
});

// Vote on argument
router.post('/:id/vote', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { voteType = 'upvote' } = req.body;

    if (!['upvote', 'downvote'].includes(voteType)) {
      return res.status(400).json({
        error: 'Invalid vote type',
        message: 'Vote type must be either "upvote" or "downvote"'
      });
    }

    const argument = await Argument.findById(id);
    if (!argument) {
      return res.status(404).json({
        error: 'Argument not found',
        message: 'The requested argument could not be found'
      });
    }

    // Check if debate is still active
    const debate = await Debate.findById(argument.debate);
    if (debate.status !== 'active') {
      return res.status(400).json({
        error: 'Debate not active',
        message: 'Cannot vote on arguments in a closed debate'
      });
    }

    // Check if user is voting on their own argument
    if (argument.author && argument.author.toString() === req.user._id.toString()) {
      return res.status(400).json({
        error: 'Cannot vote on own argument',
        message: 'You cannot vote on your own arguments'
      });
    }

    // Check if user has already voted
    const hasVoted = argument.hasUserVoted(req.user._id);
    if (hasVoted) {
      return res.status(409).json({
        error: 'Already voted',
        message: 'You have already voted on this argument'
      });
    }

    // Add vote
    await argument.addVote(req.user._id);

    // Update debate trending score
    await debate.updateTrendingScore();

    // Refresh argument data
    await argument.populate('author', 'username avatar');

    res.json({
      message: 'Vote recorded successfully',
      argument: {
        id: argument._id,
        votes: argument.votes,
        hasVoted: true
      }
    });
  } catch (error) {
    console.error('Vote error:', error);
    res.status(500).json({
      error: 'Failed to record vote',
      message: 'An error occurred while recording your vote'
    });
  }
});

// Remove vote from argument
router.delete('/:id/vote', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const argument = await Argument.findById(id);
    if (!argument) {
      return res.status(404).json({
        error: 'Argument not found',
        message: 'The requested argument could not be found'
      });
    }

    // Check if user has voted
    const hasVoted = argument.hasUserVoted(req.user._id);
    if (!hasVoted) {
      return res.status(400).json({
        error: 'No vote to remove',
        message: 'You have not voted on this argument'
      });
    }

    // Remove vote
    await argument.removeVote(req.user._id);

    // Update debate trending score
    const debate = await Debate.findById(argument.debate);
    await debate.updateTrendingScore();

    res.json({
      message: 'Vote removed successfully',
      argument: {
        id: argument._id,
        votes: argument.votes,
        hasVoted: false
      }
    });
  } catch (error) {
    console.error('Remove vote error:', error);
    res.status(500).json({
      error: 'Failed to remove vote',
      message: 'An error occurred while removing your vote'
    });
  }
});

// Get top arguments
router.get('/top', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const arguments = await Argument.getTopArguments(limit);

    res.json({ arguments });
  } catch (error) {
    console.error('Get top arguments error:', error);
    res.status(500).json({
      error: 'Failed to retrieve top arguments',
      message: 'An error occurred while retrieving top arguments'
    });
  }
});

// Get arguments by user
router.get('/user/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const arguments = await Argument.find({ author: userId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('debate', 'title status')
      .populate('author', 'username avatar');

    const total = await Argument.countDocuments({ author: userId });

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
      error: 'Failed to retrieve user arguments',
      message: 'An error occurred while retrieving user arguments'
    });
  }
});

module.exports = router; 