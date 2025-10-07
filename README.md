# WRLD Connect

1Password Connect Server deployment for WRLD Inc., providing centralized secrets management for all WRLD applications.

## Overview

This repository contains a Coolify-compatible Docker Compose configuration for deploying a 1Password Connect server at `https://1pass.wrld.one`. The Connect server provides secure, programmatic access to secrets stored in 1Password vaults, enabling applications to retrieve API keys and credentials without hardcoding them.

**Server Details:**
- **URL:** `https://1pass.wrld.one`
- **Server UUID:** `6DOWIUIWNZEE7M2O26EI6RRYVM`
- **Accessible Vaults:** DevOps Tools, WRLDTech Shared
- **Deployment:** Coolify at `cool.wrld.one`

## Architecture

The deployment consists of three services:

1. **init-credentials** - One-time initialization container that securely writes the credentials JSON from an environment variable into a persistent volume
2. **connect-sync** - Synchronizes vault data with 1Password servers
3. **connect-api** - REST API endpoint for applications to retrieve secrets

```
┌──────────────────────┐
│  1Password Account   │
│   (Vaults)           │
└──────────┬───────────┘
           │ Sync
┌──────────▼───────────┐
│   connect-sync       │
│  (Port 11221)        │
└──────────┬───────────┘
           │ Internal Bus
┌──────────▼───────────┐      ┌─────────────────┐
│   connect-api        │◄─────┤ Traefik Proxy   │
│  (Port 8080)         │      │ 1pass.wrld.one  │
└──────────────────────┘      └─────────────────┘
           │
           ▼
   ┌───────────────────┐
   │ Client Apps       │
   │ - isometric-canvas│
   │ - other projects  │
   └───────────────────┘
```

All services share a persistent volume (`wrld_connect_op_data`) at `/home/opuser/.op` for credentials and cache storage.

## Deployment

### Prerequisites

1. DNS: Ensure `1pass.wrld.one` points to your Coolify server IP
2. 1Password: Generate Connect server credentials (already done - see `1password-credentials.json` locally)
3. Coolify access at `cool.wrld.one`

### Steps

1. **Push this repository to GitHub** (if not already done)
   ```bash
   git remote add origin git@github.com:WRLDInc/wrld-connect.git
   git push -u origin main
   ```

2. **Create new Docker Compose application in Coolify:**
   - Navigate to Coolify → New Resource → Docker Compose
   - Connect to GitHub repository: `WRLDInc/wrld-connect`
   - Branch: `main`
   - Compose file: `docker-compose.yml`

3. **Configure environment secrets:**
   - In Coolify, add an environment variable named `OP_CREDENTIALS_JSON`
   - Set its value to the complete contents of your `1password-credentials.json` file
   - Mark it as sensitive/secret

4. **Configure domain:**
   - The Traefik labels in the compose file automatically route `1pass.wrld.one` to the connect-api service
   - Coolify should auto-provision Let's Encrypt certificate

5. **Deploy:**
   - Click "Deploy" in Coolify
   - Monitor logs to ensure all three services start successfully
   - Verify health checks pass (init-credentials will complete and exit, others should be healthy)

## Security

⚠️ **CRITICAL SECURITY NOTES:**

- **NEVER commit `1password-credentials.json`** - It's in `.gitignore` and should remain there
- Use the `OP_CREDENTIALS_JSON` environment variable in Coolify for secure credential injection
- The init-credentials service creates files with `0600` permissions (read/write owner only)
- Always use HTTPS - the Traefik configuration enforces TLS
- Generate separate Connect access tokens for each application with minimal vault access
- Rotate credentials regularly (see SECURITY.md)

## API Usage

### Authentication

All API requests require a Connect access token in the Authorization header:

```bash
curl https://1pass.wrld.one/v1/vaults \
  -H "Authorization: Bearer YOUR_CONNECT_TOKEN"
```

### Common Endpoints

- `GET /health` - Health check endpoint
- `GET /v1/vaults` - List all accessible vaults
- `GET /v1/vaults/{vaultId}/items` - List items in a vault
- `GET /v1/vaults/{vaultId}/items?query=ItemTitle` - Search for items
- `GET /v1/vaults/{vaultId}/items/{itemId}` - Get item details with all fields

### Example: Retrieve OpenAI API Key

```bash
# 1. Get vault ID
VAULT_ID=$(curl -s https://1pass.wrld.one/v1/vaults \
  -H "Authorization: Bearer $OP_CONNECT_TOKEN" \
  | jq -r '.[] | select(.name=="WRLDTech Shared") | .id')

# 2. Search for the item
ITEM_ID=$(curl -s "https://1pass.wrld.one/v1/vaults/$VAULT_ID/items?query=OpenAI%20API%20Key" \
  -H "Authorization: Bearer $OP_CONNECT_TOKEN" \
  | jq -r '.[0].id')

# 3. Get the API key
curl -s "https://1pass.wrld.one/v1/vaults/$VAULT_ID/items/$ITEM_ID" \
  -H "Authorization: Bearer $OP_CONNECT_TOKEN" \
  | jq -r '.fields[] | select(.label=="api_key" or .label=="password") | .value'
```

## Client Integration

See [`docs/client-usage.md`](docs/client-usage.md) for detailed integration guides.

See [`examples/nodejs-client.js`](examples/nodejs-client.js) for a working Node.js example.

### Quick Start for Client Apps

1. Create a Connect access token in 1Password for the Connect server
2. Set environment variables in your app:
   ```bash
   export OP_CONNECT_HOST=https://1pass.wrld.one
   export OP_CONNECT_TOKEN=your_token_here
   ```
3. Make API requests or use the 1Password Connect SDK

### Recommended Item Naming

For consistency across WRLD projects, use these item titles in 1Password:

- `OpenAI API Key` - OpenAI/GPT API credentials
- `Anthropic API Key` - Anthropic/Claude API credentials
- Store the actual key in a field labeled `api_key` or `password`

## Projects Using This

- **isometric-canvas** - Icon generator using OpenAI and Claude APIs
- (Add more projects here as they integrate)

## Troubleshooting

### Health Check Failures

If `connect-api` health checks fail:
- Check logs: `docker logs <container_name>`
- Verify credentials JSON is valid
- Try alternative health endpoints: `/v1/health` or `/metrics`

### 401 Unauthorized

- Verify your Connect token is valid and hasn't expired
- Ensure the token has access to the requested vault
- Check if the Connect server is reachable

### Connection Issues

- Verify DNS: `nslookup 1pass.wrld.one`
- Check TLS certificate: `curl -v https://1pass.wrld.one/health`
- Ensure Coolify proxy/Traefik is routing correctly

### Credential Rotation

See [SECURITY.md](SECURITY.md) for detailed rotation procedures.

## Maintenance

### Updating Connect Version

1. Update image tags in `docker-compose.yml` (e.g., `1password/connect-api:v1.7.0`)
2. Commit and push changes
3. Redeploy in Coolify

### Backup

The persistent volume `wrld_connect_op_data` contains:
- Credentials file
- Sync cache

Configure volume backups in Coolify or at the host level.

### Monitoring

- Monitor container health in Coolify dashboard
- Set up alerts for service restarts or unhealthy states
- Review Connect API logs for unauthorized access attempts

## Resources

- [1Password Connect Documentation](https://developer.1password.com/docs/connect/)
- [1Password Connect API Reference](https://support.1password.com/connect-api-reference/)
- [Coolify Documentation](https://coolify.io/docs)

## Support

For issues or questions:
- Check the troubleshooting section above
- Review [SECURITY.md](SECURITY.md) for security concerns
- Contact WRLD DevOps team

## License

© WRLD Inc. All rights reserved.
