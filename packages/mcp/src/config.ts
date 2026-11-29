export interface McpConfig {
  nodes: string[];
  headers?: Record<string, string> | undefined;
  /** Start or attach to a local Kubo daemon before connecting. */
  localNode: boolean;
  gatedAccess?: McpGatedAccessConfig;
}

export interface McpGatedAccessConfig {
  privateKey: `0x${string}`;
  recipientAddress: `0x${string}`;
  feeAmount: bigint;
  network: 'arbitrumOne' | 'arbitrumSepolia';
  rpcUrl?: string;
  fees?: Partial<Record<'upload' | 'retrieve' | 'pin', bigint>>;
}

const DEFAULT_NODES = ['http://127.0.0.1:5001'];

export function parseConfig(env: NodeJS.ProcessEnv = process.env): McpConfig {
  const nodes = parseNodes(env.MESHKIT_NODES);
  const headers = parseHeaders(env.MESHKIT_HEADERS);
  const localNode = parseLocalNode(env.MESHKIT_LOCAL_NODE);
  const gatedAccess = parseGatedAccess(env);

  return {
    nodes,
    localNode,
    ...(headers !== undefined ? { headers } : {}),
    ...(gatedAccess !== undefined ? { gatedAccess } : {}),
  };
}

function parseGatedAccess(
  env: NodeJS.ProcessEnv,
): McpGatedAccessConfig | undefined {
  const names = [
    'MESHKIT_PPT_PRIVATE_KEY',
    'MESHKIT_PPT_RECIPIENT',
    'MESHKIT_PPT_FEE_AMOUNT',
  ] as const;
  const configured = names.filter((name) => env[name]?.trim());

  if (configured.length === 0) {
    return undefined;
  }
  if (configured.length !== names.length) {
    throw new Error(
      'PPT gated access requires MESHKIT_PPT_PRIVATE_KEY, MESHKIT_PPT_RECIPIENT, and MESHKIT_PPT_FEE_AMOUNT',
    );
  }

  const privateKey = env.MESHKIT_PPT_PRIVATE_KEY!.trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(privateKey)) {
    throw new Error('MESHKIT_PPT_PRIVATE_KEY must be a 32-byte 0x-prefixed hex key');
  }

  const recipientAddress = env.MESHKIT_PPT_RECIPIENT!.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(recipientAddress)) {
    throw new Error('MESHKIT_PPT_RECIPIENT must be a valid EVM address');
  }

  const feeAmount = parsePositiveFee(env.MESHKIT_PPT_FEE_AMOUNT!, 'MESHKIT_PPT_FEE_AMOUNT');
  const network = parsePptNetwork(env.MESHKIT_PPT_NETWORK);
  const rpcUrl = parseOptionalRpcUrl(env.MESHKIT_PPT_RPC_URL);
  const fees = {
    ...(env.MESHKIT_PPT_FEE_UPLOAD !== undefined
      ? { upload: parsePositiveFee(env.MESHKIT_PPT_FEE_UPLOAD, 'MESHKIT_PPT_FEE_UPLOAD') }
      : {}),
    ...(env.MESHKIT_PPT_FEE_RETRIEVE !== undefined
      ? { retrieve: parsePositiveFee(env.MESHKIT_PPT_FEE_RETRIEVE, 'MESHKIT_PPT_FEE_RETRIEVE') }
      : {}),
    ...(env.MESHKIT_PPT_FEE_PIN !== undefined
      ? { pin: parsePositiveFee(env.MESHKIT_PPT_FEE_PIN, 'MESHKIT_PPT_FEE_PIN') }
      : {}),
  };

  return {
    privateKey: privateKey as `0x${string}`,
    recipientAddress: recipientAddress as `0x${string}`,
    feeAmount,
    network,
    ...(rpcUrl !== undefined ? { rpcUrl } : {}),
    ...(Object.keys(fees).length > 0 ? { fees } : {}),
  };
}

function parsePositiveFee(raw: string, name: string): bigint {
  if (!/^\d+$/.test(raw.trim())) {
    throw new Error(`${name} must be a positive integer in token base units`);
  }
  const amount = BigInt(raw.trim());
  if (amount <= 0n) {
    throw new Error(`${name} must be greater than zero`);
  }
  return amount;
}

function parsePptNetwork(
  raw: string | undefined,
): McpGatedAccessConfig['network'] {
  if (raw === undefined || raw.trim() === '') {
    return 'arbitrumOne';
  }
  const network = raw.trim();
  if (network === 'arbitrumOne' || network === 'arbitrumSepolia') {
    return network;
  }
  throw new Error('MESHKIT_PPT_NETWORK must be arbitrumOne or arbitrumSepolia');
}

function parseOptionalRpcUrl(raw: string | undefined): string | undefined {
  if (raw === undefined || raw.trim() === '') {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error('MESHKIT_PPT_RPC_URL must be a valid HTTP(S) URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('MESHKIT_PPT_RPC_URL must use http or https');
  }
  return url.toString();
}

function parseLocalNode(raw: string | undefined): boolean {
  if (raw === undefined || raw.trim() === '') {
    return false;
  }

  switch (raw.trim().toLowerCase()) {
    case '1':
    case 'true':
    case 'yes':
      return true;
    case '0':
    case 'false':
    case 'no':
      return false;
    default:
      throw new Error(
        'MESHKIT_LOCAL_NODE must be true/false (or 1/0, yes/no)',
      );
  }
}

function parseNodes(raw: string | undefined): string[] {
  if (raw === undefined || raw.trim() === '') {
    return [...DEFAULT_NODES];
  }

  const nodes = raw
    .split(',')
    .map((node) => node.trim())
    .filter((node) => node.length > 0);

  if (nodes.length === 0) {
    throw new Error('MESHKIT_NODES must contain at least one URL');
  }

  for (const node of nodes) {
    validateNodeUrl(node);
  }

  return nodes;
}

function validateNodeUrl(node: string): void {
  let url: URL;
  try {
    url = new URL(node);
  } catch {
    throw new Error(`Invalid node URL in MESHKIT_NODES: ${node}`);
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Node URL must use http or https: ${node}`);
  }
}

function parseHeaders(
  raw: string | undefined,
): Record<string, string> | undefined {
  if (raw === undefined || raw.trim() === '') {
    return undefined;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('MESHKIT_HEADERS must be valid JSON');
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('MESHKIT_HEADERS must be a JSON object');
  }

  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value !== 'string') {
      throw new Error(`MESHKIT_HEADERS value for "${key}" must be a string`);
    }
    headers[key] = value;
  }

  return Object.keys(headers).length > 0 ? headers : undefined;
}
