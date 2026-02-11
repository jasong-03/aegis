import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { Transaction } from '@mysten/sui/transactions';
import { signAndExecute, getPackageId } from '../sui/client.js';
import { notifyDelegationRevoked } from '../agents/vault.js';

export const revokeCommand = new SlashCommandBuilder()
  .setName('revoke')
  .setDescription('Revoke an agent DelegationCap')
  .addStringOption(opt =>
    opt.setName('cap_id').setDescription('DelegationCap object ID').setRequired(true));

export async function handleRevoke(interaction: ChatInputCommandInteraction) {
  await interaction.deferReply();

  const capId = interaction.options.getString('cap_id', true);

  try {
    const pkg = getPackageId();
    const tx = new Transaction();

    tx.moveCall({
      target: `${pkg}::delegation::revoke_delegation`,
      arguments: [tx.object(capId)],
    });

    const result = await signAndExecute(tx);

    await interaction.editReply(
      `**DelegationCap revoked** — Status: ${result.effects?.status?.status ?? 'unknown'}`
    );

    // Post to #vault-control + audit
    await notifyDelegationRevoked(interaction.client, capId, result.digest);
  } catch (err) {
    console.error('revoke error:', err);
    await interaction.editReply(`Failed to revoke: ${err}`);
  }
}
