export class BrowserStop extends Error {}
export function ensure(ok,message) {
  if (!ok) throw new BrowserStop(message);
}
