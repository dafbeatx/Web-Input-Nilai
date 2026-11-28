import { supabase } from '@/lib/supabase/client';

export interface TelegramApiResponse {
  ok: boolean;
  description?: string;
  error_code?: number;
  result?: unknown;
}

function getBotToken(): string {
  return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

function getAdminChatId(): string {
  return (process.env.TELEGRAM_ADMIN_CHAT_ID || process.env.TELEGRAM_CHAT_ID || '').trim();
}

function getApiBase(): string {
  return `https://api.telegram.org/bot${getBotToken()}`;
}

function stripHtmlTags(text: string): string {
  return text
    .replace(/<\/?(b|strong|i|em|u|ins|s|strike|del|code|pre|a)(\s+[^>]*)?>/gi, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function isAdmin(chatId: number | string): boolean {
  const adminId = getAdminChatId();
  return Boolean(adminId) && String(chatId).trim() === adminId;
}

export async function sendMessage(
  chatId: number | string,
  text: string,
  parseMode: string = 'HTML'
): Promise<TelegramApiResponse> {
  const botToken = getBotToken();
  const targetChatId = String(chatId || '').trim();

  if (!botToken || !targetChatId) {
    const errRes: TelegramApiResponse = {
      ok: false,
      error_code: 500,
      description: !botToken ? 'TELEGRAM_BOT_TOKEN is missing' : 'Telegram chat ID is missing',
    };
    console.error('[Telegram] Cannot sendMessage:', errRes.description);
    return errRes;
  }

  try {
    const payload: Record<string, unknown> = {
      chat_id: targetChatId,
      text,
    };
    if (parseMode) {
      payload.parse_mode = parseMode;
    }

    const res = await fetch(`${getApiBase()}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = (await res.json().catch(() => ({
      ok: res.ok,
      error_code: res.status,
      description: res.statusText || 'Invalid JSON response from Telegram',
    }))) as TelegramApiResponse;

    // Retry once without parse_mode so HTML formatting glitches never drop admin notifications.
    if (!data.ok && parseMode && (data.error_code === 400 || /parse entities/i.test(data.description || ''))) {
      console.warn('[Telegram] HTML parse failed, retrying as plain text:', data.description);
      const fallbackRes = await fetch(`${getApiBase()}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: targetChatId,
          text: stripHtmlTags(text),
        }),
      });
      const fallbackData = (await fallbackRes.json().catch(() => ({
        ok: fallbackRes.ok,
        error_code: fallbackRes.status,
        description: fallbackRes.statusText,
      }))) as TelegramApiResponse;

      if (!fallbackData.ok) {
        console.error('[Telegram] Fallback sendMessage failed:', fallbackData);
      }
      return fallbackData;
    }

    if (!data.ok) {
      console.error('[Telegram] sendMessage failed:', data);
    }
    return data;
  } catch (err) {
    const description = err instanceof Error ? err.message : 'Network error sending Telegram message';
    console.error('[Telegram] sendMessage exception:', description);
    return { ok: false, error_code: 500, description };
  }
}

export async function sendInlineKeyboard(
  chatId: number | string,
  text: string,
  keyboard: { text: string; callback_data: string }[][]
) {
  const res = await fetch(`${getApiBase()}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: keyboard },
    }),
  });
  return res.json();
}

export async function editMessageText(
  chatId: number | string,
  messageId: number,
  text: string,
  keyboard?: { text: string; callback_data: string }[][]
) {
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: 'HTML',
  };
  if (keyboard) {
    payload.reply_markup = { inline_keyboard: keyboard };
  }
  const res = await fetch(`${getApiBase()}/editMessageText`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json();
}

export async function answerCallbackQuery(callbackQueryId: string, text?: string) {
  await fetch(`${getApiBase()}/answerCallbackQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      callback_query_id: callbackQueryId,
      text: text || '',
    }),
  });
}

export interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    from: { id: number; first_name: string; username?: string };
    chat: { id: number; type: string };
    text?: string;
    date: number;
  };
  callback_query?: {
    id: string;
    from: { id: number; first_name: string; username?: string };
    message: { message_id: number; chat: { id: number } };
    data: string;
  };
}

export async function sendPhoto(
  chatId: number | string,
  photo: string | Blob,
  caption?: string
): Promise<TelegramApiResponse> {
  const botToken = getBotToken();
  const targetChatId = String(chatId || '').trim();

  if (!botToken || !targetChatId) {
    const errRes: TelegramApiResponse = {
      ok: false,
      error_code: 500,
      description: !botToken ? 'TELEGRAM_BOT_TOKEN is missing' : 'Telegram chat ID is missing',
    };
    console.error('[Telegram] Cannot sendPhoto:', errRes.description);
    return errRes;
  }

  const buildFormData = (useHtml: boolean) => {
    const formData = new FormData();
    formData.append('chat_id', targetChatId);
    if (typeof photo !== 'string') {
      formData.append('photo', photo, 'student_photo.jpg');
    } else {
      formData.append('photo', photo);
    }
    if (caption) {
      formData.append('caption', useHtml ? caption : stripHtmlTags(caption));
    }
    if (useHtml) {
      formData.append('parse_mode', 'HTML');
    }
    return formData;
  };

  try {
    const res = await fetch(`${getApiBase()}/sendPhoto`, {
      method: 'POST',
      body: buildFormData(true),
    });
    const data = (await res.json().catch(() => ({
      ok: res.ok,
      error_code: res.status,
      description: res.statusText || 'Invalid JSON response from Telegram',
    }))) as TelegramApiResponse;

    if (!data.ok && caption && (data.error_code === 400 || /parse entities/i.test(data.description || ''))) {
      console.warn('[Telegram] Photo caption HTML parse failed, retrying as plain text:', data.description);
      const fallbackRes = await fetch(`${getApiBase()}/sendPhoto`, {
        method: 'POST',
        body: buildFormData(false),
      });
      return (await fallbackRes.json().catch(() => ({
        ok: fallbackRes.ok,
        error_code: fallbackRes.status,
        description: fallbackRes.statusText,
      }))) as TelegramApiResponse;
    }

    return data;
  } catch (err) {
    const description = err instanceof Error ? err.message : 'Network error sending Telegram photo';
    console.error('[Telegram] sendPhoto exception:', description);
    return { ok: false, error_code: 500, description };
  }
}

export async function sendDocument(
  chatId: number | string,
  doc: Blob,
  filename: string,
  caption?: string
) {
  const formData = new FormData();
  formData.append('chat_id', String(chatId));
  formData.append('document', doc, filename);
  if (caption) {
    formData.append('caption', caption);
    formData.append('parse_mode', 'HTML');
  }
  const res = await fetch(`${getApiBase()}/sendDocument`, {
    method: 'POST',
    body: formData,
  });
  return res.json();
}

export async function sendAdminNotification(text: string, photo?: string | Blob): Promise<TelegramApiResponse> {
  const adminChatId = getAdminChatId();
  if (!adminChatId) {
    const errRes: TelegramApiResponse = {
      ok: false,
      error_code: 500,
      description: 'TELEGRAM_ADMIN_CHAT_ID / TELEGRAM_CHAT_ID is not configured',
    };
    console.error('[Telegram] sendAdminNotification aborted:', errRes.description);
    return errRes;
  }
  if (photo) {
    return sendPhoto(adminChatId, photo, text);
  }
  return sendMessage(adminChatId, text);
}

export { supabase };
