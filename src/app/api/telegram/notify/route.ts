import { NextRequest, NextResponse } from 'next/server';
import { sendAdminNotification } from '@/lib/telegram/bot';

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const body = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {};
    const {
      studentName,
      className,
      subject,
      event,
      score,
      kkm,
      photo,
      message,
      deviceInfo,
      examMode,
      academicYear,
      examType,
      studentEmail,
      driveEmail,
      username,
    } = body as {
      studentName?: string;
      className?: string;
      subject?: string;
      event?: string;
      score?: string | number;
      kkm?: string | number;
      photo?: string;
      message?: string;
      deviceInfo?: string;
      examMode?: string;
      academicYear?: string;
      examType?: string;
      studentEmail?: string;
      driveEmail?: string;
      username?: string;
    };

    const fallback = (val: string | number | null | undefined) =>
      val !== undefined && val !== null && String(val).trim() !== '' ? escapeHtml(val) : '---';

    const resolvedDevice = deviceInfo || req.headers.get('user-agent') || 'unknown';
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'unknown';

    let text = '';
    const timestamp = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
    const modeStr = examMode ? `\n🛡️ Mode Ujian: <b>${escapeHtml(examMode)}</b>` : '';
    const contextStr = academicYear || examType ? `\n📅 <b>${fallback(academicYear)} | ${fallback(examType)}</b>` : '';
    const deviceStr = resolvedDevice ? `\n📱 Perangkat: <code>${escapeHtml(resolvedDevice)}</code>${modeStr}` : ` ${modeStr}`;
    const emailStr = studentEmail ? `\n📧 Email Akun: <code>${escapeHtml(studentEmail)}</code>` : '';
    const driveEmailStr = driveEmail ? `\n📩 Email Google Drive: <code>${escapeHtml(driveEmail)}</code>` : '';
    const usernameStr = username ? `\n🆔 Username: <code>${escapeHtml(username)}</code>` : '';
    const ipStr = ip !== 'unknown' ? `\n🌐 IP: <code>${escapeHtml(ip)}</code>` : '';

    switch (event) {
      case 'START':
        text = `🎬 <b>REMEDIAL DIMULAI</b>${contextStr}\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: ${fallback(className)}\n` +
               `📚 Mapel: ${fallback(subject)}\n` +
               `⏰ Waktu: ${timestamp}${deviceStr}\n\n` +
               `<i>(Foto di atas adalah verifikasi wajah saat mulai)</i>`;
        break;
      case 'FINISH':
        text = `✅ <b>REMEDIAL SELESAI</b>${contextStr}\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: ${fallback(className)}\n` +
               `📊 Skor: <b>${fallback(score)}</b> (KKM: ${fallback(kkm)})\n` +
               `⏰ Selesai: ${timestamp}${deviceStr}`;
        break;
      case 'CHEATED':
        text = `🚨 <b>KECURANGAN TERDETEKSI!</b>${contextStr}\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: ${fallback(className)}\n` +
               `⚠️ Alasan: <b>${message ? escapeHtml(message) : 'Pelanggaran Proctoring'}</b>\n` +
               `⏰ Waktu: ${timestamp}${deviceStr}\n\n` +
               `🚫 <i>Siswa otomatis didiskualifikasi dari remedial ini.</i>`;
        break;
      case 'ERROR':
        text = `❌ <b>ERROR SISWA</b>${contextStr}\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: ${fallback(className)}\n` +
               `⚠️ Error: <b>${message ? escapeHtml(message) : 'Unknown Error'}</b>\n` +
               `⏰ Waktu: ${timestamp}${deviceStr}`;
        break;
      case 'ABANDONED':
        text = `⚠️ <b>SESI DITINGGALKAN</b>${contextStr}\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: ${fallback(className)}\n` +
               `ℹ️ Status: Siswa keluar/menutup halaman ujian sebelum selesai.\n` +
               `⏰ Waktu: ${timestamp}${deviceStr}`;
        break;
      case 'ACTIVITY':
        text = `⚠️ <b>ACTIVITY LOG</b>${contextStr}\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: ${fallback(className)}\n` +
               `📚 Mapel: ${fallback(subject)}\n` +
               `📝 Aktivitas: <b>${escapeHtml(message)}</b>\n` +
               `⏰ Waktu: ${timestamp}${deviceStr}`;
        break;
      case 'SECURITY_VIOLATION':
        text = `🚨 <b>PELANGGARAN KEAMANAN!</b>${contextStr}\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: ${fallback(className)}\n` +
               `📚 Mapel: ${fallback(subject)}\n` +
               `⚠️ Detail: <b>${escapeHtml(message)}</b>\n` +
               `⏰ Waktu: ${timestamp}${deviceStr}`;
        break;
      case 'PROCTORING':
        text = `📸 <b>LIVE PROCTORING</b>${contextStr}\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: ${fallback(className)}\n` +
               `📚 Mapel: ${fallback(subject)}\n` +
               `⏰ Waktu: ${timestamp}${deviceStr}\n\n` +
               `<i>(Sistem otomatis mengambil foto setiap 30 detik)</i>`;
        break;
      case 'SECOND_CHANCE':
        text = `⚠️ <b>KESEMPATAN KEDUA DIGUNAKAN</b>${contextStr}\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: ${fallback(className)}\n` +
               `📚 Mapel: ${fallback(subject)}\n` +
               `🔴 Pelanggaran: <b>${message ? escapeHtml(message) : 'Pelanggaran proctoring'}</b>\n` +
               `⏰ Waktu: ${timestamp}${deviceStr}\n\n` +
               `<i>Siswa diberi 1x kesempatan terakhir. Pelanggaran berikutnya = diskualifikasi permanen.</i>`;
        break;
      case 'PHONE_DETECTED':
        text = `📱 <b>HP TERDETEKSI!</b>${contextStr}\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: ${fallback(className)}\n` +
               `📚 Mapel: ${fallback(subject)}\n` +
               `🔥 <b>PELANGGARAN KRITIS:</b> Sistem AI mendeteksi adanya HP / Ponsel di depan kamera!\n` +
               `⏰ Waktu: ${timestamp}${deviceStr}\n\n` +
               `🚩 <i>Snapshot foto di atas adalah bukti deteksi AI.</i>`;
        break;
      case 'AI_BOT_DETECTED':
        text = `🤖 <b>AI BOT / SCREEN OVERLAY!</b>${contextStr}\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: ${fallback(className)}\n` +
               `📚 Mapel: ${fallback(subject)}\n` +
               `⚙️ <b>PELANGGARAN TEKNIS:</b> Terdeteksi penggunaan screen overlay atau AI layer ilegal (Floating Window)!\n` +
               `⏰ Waktu: ${timestamp}${deviceStr}\n\n` +
               `🚫 <i>Siswa otomatis didiskualifikasi karena menggunakan bantuan AI eksternal.</i>`;
        break;
      case 'PARENT_LOGIN':
        text = `👨‍👩‍👦 <b>LOGIN ORANG TUA DETECTED</b>${contextStr}\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: ${fallback(className)}\n` +
               `⏰ Waktu: ${timestamp}${deviceStr}`;
        break;
      case 'STUDENT_LOGIN':
        text = `🎓 <b>LOGIN SISWA (AKUN DARI ADMIN)</b>${contextStr}\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: ${fallback(className)}\n` +
               `⏰ Waktu: ${timestamp}${deviceStr}`;
        break;
      case 'BUG_REPORT':
        text = `🐛 <b>LAPORAN BUG SISWA</b>${contextStr}\n\n` +
               `👤 Pengirim: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: ${fallback(className)}\n` +
               `🐞 Deskripsi Bug:\n<pre>${message ? escapeHtml(message) : 'Tidak ada deskripsi'}</pre>\n\n` +
               `⏰ Dilaporkan: ${timestamp}${deviceStr}`;
        break;
      case 'PHOTO_CLAIM':
        text = `📸 <b>KLAIM FOTO SISWA</b>\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: <b>${fallback(className)}</b>\n` +
               `📅 Tahun Ajaran: <b>${fallback(academicYear)}</b>` +
               `${emailStr}${driveEmailStr}${usernameStr}${deviceStr}${ipStr}\n` +
               `⏰ Waktu: ${timestamp}\n\n` +
               `<i>Siswa membuka folder Google Drive klaim foto dari Nawasena.</i>`;
        break;
      case 'PHOTO_CLAIM_ACCEPT':
        text = `🙋 <b>PERMINTAAN ACCEPT KLAIM FOTO</b>\n\n` +
               `👤 Siswa: <b>${fallback(studentName)}</b>\n` +
               `🏫 Kelas: <b>${fallback(className)}</b>\n` +
               `📅 Tahun Ajaran: <b>${fallback(academicYear)}</b>` +
               `${driveEmailStr || emailStr}${driveEmailStr && emailStr && driveEmail !== studentEmail ? emailStr : ''}` +
               `${usernameStr}${deviceStr}${ipStr}\n` +
               `⏰ Waktu: ${timestamp}\n\n` +
               `⚠️ <i>Siswa meminta persetujuan (accept) akses folder Google Drive untuk klaim foto profil.</i>`;
        break;
      default:
        text = message || 'Pesan otomatis dari GradeMaster';
    }

    let photoFile: File | Blob | undefined;
    if (photo && photo.startsWith('data:image')) {
      const base64Data = photo.split(',')[1];
      const buffer = Buffer.from(base64Data, 'base64');
      try {
        photoFile = new File([buffer], 'student_photo.jpg', { type: 'image/jpeg' });
      } catch {
        photoFile = new Blob([buffer], { type: 'image/jpeg' });
      }
    }

    const result = await sendAdminNotification(text, photoFile);

    if (!result || result.ok === false) {
      console.error('[Notify API] Telegram rejected or failed to send:', { event, result });
      if (photoFile && result?.error_code !== 500) {
        await sendAdminNotification(
          `⚠️ <b>Gagal kirim foto dari server:</b>\n\nEvent: ${escapeHtml(event)}\nError: <code>${escapeHtml(result?.description || 'Unknown')}</code>\nCode: ${escapeHtml(result?.error_code ?? '-')}`
        );
      }
      return NextResponse.json(
        { ok: false, error: result?.description || 'Gagal mengirim notifikasi ke Telegram' },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Notify API error:', err);
    return NextResponse.json({ ok: false, error: 'Gagal mengirim notifikasi' }, { status: 500 });
  }
}
