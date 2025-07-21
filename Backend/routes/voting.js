const express = require('express');
const Vote = require('../models/Vote');
const Argument = require('../models/Argument');
const Debate = require('../models/Debate');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

router.post('/argument/:argumentId', authenticateToken, async (req, res) => {
  try {
    const { argumentId } = req.params;
    const { voteType = 'upvote' } = req.body;

    if (!['upvote', 'downvote'].includes(voteType)) {
      return res.status(400).json({
        error: 'Invalid vote type',
        message: 'Vote type must be either "upvote" or "downvote"'
      });
    }

    const argument = await Argument.findById(argumentId);
    if (!argument) {
      return res.status(404).json({
        error: 'Argument not found',
        message: 'The requested argument could not be found'
      });
    }

    const debate = await Debate.findById(argument.debate);
    if (debate.status !== 'active') {
      return res.status(400).json({
        error: 'Debate not active',
        message: 'Cannot vote on arguments in a closed debate'
      });
    }

    if (argument.author && argument.author.toString() === req.user._id.toString()) {
      return res.status(400).json({
        error: 'Cannot vote on own argument',
        message: 'You cannot vote on your own arguments'
      });
    }

    const existingVote = await Vote.hasUserVoted(req.user._id, argumentId);
    if (existingVote) {
      return res.status(409).json({
        error: 'Already voted',
        message: 'You have already voted on this argument'
      });
    }

    const vote = new Vote({
      user: req.user._id,
      argument: argumentId,
      debate: argument.debate,
      side: argument.side,
      voteType,
      metadata: {
        userAgent: req.headers['user-agent'],
        ipAddress: req.ip || req.connection.remoteAddress
      }
    });

    await vote.save();

    if (voteType === 'upvote') {
      argument.votes += 1;
    } else {
      argument.votes -= 1;
    }
    await argument.save();

    debate.stats.totalVotes += 1;
    await debate.save();

    await debate.updateTrendingScore();

    res.json({
      message: 'Vote recorded successfully',
      vote: {
        id: vote._id,
        voteType: vote.voteType,
        argumentId: vote.argument,
        debateId: vote.debate
      },
      argument: {
        id: argument._id,
        votes: argument.votes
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

router.delete('/argument/:argumentId', authenticateToken, async (req, res) => {
  try {
    const { argumentId } = req.params;

    const argument = await Argument.findById(argumentId);
    if (!argument) {
      return res.status(404).json({
        error: 'Argument not found',
        message: 'The requested argument could not be found'
      });
    }

    const removedVote = await Vote.removeVote(req.user._id, argumentId);
    if (!removedVote) {
      return res.status(404).json({
        error: 'Vote not found',
        message: 'You have not voted on this argument'
      });
    }

    const debate = await Debate.findById(argument.debate);
    debate.stats.totalVotes = Math.max(0, debate.stats.totalVotes - 1);
    await debate.save();

    await debate.updateTrendingScore();

    res.json({
      message: 'Vote removed successfully',
      argument: {
        id: argument._id,
        votes: argument.votes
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

router.get('/history', authenticateToken, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const voteType = req.query.voteType;

    let query = { user: req.user._id };
    if (voteType && ['upvote', 'downvote'].includes(voteType)) {
      query.voteType = voteType;
    }

    const skip = (page - 1) * limit;

    const votes = await Vote.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('argument', 'content side votes')
      .populate('debate', 'title status');

    const total = await Vote.countDocuments(query);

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

router.get('/debate/:debateId/stats', async (req, res) => {
  try {
    const { debateId } = req.params;

    const debate = await Debate.findById(debateId);
    if (!debate) {
      return res.status(404).json({
        error: 'Debate not found',
        message: 'The requested debate could not be found'
      });
    }

    const votingStats = await Vote.getDebateVotingStats(debateId);

    let userVotes = {};
    if (req.user) {
      const userVoteData = await Vote.getUserDebateVotes(req.user._id, debateId);
      userVotes = userVoteData.reduce((acc, vote) => {
        acc[vote.argument.toString()] = vote.voteType;
        return acc;
      }, {});
    }

    res.json({
      votingStats,
      userVotes,
      debateStats: debate.stats
    });
  } catch (error) {
    console.error('Get debate voting stats error:', error);
    res.status(500).json({
      error: 'Failed to retrieve voting statistics',
      message: 'An error occurred while retrieving voting statistics'
    });
  }
});

router.get('/debate/:debateId/user-votes', authenticateToken, async (req, res) => {
  try {
    const { debateId } = req.params;

    const debate = await Debate.findById(debateId);
    if (!debate) {
      return res.status(404).json({
        error: 'Debate not found',
        message: 'The requested debate could not be found'
      });
    }

    const userVotes = await Vote.getUserDebateVotes(req.user._id, debateId);

    res.json({
      votes: userVotes
    });
  } catch (error) {
    console.error('Get user debate votes error:', error);
    res.status(500).json({
      error: 'Failed to retrieve user votes',
      message: 'An error occurred while retrieving your votes for this debate'
    });
  }
});
  
router.get('/analytics', authenticateToken, async (req, res) => {
  try {
    const { period = '7d' } = req.query;

    let dateFilter = {};
    if (period !== 'all') {
      const days = parseInt(period.replace('d', ''));
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);
      dateFilter = { createdAt: { $gte: startDate } };
    }

    const totalVotes = await Vote.countDocuments(dateFilter);

    const upvotes = await Vote.countDocuments({ ...dateFilter, voteType: 'upvote' });
    const downvotes = await Vote.countDocuments({ ...dateFilter, voteType: 'downvote' });

    const proVotes = await Vote.countDocuments({ ...dateFilter, side: 'pro' });
    const conVotes = await Vote.countDocuments({ ...dateFilter, side: 'con' });

    const topVoters = await Vote.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: '$user',
          voteCount: { $sum: 1 }
        }
      },
      { $sort: { voteCount: -1 } },
      { $limit: 10 }
    ]);

    const User = require('../models/User');
    const topVotersWithInfo = await User.populate(topVoters, {
      path: '_id',
      select: 'username avatar'
    });

    res.json({
      period,
      totalVotes,
      voteBreakdown: {
        upvotes,
        downvotes,
        proVotes,
        conVotes
      },
      topVoters: topVotersWithInfo
    });
  } catch (error) {
    console.error('Get voting analytics error:', error);
    res.status(500).json({
      error: 'Failed to retrieve voting analytics',
      message: 'An error occurred while retrieving voting analytics'
    });
  }
});

router.get('/argument/:argumentId/check', authenticateToken, async (req, res) => {
  try {
    const { argumentId } = req.params;

    const vote = await Vote.hasUserVoted(req.user._id, argumentId);

    res.json({
      hasVoted: !!vote,
      voteType: vote ? vote.voteType : null
    });
  } catch (error) {
    console.error('Check vote error:', error);
    res.status(500).json({
      error: 'Failed to check vote status',
      message: 'An error occurred while checking your vote status'
    });
  }
});

module.exports = router; 