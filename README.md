# IPFS Meshkit

**Code-first TypeScript SDK for Kubo/IPFS and S3-compatible storage.**

[![NPM](https://nodei.co/npm/@ipfs-meshkit/meshkit.png?downloads=true&downloadRank=true)](https://www.npmjs.com/package/@ipfs-meshkit/meshkit)

## Install

```bash
npm install @ipfs-meshkit/meshkit
```

Node.js 20+.

## Connect to Kubo

```typescript
import { init, setupGracefulShutdown } from '@ipfs-meshkit/meshkit';

const { meshkit, localNode } = await init({ localNode: true });
setupGracefulShutdown(localNode);
```

`localNode: true` starts or attaches to Kubo on `127.0.0.1:5001` and uses `./.ipfs`. Install Kubo first; the `ipfs` binary must be on `PATH`.

For an isolated local node, pass `bootstrapPeers: []` in the `localNode` options to clear Kubo's bootstrap peer list.

```typescript
// Connect to remote nodes, with optional RPC headers and failover.
const { meshkit } = await init({
  nodes: [
    process.env.IPFS_RPC_URL!,
    process.env.IPFS_BACKUP_RPC_URL!,
  ],
  headers: { Authorization: `Bearer ${process.env.IPFS_RPC_TOKEN}` },
});
```

## Upload, CID, retrieve

```typescript
const bytes = new TextEncoder().encode('hello IPFS');

const cid = await meshkit.upload(bytes);
console.log(cid); // bafy...

const content = await meshkit.retrieve(cid);
console.log(new TextDecoder().decode(content)); // hello IPFS
```

```typescript
import { toIpfsPath } from '@ipfs-meshkit/meshkit';

const path = toIpfsPath(cid); // /ipfs/<cid>
const gatewayUrl = `https://<your-ipfs-gateway>${path}`;
```

## Pinning

```typescript
await meshkit.pin(cid);

const pinnedCids = await meshkit.listPins({ limit: 100, offset: 0 });
const pinCounts = await meshkit.countPins();
// pinCounts: { direct, recursive, indirect, total }
```

## IPNS

```typescript
// Kubo only: publishing uses the node's local keystore.
import { IPNS_TTL_DEFAULT, init } from '@ipfs-meshkit/meshkit';

const { meshkit } = await init({ localNode: true });

const key = await meshkit.generateKey('website');
const cid = await meshkit.upload(new TextEncoder().encode('site version 1'));
await meshkit.pin(cid);

const { name, value } = await meshkit.publishName(cid, {
  key: key.name,
  ttl: IPNS_TTL_DEFAULT,
});

const currentPath = await meshkit.resolveName(name); // /ipfs/<cid>
const currentContent = await meshkit.resolveAndRetrieve(name);
console.log(value, currentPath, new TextDecoder().decode(currentContent));
```

## Encrypted content

```typescript
import { init } from '@ipfs-meshkit/meshkit';

const { meshkit } = await init({ localNode: true });
const password = process.env.CONTENT_PASSWORD!;
const secret = new TextEncoder().encode('private content');

const encryptedCid = await meshkit.upload(secret, {
  encrypt: { password },
});

const plaintext = await meshkit.retrieve(encryptedCid, { password });
console.log(new TextDecoder().decode(plaintext)); // private content
```

## S3-compatible storage

```typescript
import { createS3Client } from '@ipfs-meshkit/meshkit';

const storage = createS3Client({
  accessKeyId: process.env.STORAGE_ACCESS_KEY!,
  secretAccessKey: process.env.STORAGE_SECRET_KEY!,
  bucket: 'my-bucket',
  endpoint: 'https://<s3-compatible-endpoint>',
});

const bytes = new TextEncoder().encode('hello S3');
const cid = await storage.upload(bytes);
const content = await storage.retrieve(cid);
const objects = await storage.list(); // { cid, size, uploadedAt }[]
const cids = await storage.listPins(); // object CIDs in this bucket
await storage.pin(cid); // no-op: S3-compatible stores have no IPFS pin layer
```

S3 CIDs are computed locally and used as object keys; they are not published to the IPFS network.

Keep long-lived S3 keys in a trusted server environment; do not bundle secret keys into browser apps.

```typescript
import { createFilOneClient } from '@ipfs-meshkit/meshkit';

const filOne = createFilOneClient({
  accessKeyId: process.env.FIL_ACCESS_KEY!,
  secretAccessKey: process.env.FIL_SECRET_KEY!,
  bucket: 'my-bucket',
}); // endpoint defaults to https://eu-west-1.s3.fil.one
```

## Optional PPT gated access

```typescript
import { init } from '@ipfs-meshkit/meshkit';

const bytes = new TextEncoder().encode('gated content');
const { meshkit } = await init({
  nodes: [process.env.IPFS_RPC_URL!],
  gatedAccess: {
    recipientAddress: '0xYourFeeRecipient',
    feeAmount: 10n ** 18n, // token base units per operation
    network: 'arbitrumOne', // default; use 'arbitrumSepolia' for testnet
    wallet: appWalletAdapter,
  },
});

const cid = await meshkit.upload(bytes); // transfers PPT, then uploads
```

`appWalletAdapter` implements `MeshkitGatedAccessWallet`: it checks the active chain, sends the exact ERC-20 transfer Meshkit requests, and waits for a successful transaction receipt. Meshkit never receives wallet private keys.

## Direct Kubo client

```typescript
import { createMeshkitClient } from '@ipfs-meshkit/meshkit';

const client = createMeshkitClient({
  apiUrl: 'http://127.0.0.1:5001',
  headers: { Authorization: `Bearer ${process.env.IPFS_RPC_TOKEN}` },
});

await client.healthCheck();
const bytes = new TextEncoder().encode('hello Kubo');
const cid = await client.upload(bytes);
await client.pin(cid);
```

## Graceful shutdown

```typescript
import { init, setupGracefulShutdown } from '@ipfs-meshkit/meshkit';

const { localNode } = await init({ localNode: true });
setupGracefulShutdown(localNode, {
  onShutdown: async () => database.close(),
});
```

## TypeScript types

```typescript
import type {
  MeshkitClient,
  MeshkitGatedAccessWallet,
  S3StorageConfig,
  StoredObject,
} from '@ipfs-meshkit/meshkit';
```

## Links

- [Kubo installation](https://docs.ipfs.tech/install/)
- [API reference and issues](https://github.com/IPFS-Meshkit/meshkit0)
- [License](https://github.com/IPFS-Meshkit/meshkit0/blob/main/LICENSE)
