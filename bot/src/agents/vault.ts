import { Client, TextChannel, EmbedBuilder } from 'discord.js';
import { CHANNELS } from '../channels.js';
import { commitAuditEntry } from '../sui/audit.js';
import { getAddress } from '../sui/client.js';

export async function postVaultMessage(client: Client, channelId: string, message: string) {
  const channel = client.channels.cache.get(channelId) as TextChannel | undefined;
  if (channel) await channel.send(message);
}

export async function postVaultEmbed(client: Client, channelId: string, embed: EmbedBuilder) {
  const channel = client.channels.cache.get(channelId) as TextChannel | undefined;
  if (channel) await channel.send({ embeds: [embed] });
}

export async function notifyDelegationCreated(
  client: Client,
  agentName: string,
  capId: string,
  dailyCap: number,
  perTxCap: number,
  duration: number,
  agentAddress: string,
  digest: string,
) {
  const embed = new EmbedBuilder()
    .setTitle('DelegationCap Created')
    .setDescription(`Agent **${agentName}** has been granted delegation authority.`)
    .addFields(
      { name: 'Cap ID', value: `\`${capId}\``, inline: false },
      { name: 'Daily Budget', value: `${dailyCap} MIST`, inline: true },
      { name: 'Per-TX Cap', value: `${perTxCap} MIST`, inline: true },
      { name: 'Duration', value: `${duration} days`, inline: true },
      { name: 'Agent Address', value: `\`${agentAddress}\``, inline: false },
      { name: 'TX', value: `\`${digest}\``, inline: false },
    )
    .setColor(0x22C55E)
    .setTimestamp();

  await postVaultEmbed(client, CHANNELS.vaultControl, embed);

  // Audit log
  try {
    const audit = await commitAuditEntry(
      `delegation_created:${capId}`,
      `agent=${agentName},budget=${dailyCap},address=${agentAddress}`,
      getAddress(),
      0, // action type: delegation
      `Created DelegationCap for ${agentName}`,
    );
    await postAuditEntry(client, 'DELEGATION_CREATED', agentName, audit);
  } catch (e) {
    console.error('audit commit failed:', e);
  }
}

export async function notifyDelegationRevoked(
  client: Client,
  capId: string,
  digest: string,
) {
  const embed = new EmbedBuilder()
    .setTitle('DelegationCap Revoked')
    .setDescription('Agent delegation has been destroyed. Agent loses all spending authority.')
    .addFields(
      { name: 'Cap ID', value: `\`${capId}\`` },
      { name: 'TX', value: `\`${digest}\`` },
    )
    .setColor(0xEF4444)
    .setTimestamp();

  await postVaultEmbed(client, CHANNELS.vaultControl, embed);

  try {
    const audit = await commitAuditEntry(
      `delegation_revoked:${capId}`,
      `cap=${capId}`,
      getAddress(),
      0,
      `Revoked DelegationCap ${capId}`,
    );
    await postAuditEntry(client, 'DELEGATION_REVOKED', 'Vault', audit);
  } catch (e) {
    console.error('audit commit failed:', e);
  }
}

export async function notifyEmergencyFreeze(client: Client, digest: string) {
  await postVaultMessage(client, CHANNELS.emergency,
    '**[Vault Agent]** ALL agent delegations have been frozen. No further agent actions will be processed.'
  );
  await postVaultMessage(client, CHANNELS.alerts,
    '**[Vault Agent]** EMERGENCY FREEZE activated. All operations halted.'
  );
}

async function postAuditEntry(
  client: Client,
  action: string,
  agentName: string,
  audit: { digest: string; sequence: number; actionHash: string },
) {
  const channel = client.channels.cache.get(CHANNELS.auditLog) as TextChannel | undefined;
  if (!channel) return;

  const embed = new EmbedBuilder()
    .setTitle(`AuditEntry #${audit.sequence}`)
    .addFields(
      { name: 'Action', value: action, inline: true },
      { name: 'Agent', value: agentName, inline: true },
      { name: 'Hash', value: `\`${audit.actionHash}...\``, inline: true },
      { name: 'TX', value: `\`${audit.digest}\``, inline: false },
    )
    .setColor(0x8B5CF6)
    .setTimestamp();

  await channel.send({ embeds: [embed] });
}
