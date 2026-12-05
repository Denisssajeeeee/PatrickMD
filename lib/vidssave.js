import { webcrypto as crypto } from 'node:crypto';
import axios from 'axios';

const API = 'https://api.vidssave.com/api/downloader-api';
const AUTH = '4c9b7d21';
const SVS = '20014';
const REQUEST_KEY = '3VIw1f6wsq4IWzs_8FBDGD8hnVHABHrqU5XsAAic6Dw';
const RESPONSE_KEY = 'k4hksOfg-Hl7qzJ1EX34d7kQ6_K5A_tClP7jzqOGbVM';
const SALT = '0fa23048626976c42dce53a8';
const SALT_FIELD = 'sb630e8b3';
const TIME_FIELD = 't37ae8b1a';
const PAYLOAD_FIELD = 'p011d8cb6';
const COMMON = { domain: 'vidssave.com', siteDomain: 'my.vidssave.com' };
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Origin': 'https://mm.vidssave.com',
  'Referer': 'https://mm.vidssave.com/',
};

const PLATFORM_FLAGS = ['tiktok', 'instagram', 'facebook', 'youtube', 'pinterest', 'reddit', 'threads', 'dailymotion'];

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const b64url = (value) => Buffer.from(value).toString('base64url');
const unb64url = (value) => new Uint8Array(Buffer.from(value, 'base64url'));

function errorMessage(payload) {
  const message = payload?.msg || payload?.status_code || '';
  const match = String(message).match(/^parse error:\s*(\{[\s\S]*\})\s*$/);
  if (match) {
    try { return JSON.parse(match[1]).msg || message; } catch {}
  }
  return message;
}

function aad(id, path, kind, counter = 0) {
  const raw = JSON.stringify(['svs2', AUTH, SVS, id, path, kind, counter]);
  return encoder.encode(raw.replace(/[<>&\u2028\u2029]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`));
}

async function importKey(raw) {
  return crypto.subtle.importKey('raw', unb64url(raw), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

const requestKey = await importKey(REQUEST_KEY);
const responseKey = await importKey(RESPONSE_KEY);

async function post(path, params) {
  const idBytes = crypto.getRandomValues(new Uint8Array(16));
  const id = b64url(idBytes);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const inner = JSON.stringify({
    [PAYLOAD_FIELD]: b64url(encoder.encode(JSON.stringify({ ...COMMON, ...params }))),
    [TIME_FIELD]: Math.floor(Date.now() / 1000),
    [SALT_FIELD]: SALT,
  });
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad(id, path, 'request'), tagLength: 128 },
    requestKey,
    encoder.encode(inner),
  ));
  const payload = new Uint8Array(28 + ciphertext.byteLength);
  payload.set(idBytes, 0);
  payload.set(iv, 16);
  payload.set(ciphertext, 28);
  
  const body = new URLSearchParams({ auth: AUTH, svs: SVS, request: b64url(payload) }).toString();

  // GUNAKAN AXIOS BUKAN FETCH
  const response = await axios.post(API + path, body, {
    headers: {
      ...HEADERS,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    timeout: 30000,
    validateStatus: () => true
  });

  const text = typeof response.data === 'string' ? response.data : JSON.stringify(response.data);
  let json = null;
  try { json = JSON.parse(text); } catch {}
  
  if (response.status < 200 || response.status >= 300) {
      throw new Error(errorMessage(json) || `API ${path} failed with HTTP ${response.status}`);
  }
  return { json, text, id, contentType: response.headers['content-type'] || '' };
}

async function decode(json, id, path, counter = 0) {
  if (typeof json.data !== 'string') return json;
  const raw = unb64url(json.data);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: raw.subarray(0, 12), additionalData: aad(id, path, 'response', counter), tagLength: 128 },
    responseKey,
    raw.subarray(12),
  );
  const outer = JSON.parse(decoder.decode(plain));
  return JSON.parse(decoder.decode(unb64url(outer[PAYLOAD_FIELD])));
}

async function call(path, params) {
  const { json, id } = await post(path, params);
  if (!json) throw new Error(`API ${path} returned an invalid response`);
  return decode(json, id, path);
}

function parseEventBlocks(text) {
  const blocks = text.split(/\r?\n\r?\n/);
  const events = [];
  for (const block of blocks) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .filter(Boolean)
      .join('\n');
    if (data) events.push(data);
  }
  return events;
}

async function progress(taskId) {
  const { json, text, id, contentType } = await post('/download/progress', { task_id: taskId });
  const payloads = [];
  if (contentType.includes('text/event-stream')) {
    const events = parseEventBlocks(text);
    for (let index = 0; index < events.length; index += 1) {
      if (events[index] === '[DONE]') continue;
      payloads.push(await decode(JSON.parse(events[index]), id, '/download/progress', index + 1));
    }
  } else {
    if (!json) throw new Error('API /download/progress returned an invalid response');
    payloads.push(await decode(json, id, '/download/progress'));
  }
  return payloads;
}

async function expandLink(link) {
  if (!link) return null;
  try {
    // GUNAKAN AXIOS UNTUK EXPAND LINK (redirect manual)
    const response = await axios.get(link, {
      headers: HEADERS,
      timeout: 20000,
      maxRedirects: 0,
      validateStatus: (status) => status >= 200 && status < 400
    });
    const location = response.headers.location;
    return location ? new URL(location, link).href : link;
  } catch (error) {
    // Jika axios throw karena redirect (301/302), tangkap header location-nya
    if (error.response && error.response.headers && error.response.headers.location) {
        return new URL(error.response.headers.location, link).href;
    }
    return link;
  }
}

async function resolveResource(content) {
  if (!content) return null;
  const created = await call('/download/create', { request: content });
  if (created.status !== undefined && created.status !== 1) {
    throw new Error(errorMessage(created) || 'download/create failed');
  }
  const createdData = created.data || created;
  if (createdData.download_link) return expandLink(createdData.download_link);
  if (!createdData.task_id) throw new Error('download/create did not return a task');

  for (let attempt = 0; attempt < 20; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const events = await progress(createdData.task_id);
    for (const event of events) {
      if (event.download_link) return expandLink(event.download_link);
      if (event.status === 'failed') throw new Error(errorMessage(event) || 'download failed');
    }
  }
  throw new Error('download progress timed out');
}

function normalizeType(resource, mediaId) {
  const type = String(resource.type || '').toLowerCase();
  if (type === 'picture' || type === 'image') return 'image';
  if (type === 'audio') return 'audio';
  if (type === 'video') return 'video';
  if (/audio/i.test(mediaId || '')) return 'audio';
  const format = String(resource.format || '').toLowerCase();
  if (/^(jpg|jpeg|png|webp|gif|avif)$/.test(format)) return 'image';
  if (/^(mp3|m4a|aac|ogg|opus|wav)$/.test(format)) return 'audio';
  return 'video';
}

function qualityRank(quality) {
  const value = String(quality || '').toUpperCase();
  if (value === 'ORIGIN' || value === 'ORIGINAL') return 100000;
  const pixels = value.match(/(\d+)\s*P/);
  if (pixels) return Number(pixels[1]);
  const bitrate = value.match(/(\d+)\s*KBPS/);
  if (bitrate) return Number(bitrate[1]);
  const number = value.match(/\d+/);
  return number ? Number(number[0]) : 0;
}

function cleanQuality(quality) {
  return String(quality || '').replace(/^\d+\s*-\s*/, '').trim();
}

function makeItem(resource, mediaId) {
  return {
    type: normalizeType(resource, mediaId),
    format: String(resource.format || '').toUpperCase(),
    quality: cleanQuality(resource.quality),
    url: resource.download_url || null,
    size: Number(resource.size) || null,
    content: resource.resource_content || null,
  };
}

function itemKey(item) {
  return `${item.type}|${item.format}|${item.quality.toLowerCase()}`;
}

function mergeItem(primary, secondary) {
  return {
    type: primary.type || secondary.type,
    format: primary.format || secondary.format,
    quality: primary.quality || secondary.quality,
    url: primary.url || secondary.url,
    size: primary.size || secondary.size,
    content: primary.content || secondary.content,
  };
}

function collectResources(data) {
  const top = [];
  const media = [];
  if (Array.isArray(data.resources)) {
    for (const resource of data.resources) top.push({ id: resource.resource_id || null, item: makeItem(resource, null) });
  }
  if (Array.isArray(data.media)) {
    for (const entry of data.media) {
      for (const resource of entry.resources || []) media.push(makeItem(resource, entry.media_id));
    }
  }

  const seen = new Set();
  const groups = new Map();
  for (const entry of top) {
    if (entry.id) {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
    }
    const key = itemKey(entry.item);
    if (!groups.has(key)) groups.set(key, { top: [], media: [] });
    groups.get(key).top.push(entry.item);
  }
  for (const item of media) {
    const key = itemKey(item);
    if (!groups.has(key)) groups.set(key, { top: [], media: [] });
    groups.get(key).media.push(item);
  }

  const result = [];
  for (const group of groups.values()) {
    const count = Math.max(group.top.length, group.media.length);
    for (let index = 0; index < count; index += 1) {
      const topItem = group.top[index];
      const mediaItem = group.media[index];
      if (topItem && mediaItem) result.push(mergeItem(topItem, mediaItem));
      else if (topItem || mediaItem) result.push(topItem || mediaItem);
    }
  }
  return result;
}

async function normalize(data, platform) {
  const items = collectResources(data);
  for (const item of items) {
    if (!item.url && item.content) item.url = await resolveResource(item.content);
  }
  const usable = items.filter((item) => item.url);
  const clean = (item) => ({
    quality: item.quality || null,
    format: item.format || null,
    size: item.size,
    url: item.url,
  });
  const sortItems = (a, b) => qualityRank(b.quality) - qualityRank(a.quality);
  const group = (type) => usable.filter((item) => item.type === type).map(clean).sort(sortItems);
  const published = Number(data.publish_ts) || 0;

  return {
    id: data.id || null,
    title: data.title || `${platform}_${data.id || Date.now()}`,
    author: {
      name: data.user_item?.nickname || null,
      id: data.user_item?.uid || null,
    },
    duration: Number(data.duration) || 0,
    thumbnail: data.thumbnail || null,
    stats: {
      likes: Number(data.like_count) || 0,
      comments: Number(data.comment_count) || 0,
      published_at: published ? new Date(published * 1000).toISOString() : null,
    },
    videos: group('video'),
    audios: group('audio'),
    images: group('image'),
  };
}

export function detectPlatform(input) {
  try {
      const host = new URL(input).hostname.replace(/^www\./, '').toLowerCase();
      if (host === 'youtu.be' || host.endsWith('.youtube.com') || host === 'youtube.com') return 'youtube';
      if (host === 'instagr.am' || host.endsWith('.instagram.com') || host === 'instagram.com') return 'instagram';
      if (host === 'fb.watch' || host === 'fb.me' || host.endsWith('.facebook.com') || host === 'facebook.com') return 'facebook';
      if (host.endsWith('.tiktok.com') || host === 'tiktok.com') return 'tiktok';
      if (host === 'pin.it' || host.includes('pinterest.')) return 'pinterest';
      if (host === 'redd.it' || host.endsWith('.reddit.com') || host === 'reddit.com') return 'reddit';
      if (host.endsWith('.threads.com') || host === 'threads.com' || host.endsWith('.threads.net') || host === 'threads.net') return 'threads';
      if (host === 'dai.ly' || host.endsWith('.dailymotion.com') || host === 'dailymotion.com') return 'dailymotion';
      return null;
  } catch { return null; }
}

export async function scrape(url) {
    const platform = detectPlatform(url);
    if (!platform) throw new Error('Platform tidak didukung');

    const payload = await call('/parse/link', { origin: 'source', link: url });
    if (payload.status !== undefined && payload.status !== 1) {
        throw new Error(errorMessage(payload) || 'parse/link failed');
    }
    if (!payload.data) throw new Error(errorMessage(payload) || 'No data returned');

    return await normalize(payload.data, platform);
}