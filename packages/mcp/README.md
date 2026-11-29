# @ipfs-meshkit/mcp

MCP (Model Context Protocol) server for [IPFS Meshkit](https://github.com/IPFS-Meshkit/meshkit0). Exposes Kubo storage and IPNS operations as tools for AI agents in Cursor, Claude Desktop, and other MCP clients.

## Prerequisites

- **Node.js 20+**
- **`@ipfs-meshkit/meshkit` ≥ 2.0.0** (installed automatically as a dependency)
- A running [Kubo](https://docs.ipfs.tech/install/) node with RPC API reachable (default: `http://127.0.0.1:5001`), **or** set `MESHKIT_LOCAL_NODE=true` to start/attach to Kubo automatically (requires `ipfs` on `PATH`)

## Quick start

```bash
npx -y @ipfs-meshkit/mcp
```

Or install globally:

```bash
npm install -g @ipfs-meshkit/mcp
meshkit-mcp
```

## Configuration

Set environment variables in your MCP client config:

| Variable | Default | Description |
|----------|---------|-------------|
| `MESHKIT_NODES` | `http://127.0.0.1:5001` | Comma-separated Kubo RPC URLs |
| `MESHKIT_HEADERS` | — | Optional JSON object for RPC auth headers |
| `MESHKIT_LOCAL_NODE` | `false` | Start or attach to a local Kubo daemon (`true`/`1`/`yes`) |

### Optional PPT gated access

Set all three required variables to enable pay-per-operation fees. The MCP server signs transfers with its configured wallet, then Meshkit performs the requested upload, retrieve, or pin after the transaction confirms.

| Variable | Default | Description |
|----------|---------|-------------|
| `MESHKIT_PPT_PRIVATE_KEY` | — | Server wallet private key. Keep it in a secret store; it must not be exposed to MCP clients. |
| `MESHKIT_PPT_RECIPIENT` | — | EVM address that receives fees. |
| `MESHKIT_PPT_FEE_AMOUNT` | — | Positive fee in PPT base units, used when an operation-specific fee is unset. |
| `MESHKIT_PPT_NETWORK` | `arbitrumOne` | `arbitrumOne` or `arbitrumSepolia`. |
| `MESHKIT_PPT_RPC_URL` | Network preset | Optional HTTP(S) RPC URL override. |
| `MESHKIT_PPT_FEE_UPLOAD` | `MESHKIT_PPT_FEE_AMOUNT` | Optional upload fee override in token base units. |
| `MESHKIT_PPT_FEE_RETRIEVE` | `MESHKIT_PPT_FEE_AMOUNT` | Optional retrieve fee override in token base units. |
| `MESHKIT_PPT_FEE_PIN` | `MESHKIT_PPT_FEE_AMOUNT` | Optional pin fee override in token base units. |

Meshkit's Arbitrum One preset uses PPT `0x6f0f27926136e23c5e964c60fa79222b8c858d0e`; Arbitrum Sepolia uses `0x38c505EE3FDf02C0A041B08611aDB2F1d92DF410`. The server wallet must hold PPT and native gas currency on the selected network. The MCP server makes exact ERC-20 transfers; it does not approve allowances or perform token swaps.

Set these variables in the environment inherited by the MCP host process. For local testing:

```bash
export MESHKIT_PPT_PRIVATE_KEY="${PPT_WALLET_PRIVATE_KEY}"
export MESHKIT_PPT_RECIPIENT="0xYourFeeRecipient"
export MESHKIT_PPT_FEE_AMOUNT="1000000000000000000"
export MESHKIT_PPT_NETWORK="arbitrumOne"
npx -y @ipfs-meshkit/mcp
```

Use a secret manager for deployed MCP hosts; do not put the private key in a checked-in MCP client configuration.

Omit all `MESHKIT_PPT_*` settings to keep MCP operations free. Partial configuration is rejected at startup.

### Cursor

Add to your MCP settings (`mcp.json`):

```json
{
  "mcpServers": {
    "meshkit": {
      "command": "npx",
      "args": ["-y", "@ipfs-meshkit/mcp"],
      "env": {
        "MESHKIT_LOCAL_NODE": "true"
      }
    }
  }
}
```

If you already run Kubo yourself, omit `MESHKIT_LOCAL_NODE` or set it to `false` and point `MESHKIT_NODES` at your RPC URL.

### Claude Desktop

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "meshkit": {
      "command": "npx",
      "args": ["-y", "@ipfs-meshkit/mcp"],
      "env": {
        "MESHKIT_NODES": "http://127.0.0.1:5001"
      }
    }
  }
}
```

### Remote or authenticated Kubo

```json
{
  "mcpServers": {
    "meshkit": {
      "command": "npx",
      "args": ["-y", "@ipfs-meshkit/mcp"],
      "env": {
        "MESHKIT_NODES": "https://kubo.example.com:5001",
        "MESHKIT_HEADERS": "{\"Authorization\":\"Bearer YOUR_TOKEN\"}"
      }
    }
  }
}
```

## Tools

| Tool | Description |
|------|-------------|
| `ipfs_upload` | Upload text or base64 content; returns CID. Supports optional `password` and `pbkdf2Iterations` for client-side AES-256-GCM encryption before upload |
| `ipfs_retrieve` | Retrieve content by CID. Pass `password` to decrypt if the content was uploaded encrypted |
| `ipfs_pin` | Pin a CID on the node |
| `ipfs_list_pins` | List pinned CIDs on the primary node. Optional `limit`/`offset` page through large pinsets without draining the full stream |
| `ipfs_pin_count` | Count pins by type (`direct`, `recursive`, `indirect`, `total`) on the primary node. Streams and returns only counts — safe for nodes with millions of pins |
| `ipfs_publish_name` | Publish an IPNS record |
| `ipfs_resolve` | Resolve an IPNS name and retrieve content |
| `ipfs_generate_key` | Create a named IPNS signing key |
| `ipfs_list_keys` | List IPNS keys in the keystore |

### Examples

**Upload text:**

```json
{ "content": "Hello, IPFS!" }
```

**Upload text with encryption:**

```json
{
  "content": "confidential manifest data",
  "password": "correct-horse-battery-staple",
  "pbkdf2Iterations": 200000
}
```

The content is encrypted with AES-256-GCM (PBKDF2-SHA256 key derivation) before it leaves the local machine. The IPFS network and storage provider only ever see the ciphertext. `pbkdf2Iterations` defaults to 200,000 (OWASP 2023 minimum) and must be ≥ 1,000.

**Upload binary:**

```json
{ "base64": "aGVsbG8=" }
```

**Retrieve (no encryption):**

```json
{ "cid": "Qm..." }
```

**Retrieve and decrypt:**

```json
{
  "cid": "Qm...",
  "password": "correct-horse-battery-staple"
}
```

**Publish to IPNS:**

```json
{
  "value": "Qm...",
  "key": "latest",
  "ttl": "1m"
}
```

## How it works

The MCP server connects to your Kubo node(s) at startup via [`@ipfs-meshkit/meshkit`](https://www.npmjs.com/package/@ipfs-meshkit/meshkit). AI clients communicate over **stdio** (stdin/stdout JSON-RPC). Logs go to stderr only.

```
AI client  →  stdio  →  @ipfs-meshkit/mcp  →  Meshkit  →  Kubo RPC
```

## Development

From the monorepo root:

```bash
npm run build:mcp
npm run test:unit -- --project unit packages/mcp
```

## License

MIT
