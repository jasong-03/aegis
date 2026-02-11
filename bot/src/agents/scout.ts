import { Client, TextChannel, EmbedBuilder } from 'discord.js';
import { CHANNELS } from '../channels.js';
import { commitAuditEntry } from '../sui/audit.js';
import { getAddress } from '../sui/client.js';

export async function simulateScoutOpportunity(client: Client) {
  const opsChannel = client.channels.cache.get(CHANNELS.agentOps) as TextChannel | undefined;
  const approvalsChannel = client.channels.cache.get(CHANNELS.approvals) as TextChannel | undefined;
  const chatChannel = client.channels.cache.get(CHANNELS.agentChat) as TextChannel | undefined;

  if (!opsChannel) return;

  // Step 1: Scout finds opportunity
  const findEmbed = new EmbedBuilder()
    .setTitle('DeFi Opportunity Detected')
    .setDescription('**[Scout Agent]** Scanning DeFi protocols on Sui...')
    .addFields(
      { name: 'Protocol', value: 'NAVI USDC Vault', inline: true },
      { name: 'APY', value: '12.3%', inline: true },
      { name: 'Status', value: 'Analyzing...', inline: true },
    )
    .setColor(0x3B82F6)
    .setTimestamp();

  await opsChannel.send({ embeds: [findEmbed] });

  // Brief delay for dramatic effect
  await sleep(2000);

  // Step 2: Scout proposes deposit
  const proposalEmbed = new EmbedBuilder()
    .setTitle('Transaction Proposed')
    .setDescription('**[Scout Agent]** Proposing deposit. Amount exceeds per-TX threshold — human approval required.')
    .addFields(
      { name: 'Action', value: 'Deposit', inline: true },
      { name: 'Amount', value: '20 SUI', inline: true },
      { name: 'Target', value: 'NAVI USDC Vault', inline: true },
      { name: 'Risk Level', value: 'MEDIUM — above per-TX threshold', inline: false },
    )
    .setColor(0xF59E0B)
    .setTimestamp();

  await opsChannel.send({ embeds: [proposalEmbed] });

  // Step 3: Guard Agent chimes in on agent-chat
  if (chatChannel) {
    await sleep(1500);
    const guardEmbed = new EmbedBuilder()
      .setTitle('Guard Agent Verification')
      .setDescription('**[Guard Agent]** Verified: NAVI contract matches known-good deployment. No anomalies detected.')
      .addFields(
        { name: 'Recommendation', value: 'SAFE', inline: true },
        { name: 'Contract', value: '`0x7a3f...e91b`', inline: true },
      )
      .setColor(0x22C55E)
      .setTimestamp();

    await chatChannel.send({ embeds: [guardEmbed] });
  }

  // Step 4: Post approval request
  if (approvalsChannel) {
    await sleep(1000);
    const approvalUrl = process.env.APPROVAL_PAGE_URL || 'http://localhost:3000';
    const approvalEmbed = new EmbedBuilder()
      .setTitle('Approval Required')
      .setDescription(
        `**[Scout Agent]** Human approval needed to proceed.\n\n` +
        `**Action:** Deposit 20 SUI to NAVI USDC Vault\n` +
        `**Amount:** 20 SUI ($24.60)\n` +
        `**Destination:** \`0x7a3f...e91b\` (NAVI)\n` +
        `**Risk:** MEDIUM\n\n` +
        `[Review & Approve](${approvalUrl})`
      )
      .setColor(0xEF4444)
      .setTimestamp();

    await approvalsChannel.send({ embeds: [approvalEmbed] });
  }

  // Audit
  try {
    const audit = await commitAuditEntry(
      'scout_proposal:navi_usdc_deposit:20SUI',
      'protocol=NAVI,action=deposit,amount=20SUI,apy=12.3%',
      getAddress(),
      1, // SWAP action type
      'Scout proposed 20 SUI deposit to NAVI USDC vault',
    );

    const auditChannel = client.channels.cache.get(CHANNELS.auditLog) as TextChannel | undefined;
    if (auditChannel) {
      const auditEmbed = new EmbedBuilder()
        .setTitle(`AuditEntry #${audit.sequence}`)
        .addFields(
          { name: 'Action', value: 'SCOUT_PROPOSAL', inline: true },
          { name: 'Agent', value: 'Scout', inline: true },
          { name: 'Hash', value: `\`${audit.actionHash}...\``, inline: true },
          { name: 'TX', value: `\`${audit.digest}\``, inline: false },
        )
        .setColor(0x8B5CF6)
        .setTimestamp();

      await auditChannel.send({ embeds: [auditEmbed] });
    }
  } catch (e) {
    console.error('audit commit failed:', e);
  }
}

export async function simulateSecurityIncident(client: Client) {
  const alertsChannel = client.channels.cache.get(CHANNELS.alerts) as TextChannel | undefined;
  const chatChannel = client.channels.cache.get(CHANNELS.agentChat) as TextChannel | undefined;
  const vaultChannel = client.channels.cache.get(CHANNELS.vaultControl) as TextChannel | undefined;

  // Step 1: Guard detects anomaly
  if (alertsChannel) {
    const alertEmbed = new EmbedBuilder()
      .setTitle('SECURITY ALERT')
      .setDescription(
        '**[Guard Agent]** Scout Agent attempted to call unwhitelisted protocol `0xdead...beef`.\n' +
        'Command **blocked** by DelegationCap whitelist enforcement.'
      )
      .addFields(
        { name: 'Severity', value: 'HIGH', inline: true },
        { name: 'Agent', value: 'Scout', inline: true },
        { name: 'Target', value: '`0xdead...beef`', inline: true },
      )
      .setColor(0xEF4444)
      .setTimestamp();

    await alertsChannel.send({ embeds: [alertEmbed] });
  }

  await sleep(1500);

  // Step 2: Guard alerts Vault Agent
  if (chatChannel) {
    const chatEmbed = new EmbedBuilder()
      .setDescription(
        '**[Guard Agent]** → **@VaultAgent**: Scout Agent attempted unauthorized protocol interaction. ' +
        'Recommend delegation review. Audit entry committed.'
      )
      .setColor(0xF59E0B)
      .setTimestamp();

    await chatChannel.send({ embeds: [chatEmbed] });
  }

  await sleep(1000);

  // Step 3: Vault Agent responds
  if (vaultChannel) {
    const vaultEmbed = new EmbedBuilder()
      .setDescription(
        '**[Vault Agent]** Scout Agent flagged for unauthorized protocol attempt.\n' +
        'Current delegation still active.\n\n' +
        'Human: use `/revoke` to revoke, or `/status` to review.'
      )
      .setColor(0xF59E0B)
      .setTimestamp();

    await vaultChannel.send({ embeds: [vaultEmbed] });
  }

  // Audit
  try {
    const audit = await commitAuditEntry(
      'security_incident:scout:unauthorized_protocol:0xdeadbeef',
      'agent=scout,target=0xdeadbeef,action=blocked',
      getAddress(),
      255, // special: security incident
      'SECURITY_INCIDENT: Scout attempted call to unwhitelisted protocol',
    );

    const auditChannel = client.channels.cache.get(CHANNELS.auditLog) as TextChannel | undefined;
    if (auditChannel) {
      const auditEmbed = new EmbedBuilder()
        .setTitle(`AuditEntry #${audit.sequence}`)
        .addFields(
          { name: 'Action', value: 'SECURITY_INCIDENT', inline: true },
          { name: 'Severity', value: 'HIGH', inline: true },
          { name: 'Hash', value: `\`${audit.actionHash}...\``, inline: true },
          { name: 'TX', value: `\`${audit.digest}\``, inline: false },
        )
        .setColor(0xEF4444)
        .setTimestamp();

      await auditChannel.send({ embeds: [auditEmbed] });
    }
  } catch (e) {
    console.error('audit commit failed:', e);
  }
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
