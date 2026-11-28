export function isBasename(value: string): boolean {
  return /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.base\.eth$/i.test(value);
}

export async function resolveBasename(
  _value: string,
): Promise<`0x${string}` | null> {
  return null;
}
