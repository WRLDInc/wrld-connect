# Client Usage Guide

This guide explains how to integrate your application with the WRLD 1Password Connect server at `https://1pass.wrld.one`.

## Prerequisites

1. **Access Token:** Obtain a Connect access token from the WRLD DevOps team
2. **Vault Access:** Ensure your token has access to the required vaults
3. **Network Access:** Your application must be able to reach `https://1pass.wrld.one`

## Environment Variables

Set these environment variables in your application:

```bash
# Required
export OP_CONNECT_HOST=https://1pass.wrld.one
export OP_CONNECT_TOKEN=your_connect_access_token_here

# Optional (for local development with 1Password CLI)
export OP_SESSION=your_session_token_here
```

**Security Note:** Never hardcode these values. Use your deployment platform's secret management:
- Coolify: Environment variables marked as sensitive
- GitHub Actions: Repository secrets
- Docker: Docker secrets or environment files (not committed)

## REST API Usage

### Basic Authentication

All requests require the Bearer token in the Authorization header:

```bash
curl https://1pass.wrld.one/v1/vaults \
  -H "Authorization: Bearer ${OP_CONNECT_TOKEN}"
```

### Common Operations

#### 1. List All Accessible Vaults

```bash
curl -s https://1pass.wrld.one/v1/vaults \
  -H "Authorization: Bearer ${OP_CONNECT_TOKEN}" \
  | jq '.'
```

**Response:**
```json
[
  {
    "id": "vault-uuid-here",
    "name": "WRLDTech Shared",
    "attributeVersion": 1,
    "contentVersion": 123,
    "items": 42,
    "type": "USER_CREATED",
    "createdAt": "2023-01-01T00:00:00Z",
    "updatedAt": "2025-10-07T00:00:00Z"
  }
]
```

#### 2. Search for Items in a Vault

```bash
# Get vault ID first
VAULT_ID=$(curl -s https://1pass.wrld.one/v1/vaults \
  -H "Authorization: Bearer ${OP_CONNECT_TOKEN}" \
  | jq -r '.[] | select(.name=="WRLDTech Shared") | .id')

# Search for an item
curl -s "https://1pass.wrld.one/v1/vaults/${VAULT_ID}/items?query=OpenAI%20API%20Key" \
  -H "Authorization: Bearer ${OP_CONNECT_TOKEN}" \
  | jq '.'
```

#### 3. Retrieve a Specific Item

```bash
# Get item ID from search results
ITEM_ID=$(curl -s "https://1pass.wrld.one/v1/vaults/${VAULT_ID}/items?query=OpenAI%20API%20Key" \
  -H "Authorization: Bearer ${OP_CONNECT_TOKEN}" \
  | jq -r '.[0].id')

# Get full item details with all fields
curl -s "https://1pass.wrld.one/v1/vaults/${VAULT_ID}/items/${ITEM_ID}" \
  -H "Authorization: Bearer ${OP_CONNECT_TOKEN}" \
  | jq '.'
```

**Response:**
```json
{
  "id": "item-uuid-here",
  "title": "OpenAI API Key",
  "vault": {
    "id": "vault-uuid-here"
  },
  "category": "API_CREDENTIAL",
  "fields": [
    {
      "id": "username",
      "type": "STRING",
      "purpose": "USERNAME",
      "label": "username",
      "value": "openai-user"
    },
    {
      "id": "password",
      "type": "CONCEALED",
      "purpose": "PASSWORD",
      "label": "api_key",
      "value": "sk-..."
    }
  ],
  "createdAt": "2023-01-01T00:00:00Z",
  "updatedAt": "2025-01-01T00:00:00Z"
}
```

#### 4. Extract Specific Field Value

```bash
# Get the API key value
API_KEY=$(curl -s "https://1pass.wrld.one/v1/vaults/${VAULT_ID}/items/${ITEM_ID}" \
  -H "Authorization: Bearer ${OP_CONNECT_TOKEN}" \
  | jq -r '.fields[] | select(.label=="api_key" or .label=="password") | .value')

echo "Retrieved API key: ${API_KEY}"
```

## Recommended Item Structure

For consistency across WRLD projects, use these conventions:

### OpenAI API Key

- **Item Title:** `OpenAI API Key`
- **Category:** API Credential
- **Fields:**
  - `api_key` or `password`: The actual API key (sk-...)
  - `username` (optional): Account identifier
  - `notes` (optional): Usage notes, rate limits, etc.

### Anthropic API Key

- **Item Title:** `Anthropic API Key`
- **Category:** API Credential
- **Fields:**
  - `api_key` or `password`: The actual API key
  - `username` (optional): Account identifier
  - `notes` (optional): Usage notes, model access, etc.

### Other API Keys

Follow similar patterns:
- Clear, descriptive title
- Use `api_key` or `password` field for the secret value
- Include context in notes

## Integration Examples

### Shell Script

```bash
#!/usr/bin/env bash
set -euo pipefail

# Configuration
OP_CONNECT_HOST="${OP_CONNECT_HOST:-https://1pass.wrld.one}"
OP_CONNECT_TOKEN="${OP_CONNECT_TOKEN:?OP_CONNECT_TOKEN must be set}"

# Get vault ID
get_vault_id() {
  local vault_name="$1"
  curl -sf "${OP_CONNECT_HOST}/v1/vaults" \
    -H "Authorization: Bearer ${OP_CONNECT_TOKEN}" \
    | jq -r ".[] | select(.name==\"${vault_name}\") | .id"
}

# Get item by title
get_item_by_title() {
  local vault_id="$1"
  local title="$2"
  
  local item_id=$(curl -sf "${OP_CONNECT_HOST}/v1/vaults/${vault_id}/items?query=$(echo "$title" | jq -sRr @uri)" \
    -H "Authorization: Bearer ${OP_CONNECT_TOKEN}" \
    | jq -r '.[0].id')
  
  curl -sf "${OP_CONNECT_HOST}/v1/vaults/${vault_id}/items/${item_id}" \
    -H "Authorization: Bearer ${OP_CONNECT_TOKEN}"
}

# Extract field value
get_field_value() {
  local item_json="$1"
  local field_label="$2"
  echo "$item_json" | jq -r ".fields[] | select(.label==\"${field_label}\") | .value"
}

# Usage example
VAULT_ID=$(get_vault_id "WRLDTech Shared")
OPENAI_ITEM=$(get_item_by_title "$VAULT_ID" "OpenAI API Key")
OPENAI_KEY=$(get_field_value "$OPENAI_ITEM" "api_key")

echo "Retrieved OpenAI API key: ${OPENAI_KEY:0:10}..."
```

### Node.js (see also `examples/nodejs-client.js`)

```javascript
const fetch = require('node-fetch');

const OP_CONNECT_HOST = process.env.OP_CONNECT_HOST || 'https://1pass.wrld.one';
const OP_CONNECT_TOKEN = process.env.OP_CONNECT_TOKEN;

async function getSecret(vaultName, itemTitle, fieldLabel = 'api_key') {
  // Get vaults
  const vaultsRes = await fetch(`${OP_CONNECT_HOST}/v1/vaults`, {
    headers: { Authorization: `Bearer ${OP_CONNECT_TOKEN}` }
  });
  const vaults = await vaultsRes.json();
  const vault = vaults.find(v => v.name === vaultName);
  
  if (!vault) throw new Error(`Vault not found: ${vaultName}`);
  
  // Search for item
  const searchRes = await fetch(
    `${OP_CONNECT_HOST}/v1/vaults/${vault.id}/items?query=${encodeURIComponent(itemTitle)}`,
    { headers: { Authorization: `Bearer ${OP_CONNECT_TOKEN}` } }
  );
  const items = await searchRes.json();
  
  if (!items.length) throw new Error(`Item not found: ${itemTitle}`);
  
  // Get full item
  const itemRes = await fetch(
    `${OP_CONNECT_HOST}/v1/vaults/${vault.id}/items/${items[0].id}`,
    { headers: { Authorization: `Bearer ${OP_CONNECT_TOKEN}` } }
  );
  const item = await itemRes.json();
  
  // Extract field
  const field = item.fields.find(f => 
    f.label === fieldLabel || f.label === 'password'
  );
  
  if (!field) throw new Error(`Field not found: ${fieldLabel}`);
  
  return field.value;
}

// Usage
(async () => {
  const openaiKey = await getSecret('WRLDTech Shared', 'OpenAI API Key');
  console.log('OpenAI API Key retrieved successfully');
})();
```

### Python

```python
import os
import requests

OP_CONNECT_HOST = os.getenv('OP_CONNECT_HOST', 'https://1pass.wrld.one')
OP_CONNECT_TOKEN = os.getenv('OP_CONNECT_TOKEN')

def get_secret(vault_name, item_title, field_label='api_key'):
    headers = {'Authorization': f'Bearer {OP_CONNECT_TOKEN}'}
    
    # Get vaults
    vaults = requests.get(f'{OP_CONNECT_HOST}/v1/vaults', headers=headers).json()
    vault = next((v for v in vaults if v['name'] == vault_name), None)
    
    if not vault:
        raise ValueError(f'Vault not found: {vault_name}')
    
    # Search for item
    items = requests.get(
        f'{OP_CONNECT_HOST}/v1/vaults/{vault["id"]}/items',
        params={'query': item_title},
        headers=headers
    ).json()
    
    if not items:
        raise ValueError(f'Item not found: {item_title}')
    
    # Get full item
    item = requests.get(
        f'{OP_CONNECT_HOST}/v1/vaults/{vault["id"]}/items/{items[0]["id"]}',
        headers=headers
    ).json()
    
    # Extract field
    field = next(
        (f for f in item['fields'] if f['label'] in [field_label, 'password']),
        None
    )
    
    if not field:
        raise ValueError(f'Field not found: {field_label}')
    
    return field['value']

# Usage
if __name__ == '__main__':
    openai_key = get_secret('WRLDTech Shared', 'OpenAI API Key')
    print('OpenAI API Key retrieved successfully')
```

## Security Best Practices

### Do's ✅

- **Store tokens in secret managers** (Coolify, GitHub Secrets, etc.)
- **Use environment variables** for configuration
- **Validate API responses** before using values
- **Cache sparingly** and securely (if needed)
- **Log operations** without logging secrets
- **Use HTTPS only** (enforced by default)
- **Request minimal vault access** for tokens
- **Rotate tokens regularly** (every 90 days recommended)

### Don'ts ❌

- **Never commit tokens** to version control
- **Never log secret values** (API keys, passwords, etc.)
- **Never expose secrets** in error messages or UI
- **Don't cache secrets long-term** (re-fetch as needed)
- **Don't share tokens** between applications
- **Don't use overly permissive tokens** (principle of least privilege)
- **Never send secrets over unencrypted channels**

## Troubleshooting

### Error: 401 Unauthorized

**Cause:** Invalid or expired token

**Solutions:**
- Verify `OP_CONNECT_TOKEN` is set correctly
- Check token hasn't been revoked in 1Password
- Ensure token has access to the requested vault
- Contact DevOps team to issue a new token

### Error: 404 Not Found

**Cause:** Item doesn't exist or token doesn't have access

**Solutions:**
- Verify item title spelling (case-sensitive)
- Check item exists in the correct vault
- Ensure your token has access to that vault
- Use search endpoint to list available items

### Error: Connection Timeout

**Cause:** Network connectivity issue

**Solutions:**
- Verify Connect server is running: `curl https://1pass.wrld.one/health`
- Check DNS resolution: `nslookup 1pass.wrld.one`
- Verify firewall/network allows outbound HTTPS
- Contact DevOps if service is down

### Error: SSL/TLS Certificate Issues

**Cause:** Certificate validation problem

**Solutions:**
- Ensure your client validates certificates properly
- Check system time is correct (affects certificate validation)
- Verify Connect server certificate is valid
- Don't disable certificate validation (security risk)

### Slow Response Times

**Possible causes:**
- High request volume (rate limiting)
- Large vault with many items
- Network latency

**Solutions:**
- Implement request caching (securely)
- Batch requests when possible
- Use specific item IDs instead of searching
- Contact DevOps if performance is consistently poor

## Testing

### Health Check

```bash
curl -f https://1pass.wrld.one/health
# Should return 200 OK
```

### Token Validation

```bash
curl -f https://1pass.wrld.one/v1/vaults \
  -H "Authorization: Bearer ${OP_CONNECT_TOKEN}"
# Should return vault list (not 401)
```

### End-to-End Test

```bash
# Test retrieving a known item
./examples/nodejs-client.js
# Should print API keys or appropriate error
```

## Support

For assistance:
1. Check this documentation and [README.md](../README.md)
2. Review [SECURITY.md](../SECURITY.md) for security questions
3. Test with examples in [`examples/`](../examples/)
4. Contact WRLD DevOps team

## References

- [1Password Connect API Docs](https://developer.1password.com/docs/connect/)
- [1Password Connect SDKs](https://developer.1password.com/docs/connect/connect-sdks/)
- [REST API Reference](https://support.1password.com/connect-api-reference/)
