const fs = require('fs');
const path = require('path');
const http = require('http');
const {
  Client, Events, GatewayIntentBits, ActivityType, PermissionFlagsBits, MessageFlags,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder,
} = require('discord.js');

try { process.loadEnvFile(path.join(__dirname, '.env')); } catch {}

const TOKEN = process.env.TOKEN;
const PORT = Number(process.env.PORT || 8000);
const CONFIG_FILE = path.join(__dirname, 'config.json');
const HIJAU = 0x2ecc71;
const MERAH = 0xe74c3c;

const loadConfig = () =>
  fs.existsSync(CONFIG_FILE) ? JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) : {};
const saveConfig = (data) => fs.writeFileSync(CONFIG_FILE, JSON.stringify(data, null, 2));
const embed = (teks, warna) => new EmbedBuilder().setDescription(teks).setColor(warna);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.once(Events.ClientReady, (c) => {
  console.log(`Logged in as ${c.user.tag} (ID: ${c.user.id})`);
  console.log(`Connected to ${c.guilds.cache.size} server(s)`);
  c.user.setActivity('verifikasi anggota', { type: ActivityType.Watching });
});

// Tombol verifikasi
client.on(Events.InteractionCreate, async (i) => {
  if (!i.isButton() || i.customId !== 'verify_button' || !i.inGuild()) return;
  try {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const { guild, member } = i;
    // Kirim lewat DM, kalau DM tertutup balas di channel (hanya dia yang lihat)
    const dm = async (e) => {
      try {
        await member.send({ embeds: [e] });
        await i.deleteReply();
      } catch {
        await i.editReply({ embeds: [e] });
      }
    };

    const roleId = loadConfig()[guild.id];
    if (!roleId) return await dm(embed('❌ Role verifikasi belum diatur. Minta admin jalankan `!setup @role`.', MERAH));

    const role = guild.roles.cache.get(roleId);
    if (!role) return await dm(embed('❌ Role tidak ditemukan di server. Minta admin jalankan `!setup @role` ulang.', MERAH));

    if (member.roles.cache.has(role.id)) return await dm(embed('✅ Kamu sudah MENDAPATKAN ROLE', HIJAU));

    try {
      await member.roles.add(role, 'Verifikasi tombol');
    } catch {
      return await dm(embed('❌ Bot tidak punya izin untuk memberikan role. Pastikan posisi role bot lebih tinggi dari role yang dituju.', MERAH));
    }

    const berhasil = embed(
      `Halo ${member}, kamu berhasil diverifikasi di **${guild.name}**!\n\nRole **${role.name}** telah diberikan. Selamat bergabung! 🎉`,
      HIJAU,
    ).setTitle('✅ Verifikasi Berhasil!').setFooter({ text: guild.name });
    if (guild.icon) berhasil.setThumbnail(guild.iconURL());
    await dm(berhasil);
    console.log(`Verified: ${member.user.tag} (${member.id}) → ${role.name} (${role.id})`);
  } catch (err) {
    console.error('Gagal verifikasi:', err);
  }
});

// Perintah !setup @role
client.on(Events.MessageCreate, async (msg) => {
  if (msg.author.bot || !msg.guild) return;
  const [perintah, ...sisa] = msg.content.trim().split(/\s+/);
  if (perintah !== '!setup') return;

  const balas = async (teks, detik) => {
    const kirim = await msg.channel.send(teks);
    setTimeout(() => kirim.delete().catch(() => {}), detik * 1000);
  };

  try {
    if (!msg.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return await balas('❌ Kamu tidak punya izin untuk perintah ini.', 5);
    }
    const teks = sisa.join(' ');
    if (!teks) return await balas('❌ Cara pakai: `!setup @role` — mention role yang ingin diberikan saat verifikasi.', 8);

    const id = teks.match(/^(?:<@&)?(\d{17,20})>?$/)?.[1];
    const role = id ? msg.guild.roles.cache.get(id) : msg.guild.roles.cache.find((r) => r.name === teks);
    if (!role) return await balas('❌ Role tidak ditemukan. Pastikan kamu mention rolenya langsung, contoh: `!setup @Member`', 8);

    const config = loadConfig();
    config[msg.guild.id] = role.id;
    saveConfig(config);

    const panel = embed(
      `Selamat datang di **${msg.guild.name}**!\n\nTekan tombol di bawah untuk memverifikasi diri kamu dan akan MENDAPATKAN ROLE`,
      HIJAU,
    ).setTitle('🔒 Verifikasi ROLE').setFooter({ text: `${msg.guild.name} • Sistem Verifikasi ©SANZZLUA` });
    if (msg.guild.icon) panel.setThumbnail(msg.guild.iconURL());

    const tombol = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('verify_button').setLabel('✅ Verifikasi').setStyle(ButtonStyle.Success),
    );

    await msg.delete().catch(() => console.log('Tidak bisa hapus pesan (butuh izin Manage Messages)'));
    await msg.channel.send({ embeds: [panel], components: [tombol] });
  } catch (err) {
    console.error(err);
    await balas(`❌ Terjadi kesalahan: ${err.message}`, 8).catch(() => {});
  }
});

// Health server (sama seperti versi Python)
http.createServer((req, res) => {
  const ok = req.url === '/' || req.url === '/healthz';
  res.writeHead(ok ? 200 : 404);
  res.end(ok ? 'OK' : 'Not found');
}).listen(PORT, () => console.log(`Health server running on port ${PORT}`));

client.login(TOKEN);
