export type ColorStyle = 'hex' | 'rgb' | 'rgba';

export interface ParsedColor {
  hex: string;
  style: ColorStyle;
}

export function expandHex(code: string) {
  return code.length <= 5 ? code.replace(/[\da-f]/gi, '$&$&') : code;
}

function parseNumber(token: string) {
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(%?)$/.exec(token);
  if (!match) return;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return;
  return { value, percent: !!match[2] };
}

function parseChannel(token: string) {
  const parsed = parseNumber(token);
  if (!parsed) return;
  const value = parsed.percent ? (parsed.value / 100) * 255 : parsed.value;
  return Math.min(255, Math.max(0, Math.round(value)));
}

function parseAlpha(token: string) {
  const parsed = parseNumber(token);
  if (!parsed) return;
  const value = parsed.percent ? parsed.value / 100 : parsed.value;
  return Math.min(1, Math.max(0, value));
}

function parseRgb(value: string): ParsedColor | undefined {
  const match = /^(rgba?)\(([^()]*)\)$/i.exec(value);
  if (!match) return;
  const fn = match[1]!.toLowerCase();
  const body = match[2]!.trim();
  let channels: string[];
  let alphaToken: string | undefined;
  if (body.includes(',')) {
    const parts = body.split(',').map(part => part.trim());
    if (parts.length === 3) channels = parts;
    else if (parts.length === 4) {
      channels = parts.slice(0, 3);
      alphaToken = parts[3];
    } else return;
  } else {
    const [channelPart, ...alphaParts] = body.split('/');
    if (alphaParts.length > 1) return;
    channels = channelPart!.trim().split(/\s+/).filter(Boolean);
    if (channels.length !== 3) return;
    if (alphaParts.length) {
      const alphaPart = alphaParts[0]!.trim();
      if (!alphaPart || /\s/.test(alphaPart)) return;
      alphaToken = alphaPart;
    }
  }
  const rgb = channels.map(parseChannel);
  if (rgb.some(channel => channel === undefined)) return;
  let alpha = 1;
  if (alphaToken !== undefined) {
    const parsed = parseAlpha(alphaToken);
    if (parsed === undefined) return;
    alpha = parsed;
  }
  const alphaByte = Math.round(alpha * 255);
  const bytes = rgb.map(channel => channel!.toString(16).padStart(2, '0'));
  if (alphaByte < 255) bytes.push(alphaByte.toString(16).padStart(2, '0'));
  return {
    hex: `#${bytes.join('')}`,
    style: fn === 'rgba' ? 'rgba' : 'rgb',
  };
}

export function parseColor(value: string): ParsedColor | undefined {
  if (/^#[\da-f]{3,4}$/i.test(value))
    return { hex: expandHex(value), style: 'hex' };
  if (/^#(?:[\da-f]{6}|[\da-f]{8})$/i.test(value))
    return { hex: value, style: 'hex' };
  return parseRgb(value);
}

export function formatColor(hex: string, style: ColorStyle) {
  if (style === 'hex') return hex;
  const value = hex.replace(/^#/, '');
  if (value.length < 6) return hex;
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  const alphaHex = value.slice(6, 8);
  const hasAlpha = alphaHex.length === 2 && alphaHex.toLowerCase() !== 'ff';
  if (style === 'rgba' || hasAlpha) {
    const alpha = hasAlpha
      ? Number((Number.parseInt(alphaHex, 16) / 255).toFixed(2))
      : 1;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgb(${r}, ${g}, ${b})`;
}
