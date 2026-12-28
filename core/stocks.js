// Stock tokens on Ink. Pools trade the wrapped token, whose addresses come from the
// issuer's own list: https://api.xstocks.fi/api/v2/public/assets (network "Ink", wrapperAddressV2).
// Only stocks with a usable pool are listed: in December 2026 the RDDT and GME pools were nearly empty on one side.
// One wrapped token is not always one share. See rates() in sources.js.
export const NETWORK = { id: 'ink', name: 'Ink', rpc: ['https://rpc-gel.inkonchain.com', 'https://rpc-qnd.inkonchain.com'] };
export const STOCKS = [
  ['NVDA', 'NVIDIA', '0xa8ddb5cd96b5222afe198316e9a57caa642850d5'],
  ['TSLA', 'Tesla', '0xc3fdbe3a68ee5de461d30415a8165cf9aefe1171'],
  ['AAPL', 'Apple', '0x943bf64d566c32a2bcd41ac92fb63c111cc9de8f'],
  ['SPCX', 'SpaceX', '0x8e2eed8b8b5e13ea7bf38e50d7821d2c57309072'],
  ['ANT', 'Anthropic', '0xabec6aeab037b77c09a2a99264f9c81a35b02649'],
  ['PLTR', 'Palantir', '0x4a2df09536f62341c9f946427d16414c04e21342'],
  ['MSTR', 'Strategy', '0x30987adf0b11dc698438a99ba04ec3a1ab2c7eab'],
  ['NFLX', 'Netflix', '0x7d87fd6a379714194a797c0bbb8b40c30d250856'],
].map(([symbol, name, token]) => ({ symbol, name, token }));
