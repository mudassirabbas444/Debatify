const axios = require('axios');

// OpenRouter API configuration
const OPENROUTER_BASE_URL = process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1';
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;

// Default model to use
const DEFAULT_MODEL = 'anthropic/claude-3-haiku';

/**
 * Generate AI arguments for a debate topic
 * @param {string} title - The debate title
 * @param {string} description - The debate description
 * @returns {Promise<{pro: string, con: string}>} - Generated pro and con arguments
 */
async function generateAIArguments(title, description) {
  try {
    if (!OPENROUTER_API_KEY) {
      console.warn('OpenRouter API key not configured. Skipping AI argument generation.');
      return { pro: null, con: null };
    }

    const prompt = generatePrompt(title, description);
    
    // Generate both pro and con arguments in parallel
    const [proArgument, conArgument] = await Promise.all([
      generateArgument(prompt, 'pro'),
      generateArgument(prompt, 'con')
    ]);

    return {
      pro: proArgument,
      con: conArgument
    };
  } catch (error) {
    console.error('AI argument generation failed:', error);
    throw new Error('Failed to generate AI arguments');
  }
}

/**
 * Generate a prompt for argument generation
 * @param {string} title - The debate title
 * @param {string} description - The debate description
 * @returns {string} - The formatted prompt
 */
function generatePrompt(title, description) {
  return `You are an expert debater. Given the following debate topic, provide a compelling argument.

Debate Title: ${title}
Description: ${description}

Please provide a well-structured argument that is:
- Clear and concise (150-300 words)
- Factual and logical
- Engaging and persuasive
- Respectful and professional
- Based on sound reasoning

Format your response as a single paragraph without any headers or labels.`;
}

/**
 * Generate a single argument using the AI model
 * @param {string} prompt - The base prompt
 * @param {string} side - 'pro' or 'con'
 * @returns {Promise<string>} - The generated argument
 */
async function generateArgument(prompt, side) {
  try {
    const sidePrompt = side === 'pro' 
      ? `${prompt}\n\nNow provide a compelling argument IN FAVOR of this position:`
      : `${prompt}\n\nNow provide a compelling argument AGAINST this position:`;

    const response = await axios.post(
      `${OPENROUTER_BASE_URL}/chat/completions`,
      {
        model: DEFAULT_MODEL,
        messages: [
          {
            role: 'system',
            content: 'You are an expert debater who provides clear, logical, and persuasive arguments.'
          },
          {
            role: 'user',
            content: sidePrompt
          }
        ],
        max_tokens: 500,
        temperature: 0.7,
        top_p: 0.9
      },
      {
        headers: {
          'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://debatify-app.com',
          'X-Title': 'Debatify AI Arguments'
        },
        timeout: 30000 // 30 second timeout
      }
    );

    const argument = response.data.choices[0]?.message?.content?.trim();
    
    if (!argument) {
      throw new Error('No argument generated');
    }

    return argument;
  } catch (error) {
    console.error(`Failed to generate ${side} argument:`, error);
    
    // Return a fallback argument if AI generation fails
    return generateFallbackArgument(side);
  }
}

/**
 * Generate a fallback argument when AI generation fails
 * @param {string} side - 'pro' or 'con'
 * @returns {string} - A fallback argument
 */
function generateFallbackArgument(side) {
  const fallbackArguments = {
    pro: "This position has merit and deserves consideration. While there are valid concerns on both sides, the benefits and positive outcomes associated with this stance make it a compelling choice worth supporting.",
    con: "This position raises important concerns that should not be overlooked. There are significant drawbacks and potential negative consequences that make this stance problematic and worthy of opposition."
  };

  return fallbackArguments[side] || fallbackArguments.pro;
}

/**
 * Generate multiple arguments for a debate topic
 * @param {string} title - The debate title
 * @param {string} description - The debate description
 * @param {number} count - Number of arguments to generate per side
 * @returns {Promise<{pro: string[], con: string[]}>} - Multiple arguments for each side
 */
async function generateMultipleArguments(title, description, count = 2) {
  try {
    const proArguments = [];
    const conArguments = [];

    // Generate multiple arguments for each side
    for (let i = 0; i < count; i++) {
      const proArg = await generateArgument(generatePrompt(title, description), 'pro');
      const conArg = await generateArgument(generatePrompt(title, description), 'con');
      
      proArguments.push(proArg);
      conArguments.push(conArg);
    }

    return {
      pro: proArguments,
      con: conArguments
    };
  } catch (error) {
    console.error('Multiple argument generation failed:', error);
    throw new Error('Failed to generate multiple arguments');
  }
}

/**
 * Validate AI service configuration
 * @returns {boolean} - Whether the service is properly configured
 */
function isConfigured() {
  return !!OPENROUTER_API_KEY;
}

/**
 * Get available AI models (for future use)
 * @returns {Promise<Array>} - List of available models
 */
async function getAvailableModels() {
  try {
    if (!OPENROUTER_API_KEY) {
      return [];
    }

    const response = await axios.get(`${OPENROUTER_BASE_URL}/models`, {
      headers: {
        'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json'
      }
    });

    return response.data.data || [];
  } catch (error) {
    console.error('Failed to fetch available models:', error);
    return [];
  }
}

/**
 * Test AI service connectivity
 * @returns {Promise<boolean>} - Whether the service is working
 */
async function testConnection() {
  try {
    if (!OPENROUTER_API_KEY) {
      return false;
    }

    const response = await axios.post(
      `${OPENROUTER_BASE_URL}/chat/completions`,
      {
        model: DEFAULT_MODEL,
        messages: [
          {
            role: 'user',
            content: 'Hello, this is a test message.'
          }
        ],
        max_tokens: 10
      },
      {
        headers: {
          'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json'
        },
        timeout: 10000
      }
    );

    return !!response.data.choices[0]?.message?.content;
  } catch (error) {
    console.error('AI service connection test failed:', error);
    return false;
  }
}

module.exports = {
  generateAIArguments,
  generateMultipleArguments,
  isConfigured,
  getAvailableModels,
  testConnection
}; 