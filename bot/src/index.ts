import { Client, GatewayIntentBits, Events, Collection, ChatInputCommandInteraction, TextChannel, EmbedBuilder } from 'discord.js';
import dotenv from 'dotenv';
dotenv.config();

import { delegateCommand, handleDelegate } from './commands/delegate.js';
import { revokeCommand, handleRevoke } from './commands/revoke.js';
import { statusCommand, handleStatus } from './commands/status.js';
import { simulateCommand, handleSimulate } from './commands/simulate.js';
import { createAuditLog, getAuditLogId, setAuditLogId } from './sui/audit.js';
import { suiClient, getAddress, getPackageId } from './sui/client.js';
import { CHANNELS } from './channels.js';

const client = new Client({
  intents: [GatewayIntentBits.Guilds],
});

const commands = new Collection<string, { execute: (i: ChatInputCommandInteraction) => Promise<void> }>();
commands.set('delegate', { execute: handleDelegate });
commands.set('revoke', { execute: handleRevoke });
commands.set('status', { execute: handleStatus });
commands.set('simulate', { execute: handleSimulate });

client.once(Events.ClientReady, async (c) => {
  console.log(`AEGIS online as ${c.user.tag}`);

  // Initialize AuditLog — check if one already exists, else create
  try {
    const pkg = getPackageId();
    const owner = getAddress();
    const existing = await suiClient.getOwnedObjects({
      owner,
      filter: { StructType: `${pkg}::audit::AuditLog` },
      options: { showContent: true },
    });

    if (existing.data.length > 0 && existing.data[0].data) {
      setAuditLogId(existing.data[0].data.objectId);
      console.log(`AuditLog found: ${existing.data[0].data.objectId}`);
    } else {
      const logId = await createAuditLog();
      console.log(`AuditLog created: ${logId}`);
    }
  } catch (e) {
    console.error('AuditLog init failed:', e);
  }

  // Post startup message to #agent-ops
  try {
    const opsChannel = c.channels.cache.get(CHANNELS.agentOps) as TextChannel | undefined;
    if (opsChannel) {
      const embed = new EmbedBuilder()
        .setTitle('AEGIS System Online')
        .setDescription(
          'All agents initialized and monitoring.\n\n' +
          '**Vault Agent** — Delegation management active\n' +
          '**Scout Agent** — DeFi monitoring active\n' +
          '**Guard Agent** — Security monitoring active\n' +
          '**Auditor Agent** — Hash-chain logging active'
        )
        .setColor(0x22C55E)
        .setTimestamp();
      await opsChannel.send({ embeds: [embed] });
    }
  } catch (e) {
    console.error('startup message failed:', e);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const command = commands.get(interaction.commandName);
  if (!command) return;

  try {
    await command.execute(interaction);
  } catch (err) {
    console.error(`Command error [${interaction.commandName}]:`, err);
    const reply = { content: 'Command failed. Check logs.', ephemeral: true };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(reply);
    } else {
      await interaction.reply(reply);
    }
  }
});

client.login(process.env.DISCORD_TOKEN);
