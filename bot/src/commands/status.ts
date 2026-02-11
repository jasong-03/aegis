import { SlashCommandBuilder, ChatInputCommandInteraction, EmbedBuilder } from 'discord.js';
import { suiClient, getKeypair, getPackageId } from '../sui/client.js';

export const statusCommand = new SlashCommandBuilder()
  .setName('status')
  .setDescription('Show all active DelegationCaps');

export async function handleStatus(interaction: ChatInputCommandInteraction) {
  await interaction.deferReply();

  try {
    const pkg = getPackageId();
    const owner = getKeypair().getPublicKey().toSuiAddress();

    const objects = await suiClient.getOwnedObjects({
      owner,
      filter: { StructType: `${pkg}::delegation::DelegationCap` },
      options: { showContent: true },
    });

    if (!objects.data.length) {
      await interaction.editReply('No active DelegationCaps found.');
      return;
    }

    const embeds = objects.data.map((obj) => {
      const content = obj.data?.content;
      const fields = content && 'fields' in content ? (content.fields as Record<string, unknown>) : {};

      return new EmbedBuilder()
        .setTitle(`DelegationCap`)
        .setDescription(`ID: \`${obj.data?.objectId}\``)
        .addFields(
          { name: 'Daily Cap', value: String(fields.daily_cap ?? '?'), inline: true },
          { name: 'Per-TX Cap', value: String(fields.per_tx_cap ?? '?'), inline: true },
          { name: 'Spent Today', value: String(fields.spent_today ?? '0'), inline: true },
          { name: 'Valid Until', value: String(fields.valid_until ?? '?'), inline: true },
        )
        .setColor(0x2563EB);
    });

    await interaction.editReply({ embeds });
  } catch (err) {
    console.error('status error:', err);
    await interaction.editReply(`Failed to fetch status: ${err}`);
  }
}
