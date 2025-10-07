# Security Guidelines

This document outlines security best practices for deploying and managing the WRLD 1Password Connect server.

## Credential Handling

### Server Credentials (`1password-credentials.json`)

⚠️ **CRITICAL:** This file contains sensitive server-level credentials for the Connect server.

**Protection Measures:**

1. **Never commit to version control**
   - Always listed in `.gitignore`
   - Verify before any commit: `git status`
   - If accidentally committed, rotate immediately and force-push removal

2. **Secure storage**
   - Local copy: Stored at `~/repos/wrld-connect/1password-credentials.json`
   - Permissions: `chmod 600` (read/write for owner only)
   - Backup: Store securely in 1Password vault (not in Git)

3. **Deployment injection**
   - Use `OP_CREDENTIALS_JSON` environment variable in Coolify
   - Mark as sensitive/secret in Coolify UI
   - The `init-credentials` service writes this to volume with `0600` permissions
   - No bind mounts from host filesystem

### Connect Access Tokens

Access tokens are generated in 1Password and used by client applications to authenticate with the Connect server.

**Best Practices:**

1. **Principle of Least Privilege**
   - Create separate tokens for each application
   - Restrict each token to only the vaults it needs
   - Use descriptive token names (e.g., "isometric-canvas-prod")

2. **Token Storage**
   - Store in each app's secret manager (Coolify secrets, GitHub Secrets, etc.)
   - Never hardcode in source code
   - Never commit to version control
   - Use environment variables: `OP_CONNECT_TOKEN`

3. **Token Security**
   - Treat like passwords - never log or display
   - Rotate regularly (recommended: every 90 days)
   - Revoke immediately if compromised
   - Monitor for unauthorized usage

## Access Control

### Coolify Access

- Limit who can access Coolify at `cool.wrld.one`
- Enable 2FA for all Coolify admin accounts
- Audit Coolify access logs regularly
- Restrict deployment permissions

### Domain and Network

- Always use HTTPS (enforced via Traefik configuration)
- DNS: `1pass.wrld.one` should have restricted access if possible (firewall rules)
- Consider IP allowlisting for highly sensitive environments
- Enable rate limiting on Traefik if available

### Vault Access

- Restrict Connect server to only necessary vaults: "DevOps Tools" and "WRLDTech Shared"
- Regularly audit vault contents and access patterns
- Remove unused items from accessible vaults
- Use item-level permissions when available

## Rotation Procedures

### Rotating Server Credentials

When to rotate:
- Credentials have been compromised or suspected compromise
- As part of regular security maintenance (recommended: annually)
- When team members with access leave
- After a security incident

**Steps:**

1. **Generate new credentials in 1Password:**
   ```bash
   # In 1Password, navigate to Connect servers
   # Select server UUID: 6DOWIUIWNZEE7M2O26EI6RRYVM
   # Generate new credentials JSON
   # Download the new file
   ```

2. **Update Coolify secret:**
   - Navigate to the wrld-connect application in Coolify
   - Edit environment variables
   - Update `OP_CREDENTIALS_JSON` with new credentials content
   - Save changes

3. **Redeploy:**
   ```bash
   # In Coolify, trigger a redeploy
   # The init-credentials service will write new credentials to volume
   # Monitor logs to ensure services restart successfully
   ```

4. **Verify functionality:**
   ```bash
   curl -sSf https://1pass.wrld.one/health
   # Should return success
   
   curl -sSf https://1pass.wrld.one/v1/vaults \
     -H "Authorization: Bearer YOUR_TOKEN"
   # Should return vault list
   ```

5. **Revoke old credentials:**
   - In 1Password, revoke the old server credentials
   - Securely delete any local copies of old credentials
   - Update documentation with rotation date

### Rotating Connect Access Tokens

When to rotate:
- Token has been exposed (logs, error messages, commits, etc.)
- Regular rotation schedule (recommended: every 90 days)
- Application is decommissioned
- Security policy requirements

**Steps:**

1. **Create new token in 1Password:**
   - Navigate to the Connect server in 1Password
   - Issue new access token with same vault permissions
   - Copy the new token securely

2. **Update client application:**
   - Update `OP_CONNECT_TOKEN` in the application's secret store
   - Redeploy or restart the application
   - Verify the app can still access secrets

3. **Revoke old token:**
   - In 1Password, revoke the previous token
   - Monitor logs to ensure no applications are using the old token

4. **Audit:**
   - Review Connect API logs for any 401 errors (might indicate missed tokens)
   - Document the rotation in your change log

## Incident Response

If credentials are compromised:

1. **Immediate Actions:**
   - Revoke all affected tokens/credentials immediately
   - Rotate server credentials if `1password-credentials.json` was exposed
   - Change any secrets that were accessible via the compromised credentials
   - Block any suspicious IP addresses

2. **Investigation:**
   - Review Connect API access logs
   - Check Git history for accidentally committed credentials
   - Audit which secrets were accessible with compromised credentials
   - Determine scope and timeline of compromise

3. **Remediation:**
   - Rotate all potentially compromised secrets
   - Update all client applications with new tokens
   - If server credentials were exposed, follow full server rotation procedure
   - Document the incident and lessons learned

4. **Post-Incident:**
   - Update security procedures to prevent recurrence
   - Consider additional monitoring or alerting
   - Train team on proper credential handling
   - Review and tighten access controls

## Monitoring and Auditing

### Regular Audits

- **Monthly:** Review Coolify access logs
- **Quarterly:** Audit Connect token usage
- **Quarterly:** Review and rotate tokens for active applications
- **Annually:** Rotate server credentials as preventive measure

### Logging

- Monitor Connect API logs for:
  - Failed authentication attempts
  - Unusual access patterns
  - High-frequency requests (potential abuse)
  - Requests from unexpected IPs

### Alerts

Configure alerts for:
- Connect service health check failures
- Unexpected service restarts
- High error rates in API responses
- Multiple failed authentication attempts

## Backup and Disaster Recovery

### Backup Strategy

1. **Credentials:**
   - Server credentials JSON stored in 1Password vault
   - Access tokens documented in secure location
   - Keep record of which applications use which tokens

2. **Volume Data:**
   - Persistent volume: `wrld_connect_op_data`
   - Configure automated backups in Coolify or at host level
   - Test restore procedures periodically

### Recovery Procedures

If Connect server is lost:

1. Retrieve `1password-credentials.json` from 1Password vault
2. Redeploy using this repository and saved credentials
3. Verify all services start and pass health checks
4. Test with a known-good access token
5. Notify application teams of any downtime
6. Document the incident and recovery time

## Compliance Considerations

- Maintain audit logs for at least 90 days
- Document all credential rotations
- Ensure only authorized personnel have access
- Follow organizational security policies
- Review and update this document annually

## Contact

For security concerns or incidents:
- Contact WRLD DevOps team immediately
- If urgent, escalate to security team
- Document all security-related activities

---

**Last Updated:** 2025-10-07  
**Next Review:** 2026-10-07
