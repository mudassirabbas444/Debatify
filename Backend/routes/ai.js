const express = require('express');
const { 
  generateAIArguments, 
  generateMultipleArguments, 
  isConfigured, 
  getAvailableModels, 
  testConnection 
} = require('../services/aiService');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// Test AI service connection
router.get('/test', async (req, res) => {
  try {
    const isWorking = await testConnection();
    const configured = isConfigured();

    res.json({
      configured,
      isWorking,
      message: configured 
        ? (isWorking ? 'AI service is working' : 'AI service is not responding')
        : 'AI service is not configured'
    });
  } catch (error) {
    console.error('AI test error:', error);
    res.status(500).json({
      error: 'AI test failed',
      message: 'An error occurred while testing the AI service'
    });
  }
});

// Get AI service status
router.get('/status', async (req, res) => {
  try {
    const configured = isConfigured();
    const isWorking = configured ? await testConnection() : false;

    res.json({
      configured,
      isWorking,
      model: 'anthropic/claude-3-haiku',
      features: {
        argumentGeneration: configured && isWorking,
        multipleArguments: configured && isWorking
      }
    });
  } catch (error) {
    console.error('AI status error:', error);
    res.status(500).json({
      error: 'Failed to get AI status',
      message: 'An error occurred while checking AI service status'
    });
  }
});

// Get available AI models
router.get('/models', async (req, res) => {
  try {
    const models = await getAvailableModels();
    
    res.json({
      models,
      defaultModel: 'anthropic/claude-3-haiku'
    });
  } catch (error) {
    console.error('Get AI models error:', error);
    res.status(500).json({
      error: 'Failed to get AI models',
      message: 'An error occurred while retrieving available AI models'
    });
  }
});

// Generate test arguments (for testing purposes)
router.post('/generate-test', authenticateToken, async (req, res) => {
  try {
    const { title, description } = req.body;

    if (!title || !description) {
      return res.status(400).json({
        error: 'Missing required fields',
        message: 'Title and description are required'
      });
    }

    const arguments = await generateAIArguments(title, description);

    res.json({
      message: 'Test arguments generated successfully',
      arguments
    });
  } catch (error) {
    console.error('Generate test arguments error:', error);
    res.status(500).json({
      error: 'Failed to generate test arguments',
      message: 'An error occurred while generating test arguments'
    });
  }
});

// Generate multiple arguments for a topic
router.post('/generate-multiple', authenticateToken, async (req, res) => {
  try {
    const { title, description, count = 2 } = req.body;

    if (!title || !description) {
      return res.status(400).json({
        error: 'Missing required fields',
        message: 'Title and description are required'
      });
    }

    if (count < 1 || count > 5) {
      return res.status(400).json({
        error: 'Invalid count',
        message: 'Count must be between 1 and 5'
      });
    }

    const arguments = await generateMultipleArguments(title, description, count);

    res.json({
      message: 'Multiple arguments generated successfully',
      arguments
    });
  } catch (error) {
    console.error('Generate multiple arguments error:', error);
    res.status(500).json({
      error: 'Failed to generate multiple arguments',
      message: 'An error occurred while generating multiple arguments'
    });
  }
});

// Get AI configuration info (without sensitive data)
router.get('/config', async (req, res) => {
  try {
    const configured = isConfigured();
    
    res.json({
      configured,
      baseUrl: process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
      defaultModel: 'anthropic/claude-3-haiku',
      features: {
        argumentGeneration: configured,
        multipleArguments: configured,
        modelSelection: configured
      }
    });
  } catch (error) {
    console.error('Get AI config error:', error);
    res.status(500).json({
      error: 'Failed to get AI configuration',
      message: 'An error occurred while retrieving AI configuration'
    });
  }
});

module.exports = router; 