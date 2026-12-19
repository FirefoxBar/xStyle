import { getDomain } from 'tldts';

export function domainChoices(host: string) {
  if (!host) return [];
  const root = getDomain(host, { allowPrivateDomains: true });
  const choices = [host];
  while (root && host.endsWith(`.${root}`)) {
    host = host.slice(host.indexOf('.') + 1);
    choices.push(host);
  }
  return choices;
}
