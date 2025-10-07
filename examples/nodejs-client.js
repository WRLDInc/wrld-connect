#!/usr/bin/env node

/**
 * WRLD 1Password Connect Client Example
 * 
 * This script demonstrates how to retrieve API keys from the WRLD Connect server
 * at https://1pass.wrld.one
 * 
 * Usage:
 *   export OP_CONNECT_HOST=https://1pass.wrld.one
 *   export OP_CONNECT_TOKEN=your_token_here
 *   node examples/nodejs-client.js
 * 
 * Or with npm/npx (if you have node-fetch installed):
 *   npm install node-fetch
 *   node examples/nodejs-client.js
 */

// Dynamic import for node-fetch (works with both ES modules and CommonJS)
const fetch = (...args) => 
  import('node-fetch').then(({default: fetch}) => fetch(...args));

// Configuration from environment variables
const HOST = process.env.OP_CONNECT_HOST || 'https://1pass.wrld.one';
const TOKEN = process.env.OP_CONNECT_TOKEN;

/**
 * Make an authenticated request to the Connect API
 * @param {string} path - API endpoint path (e.g., '/v1/vaults')
 * @returns {Promise<any>} - Parsed JSON response
 */
async function request(path) {
  const res = await fetch(`${HOST}${path}`, {
    headers: { 
      'Authorization': `Bearer ${TOKEN}`,
      'Accept': 'application/json'
    }
  });
  
  if (!res.ok) {
    const errorText = await res.text().catch(() => 'Unknown error');
    throw new Error(
      `1Password Connect API error ${res.status} ${res.statusText}: ${errorText}`
    );
  }
  
  return res.json();
}

/**
 * Get vault ID by name
 * @param {string} name - Vault name (e.g., 'WRLDTech Shared')
 * @returns {Promise<string>} - Vault UUID
 */
async function getVaultIdByName(name) {
  const vaults = await request('/v1/vaults');
  const vault = vaults.find(v => v.name === name);
  
  if (!vault) {
    throw new Error(`Vault not found: ${name}. Available vaults: ${
      vaults.map(v => v.name).join(', ')
    }`);
  }
  
  return vault.id;
}

/**
 * Search for an item by title in a specific vault
 * @param {string} vaultId - Vault UUID
 * @param {string} title - Item title to search for
 * @returns {Promise<object>} - Full item object with all fields
 */
async function getItemByTitle(vaultId, title) {
  // Search for items matching the title
  const items = await request(
    `/v1/vaults/${vaultId}/items?query=${encodeURIComponent(title)}`
  );
  
  // Find exact match or use first result
  const match = items.find(i => i.title === title) || items[0];
  
  if (!match) {
    throw new Error(`Item not found in vault: ${title}`);
  }
  
  // Get full item details (search results don't include field values)
  return request(`/v1/vaults/${vaultId}/items/${match.id}`);
}

/**
 * Extract a field value from an item by field label
 * @param {object} item - Item object from the API
 * @param {string} labelOrId - Field label or ID to extract
 * @returns {string|undefined} - Field value or undefined if not found
 */
function getField(item, labelOrId) {
  const field = (item.fields || []).find(f => 
    f.label === labelOrId || f.id === labelOrId
  );
  return field ? field.value : undefined;
}

/**
 * Main execution
 */
(async () => {
  try {
    // Validate environment
    if (!TOKEN) {
      console.error('Error: OP_CONNECT_TOKEN environment variable is not set');
      console.error('');
      console.error('Usage:');
      console.error('  export OP_CONNECT_HOST=https://1pass.wrld.one');
      console.error('  export OP_CONNECT_TOKEN=your_token_here');
      console.error('  node examples/nodejs-client.js');
      process.exit(1);
    }
    
    console.log(`Connecting to: ${HOST}`);
    console.log('');
    
    // Get vault ID
    console.log('Looking up vault: WRLDTech Shared...');
    const vaultId = await getVaultIdByName('WRLDTech Shared');
    console.log(`✓ Found vault: ${vaultId}`);
    console.log('');
    
    // Retrieve OpenAI API Key
    console.log('Retrieving: OpenAI API Key...');
    const openaiItem = await getItemByTitle(vaultId, 'OpenAI API Key');
    const openaiKey = getField(openaiItem, 'api_key') || getField(openaiItem, 'password');
    
    if (openaiKey) {
      console.log(`✓ OpenAI API Key: ${openaiKey.substring(0, 10)}...${openaiKey.slice(-4)}`);
      // In your actual application, use the key directly without logging it:
      // process.env.OPENAI_API_KEY = openaiKey;
    } else {
      console.log('⚠ OpenAI API Key not found in item fields');
    }
    console.log('');
    
    // Retrieve Anthropic API Key
    console.log('Retrieving: Anthropic API Key...');
    const anthropicItem = await getItemByTitle(vaultId, 'Anthropic API Key');
    const anthropicKey = getField(anthropicItem, 'api_key') || getField(anthropicItem, 'password');
    
    if (anthropicKey) {
      console.log(`✓ Anthropic API Key: ${anthropicKey.substring(0, 10)}...${anthropicKey.slice(-4)}`);
      // In your actual application, use the key directly without logging it:
      // process.env.ANTHROPIC_API_KEY = anthropicKey;
    } else {
      console.log('⚠ Anthropic API Key not found in item fields');
    }
    console.log('');
    
    console.log('✓ All API keys retrieved successfully!');
    console.log('');
    console.log('Note: In production, do not log secret values. This example');
    console.log('      shows only partial values for demonstration purposes.');
    
  } catch (error) {
    console.error('Error:', error.message);
    
    if (error.message.includes('401')) {
      console.error('');
      console.error('Authentication failed. Please check:');
      console.error('1. Your OP_CONNECT_TOKEN is correct');
      console.error('2. The token has not been revoked');
      console.error('3. The token has access to the required vault');
    } else if (error.message.includes('404')) {
      console.error('');
      console.error('Item not found. Please check:');
      console.error('1. The item exists in the vault');
      console.error('2. The item title matches exactly (case-sensitive)');
      console.error('3. Your token has access to the vault');
    } else if (error.message.includes('ENOTFOUND') || error.message.includes('ECONNREFUSED')) {
      console.error('');
      console.error('Connection failed. Please check:');
      console.error('1. The Connect server is running');
      console.error('2. DNS resolution for 1pass.wrld.one');
      console.error('3. Network/firewall allows HTTPS connections');
    }
    
    process.exit(1);
  }
})();
