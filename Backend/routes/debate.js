const express = require('express');
const Debate = require('../models/Debate');
const Argument = require('../models/Argument');
const User = require('../models/User');
const { authenticateToken, optionalAuth } = require('../middleware/auth');
const { generateAIArguments } = require('../services/aiService');

const router = express.Router();

// Get all debates (public)
router.get('/', optionalAuth, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const category = req.query.category;
    const status = req.query.status || 'active';
    const sortBy = req.query.sortBy || 'latest'; // latest, trending, popular
    const search = req.query.search;

    const query = { status };
    
    if (category && category !== 'all') {
      query.category = category;
    }

    if (search) {
      query.$text = { $search: search };
    }

    let sortOptions = {};
    switch (sortBy) {
      case 'trending':
        sortOptions = { trendingScore: -1 };
        break;
      case 'popular':
        sortOptions = { 'stats.totalVotes': -1 };
        break;
      case 'latest':
      default:
        sortOptions = { createdAt: -1 };
    }

    const skip = (page - 1) * limit;

    const debates = await Debate.find(query)
      .sort(sortOptions)
      .skip(skip)
      .limit(limit)
      .populate('creator', 'username avatar')
      .populate('winningArgument', 'content side votes');

    const total = await Debate.countDocuments(query);

    // Update view count if user is authenticated
    if (req.user) {
      // Increment view count for debates (could be done asynchronously)
      const debateIds = debates.map(d => d._id);
      await Debate.updateMany(
        { _id: { $in: debateIds } },
        { $inc: { 'stats.views': 1 } }
      );
    }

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
    console.error('Get debates error:', error);
    res.status(500).json({
      error: 'Failed to retrieve debates',
      message: 'An error occurred while retrieving debates'
    });
  }
});

// Get trending debates
router.get('/trending', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const debates = await Debate.getTrending(limit);
    
    res.json({ debates });
  } catch (error) {
    console.error('Get trending debates error:', error);
    res.status(500).json({
      error: 'Failed to retrieve trending debates',
      message: 'An error occurred while retrieving trending debates'
    });
  }
});

// Search debates
router.get('/search', async (req, res) => {
  try {
    const { q: query, category, sortBy = 'relevance' } = req.query;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    if (!query) {
      return res.status(400).json({
        error: 'Search query required',
        message: 'Please provide a search term'
      });
    }

    const searchQuery = {
      status: 'active',
      $text: { $search: query }
    };

    if (category && category !== 'all') {
      searchQuery.category = category;
    }

    let sortOptions = {};
    switch (sortBy) {
      case 'relevance':
        sortOptions = { score: { $meta: 'textScore' } };
        break;
      case 'latest':
        sortOptions = { createdAt: -1 };
        break;
      case 'popular':
        sortOptions = { 'stats.totalVotes': -1 };
        break;
    }

    const debates = await Debate.find(searchQuery)
      .sort(sortOptions)
      .skip(skip)
      .limit(limit)
      .populate('creator', 'username avatar');

    const total = await Debate.countDocuments(searchQuery);

    res.json({
      debates,
      query,
      pagination: {
        current: page,
        total: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Search debates error:', error);
    res.status(500).json({
      error: 'Search failed',
      message: 'An error occurred while searching debates'
    });
  }
});

// Get debate by ID
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const { id } = req.params;
    
    const debate = await Debate.findById(id)
      .populate('creator', 'username avatar')
      .populate('winningArgument', 'content side votes author');

    if (!debate) {
      return res.status(404).json({
        error: 'Debate not found',
        message: 'The requested debate could not be found'
      });
    }

    // Increment view count
    debate.stats.views += 1;
    await debate.save();

    // Get arguments for this debate
    const arguments = await Argument.getByDebate(id);

    // Check if user has voted on any arguments
    let userVotes = {};
    if (req.user) {
      const userVoteData = await Argument.find({ 
        debate: id,
        'voters.user': req.user._id 
      }).select('_id');
      userVotes = userVoteData.reduce((acc, arg) => {
        acc[arg._id.toString()] = true;
        return acc;
      }, {});
    }

    res.json({
      debate,
      arguments,
      userVotes
    });
  } catch (error) {
    console.error('Get debate error:', error);
    res.status(500).json({
      error: 'Failed to retrieve debate',
      message: 'An error occurred while retrieving the debate'
    });
  }
});

// Create new debate (requires authentication)
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { title, description, category, tags, autoClose, autoCloseDuration } = req.body;

    // Validation
    if (!title || !description) {
      return res.status(400).json({
        error: 'Missing required fields',
        message: 'Title and description are required'
      });
    }

    if (title.length > 200) {
      return res.status(400).json({
        error: 'Title too long',
        message: 'Title must be 200 characters or less'
      });
    }

    if (description.length > 1000) {
      return res.status(400).json({
        error: 'Description too long',
        message: 'Description must be 1000 characters or less'
      });
    }

    // Create debate
    const debate = new Debate({
      title,
      description,
      category: category || 'other',
      tags: tags || [],
      creator: req.user._id,
      autoClose: autoClose || false,
      autoCloseDuration: autoCloseDuration || 24
    });

    await debate.save();

    // Update user stats
    const user = await User.findById(req.user._id);
    user.stats.debatesCreated += 1;
    await user.save();

    // Generate AI arguments
    try {
      const aiArguments = await generateAIArguments(debate.title, debate.description);
      
      if (aiArguments.pro) {
        await Argument.createAIArgument(debate._id, aiArguments.pro, 'pro');
      }
      
      if (aiArguments.con) {
        await Argument.createAIArgument(debate._id, aiArguments.con, 'con');
      }
    } catch (aiError) {
      console.error('AI argument generation failed:', aiError);
      // Continue without AI arguments
    }

    // Populate creator info
    await debate.populate('creator', 'username avatar');

    res.status(201).json({
      message: 'Debate created successfully',
      debate
    });
  } catch (error) {
    console.error('Create debate error:', error);
    
    if (error.code === 11000) {
      return res.status(409).json({
        error: 'Duplicate debate',
        message: 'A debate with this title already exists'
      });
    }
    
    res.status(500).json({
      error: 'Failed to create debate',
      message: 'An error occurred while creating the debate'
    });
  }
});

// Update debate (creator only)
router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, category, tags } = req.body;

    const debate = await Debate.findById(id);
    if (!debate) {
      return res.status(404).json({
        error: 'Debate not found',
        message: 'The requested debate could not be found'
      });
    }

    // Check ownership
    if (debate.creator.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        error: 'Access denied',
        message: 'You can only edit debates you created'
      });
    }

    // Check if debate is still editable
    if (debate.status !== 'active') {
      return res.status(400).json({
        error: 'Debate not editable',
        message: 'Cannot edit a closed or archived debate'
      });
    }

    // Update fields
    const updateData = {};
    if (title !== undefined) updateData.title = title;
    if (description !== undefined) updateData.description = description;
    if (category !== undefined) updateData.category = category;
    if (tags !== undefined) updateData.tags = tags;

    const updatedDebate = await Debate.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    ).populate('creator', 'username avatar');

    res.json({
      message: 'Debate updated successfully',
      debate: updatedDebate
    });
  } catch (error) {
    console.error('Update debate error:', error);
    res.status(500).json({
      error: 'Failed to update debate',
      message: 'An error occurred while updating the debate'
    });
  }
});

// Close debate (creator only)
router.post('/:id/close', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const debate = await Debate.findById(id);
    if (!debate) {
      return res.status(404).json({
        error: 'Debate not found',
        message: 'The requested debate could not be found'
      });
    }

    // Check ownership
    if (debate.creator.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        error: 'Access denied',
        message: 'You can only close debates you created'
      });
    }

    // Check if debate is already closed
    if (debate.status !== 'active') {
      return res.status(400).json({
        error: 'Debate already closed',
        message: 'This debate is already closed or archived'
      });
    }

    // Close debate and determine winner
    await debate.closeDebate();
    await debate.determineWinner();

    // Refresh debate data
    await debate.populate('creator', 'username avatar');
    await debate.populate('winningArgument', 'content side votes author');

    res.json({
      message: 'Debate closed successfully',
      debate
    });
  } catch (error) {
    console.error('Close debate error:', error);
    res.status(500).json({
      error: 'Failed to close debate',
      message: 'An error occurred while closing the debate'
    });
  }
});

// Get debate statistics
router.get('/:id/stats', async (req, res) => {
  try {
    const { id } = req.params;

    const debate = await Debate.findById(id);
    if (!debate) {
      return res.status(404).json({
        error: 'Debate not found',
        message: 'The requested debate could not be found'
      });
    }

    // Get voting statistics
    const Vote = require('../models/Vote');
    const votingStats = await Vote.getDebateVotingStats(id);

    // Get argument statistics
    const proArguments = await Argument.countDocuments({ debate: id, side: 'pro' });
    const conArguments = await Argument.countDocuments({ debate: id, side: 'con' });
    const aiArguments = await Argument.countDocuments({ debate: id, isAIGenerated: true });
    const userArguments = await Argument.countDocuments({ debate: id, isAIGenerated: false });

    res.json({
      debateStats: debate.stats,
      votingStats,
      argumentStats: {
        pro: proArguments,
        con: conArguments,
        ai: aiArguments,
        user: userArguments,
        total: proArguments + conArguments
      }
    });
  } catch (error) {
    console.error('Get debate stats error:', error);
    res.status(500).json({
      error: 'Failed to retrieve debate statistics',
      message: 'An error occurred while retrieving debate statistics'
    });
  }
});

module.exports = router; 